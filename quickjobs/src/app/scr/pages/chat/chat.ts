import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  ViewChild,
  inject,
  ChangeDetectorRef,
  OnDestroy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatgptService, ChatMessage } from '../../../services/chatgpt.service';
import { firstValueFrom } from 'rxjs';

type LocalChatMessage = {
  id?: string;
  text: string;
  isUser: boolean;
  createdAt: Date;
};

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.html',
  styleUrls: ['./chat.css'],
  imports: [CommonModule, FormsModule],
})
export class Chat implements OnDestroy {
  @ViewChild('scrollArea') chatScrollContainer?: ElementRef<HTMLElement>;
  @ViewChild('messageBox') messageInputElement?: ElementRef<HTMLTextAreaElement>;

  private chatgptService = inject(ChatgptService);
  private cdr = inject(ChangeDetectorRef);

  isLoadingMessages = false;
  messageInputText = '';
  chatMessages: LocalChatMessage[] = [];
  isWaitingForResponse = false;
  rateLimitUntilMs = 0;
  private rateLimitIntervalId: ReturnType<typeof setInterval> | null = null;

  get canSendMessage(): boolean {
    return !!this.messageInputText.trim() && !this.isWaitingForResponse && !this.isRateLimited;
  }

  get isRateLimited(): boolean {
    return this.rateLimitUntilMs > Date.now();
  }

  get retrySecondsRemaining(): number {
    return this.isRateLimited ? Math.max(1, Math.ceil((this.rateLimitUntilMs - Date.now()) / 1000)) : 0;
  }

  isMessageFromCurrentUser(message: LocalChatMessage): boolean {
    return message.isUser;
  }

  trackByMessage(index: number, message: LocalChatMessage): string {
    return message.id || `${message.createdAt.getTime()}-${index}`;
  }

