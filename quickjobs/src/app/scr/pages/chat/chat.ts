import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  ViewChild,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatgptService, ChatMessage } from '../../../services/chatgpt.service';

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
export class Chat {
  @ViewChild('scrollArea') chatScrollContainer?: ElementRef<HTMLElement>;
  @ViewChild('messageBox') messageInputElement?: ElementRef<HTMLTextAreaElement>;

  private chatgptService = inject(ChatgptService);
  private cdr = inject(ChangeDetectorRef);

  isLoadingMessages = false;
  messageInputText = '';
  chatMessages: LocalChatMessage[] = [];
  isWaitingForResponse = false;

  private unsubscribeAuth: (() => void) | null = null;
  private unsubscribeMessages: (() => void) | null = null;

<<<<<<< HEAD
  ngOnInit(): void {
    // Keine Auth oder Firebase mehr nötig
  }

  ngOnDestroy(): void {
    // Cleanup falls nötig
  }

  get canSendMessage(): boolean {
    return !!this.messageInputText.trim() && !this.isWaitingForResponse;
  }

=======
>>>>>>> 551bec06832390f359d6c52371dd04ee376ba815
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

    if (!trimmedMessageText || this.isWaitingForResponse) return;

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
      const response = await this.chatgptService.sendMessage(messagesForApi).toPromise();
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
        errorMessage = 'Zu viele Anfragen. Bitte warte einen Moment.';
      } else if (error.error?.error?.message) {
        errorMessage = `OpenAI Fehler: ${error.error.error.message}`;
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
}