  formatMessageTime(date: Date): string {
    return new Date(date).toLocaleTimeString('de-CH', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  handleMessageInput(): void {
    this.resizeMessageInput();
  }

  handleMessageInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  async sendMessage(): Promise<void> {
    const trimmedMessageText = (this.messageInputText ?? '').trim();

    if (!trimmedMessageText || this.isWaitingForResponse || this.isRateLimited) return;

    // Benutzer-Nachricht hinzufügen
    const userMessage: LocalChatMessage = {
      text: trimmedMessageText,
      isUser: true,
      createdAt: new Date()
    };
    this.chatMessages.push(userMessage);
    this.messageInputText = '';
    this.resizeMessageInput();
    this.scrollChatToBottom();
    this.cdr.markForCheck();

    this.isWaitingForResponse = true;

    // Vorbereitung der Nachrichten für API
    const messagesForApi: ChatMessage[] = this.chatMessages.map(msg => ({
      role: msg.isUser ? 'user' : 'assistant',
      content: msg.text
    }));

    try {
      console.log('Sending request to server...');
      const response = await firstValueFrom(this.chatgptService.sendMessage(messagesForApi));
      console.log('Received response from server:', response);

      if (!response) {
        throw new Error('No response received from server');
      }

      console.log('Response choices:', response.choices);
      console.log('First choice:', response.choices?.[0]);

      if (!response.choices || !Array.isArray(response.choices) || response.choices.length === 0) {
        throw new Error('No choices in response');
      }

      const firstChoice = response.choices[0];
      console.log('First choice message:', firstChoice.message);

      if (!firstChoice.message) {
        throw new Error('No message in first choice');
      }

      const aiResponse = firstChoice.message.content;
      console.log('AI Response content:', aiResponse);

      if (!aiResponse || aiResponse.trim() === '') {
        throw new Error('Empty content in AI response');
      }

      const aiMessage: LocalChatMessage = {
        text: aiResponse,
        isUser: false,
        createdAt: new Date()
      };
      this.chatMessages.push(aiMessage);
      this.scrollChatToBottom();
      this.cdr.markForCheck();
    } catch (error: any) {
      console.error('Fehler beim Senden der Nachricht:', error);
      let errorMessage = 'Entschuldigung, es gab einen Fehler bei der Kommunikation mit dem AI-Agent.';

      if (error.status === 401) {
        errorMessage = 'API Key ist ungültig. Bitte überprüfe deinen OpenAI API Key.';
      } else if (error.status === 429) {
        const retryAfterSeconds = this.getRetryAfterSeconds(error);

        if (retryAfterSeconds > 0) {
          this.startRateLimitCooldown(retryAfterSeconds);
          errorMessage = `Zu viele Anfragen. Bitte warte ${retryAfterSeconds} Sekunden und versuche es dann erneut.`;
        } else {
          this.startRateLimitCooldown(20);
          errorMessage = 'Zu viele Anfragen. Bitte warte kurz und versuche es erneut.';
        }
      } else if (error.status === 500 && this.isMissingOpenAiKeyError(error)) {
        errorMessage = 'Lokaler API-Key fehlt. Starte den Dev-API-Server mit gesetztem OPENAI_API_KEY neu.';
      } else if (error.error?.error?.message) {
        errorMessage = `OpenAI Fehler: ${error.error.error.message}`;
      } else if (typeof error.error?.error === 'string') {
        errorMessage = `Fehler: ${error.error.error}`;
      } else if (error.status === 200 && this.looksLikeHtmlResponseError(error)) {
        errorMessage = 'Chat-API ist im Dev-Modus nicht erreichbar (HTML statt JSON). Starte den lokalen Dev-API-Server und den Angular-Server neu.';
      } else if (error.message) {
        errorMessage = `Fehler: ${error.message}`;
      }

      const errorMsg: LocalChatMessage = {
        text: errorMessage,
        isUser: false,
        createdAt: new Date()
      };
      this.chatMessages.push(errorMsg);
      this.scrollChatToBottom();
      this.cdr.markForCheck();
    } finally {
      this.isWaitingForResponse = false;
    }
  }

  ngOnDestroy(): void {
    this.clearRateLimitCooldownTimer();
  }

  private scrollChatToBottom(): void {
    setTimeout(() => {
      if (this.chatScrollContainer) {
        this.chatScrollContainer.nativeElement.scrollTop =
          this.chatScrollContainer.nativeElement.scrollHeight;
      }
    }, 100);
  }

  private resizeMessageInput(): void {
    const textarea = this.messageInputElement?.nativeElement;
    if (!textarea) {
      return;
    }

    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 168)}px`;
  }

  private getRetryAfterSeconds(error: any): number {
    const headerValue = error?.headers?.get?.('Retry-After');
    const headerSeconds = Number.parseInt(headerValue || '0', 10);
    if (Number.isFinite(headerSeconds) && headerSeconds > 0) {
      return headerSeconds;
    }

    const bodySeconds = Number.parseInt(String(error?.error?.retryAfterSeconds || 0), 10);
    if (Number.isFinite(bodySeconds) && bodySeconds > 0) {
      return bodySeconds;
    }

    return 0;
  }

  private startRateLimitCooldown(seconds: number): void {
    this.rateLimitUntilMs = Date.now() + seconds * 1000;
    this.clearRateLimitCooldownTimer();

    this.rateLimitIntervalId = setInterval(() => {
      if (!this.isRateLimited) {
        this.clearRateLimitCooldownTimer();
      }

      this.cdr.markForCheck();
    }, 1000);
  }

  private clearRateLimitCooldownTimer(): void {
    if (this.rateLimitIntervalId) {
      clearInterval(this.rateLimitIntervalId);
      this.rateLimitIntervalId = null;
    }
  }

  private looksLikeHtmlResponseError(error: any): boolean {
    const parseMessage = String(error?.message || '');
    const rawBody = typeof error?.error?.text === 'string' ? error.error.text : '';

    return (
      parseMessage.includes('Http failure during parsing') ||
      parseMessage.includes('Unexpected token') ||
      rawBody.includes('<!DOCTYPE html>')
    );
  }

  private isMissingOpenAiKeyError(error: any): boolean {
    const rawErrorText = typeof error?.error?.error === 'string' ? error.error.error : '';
    const messageText = String(error?.message || '');

    return (
      rawErrorText.includes('OPENAI_API_KEY is not configured') ||
      messageText.includes('OPENAI_API_KEY is not configured')
    );
  }
}