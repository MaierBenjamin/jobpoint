import { Component, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

type ChatMessage = {
  text: string;
  userId?: string;
  userDisplayName?: string;
  createdTimestamp?: number;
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

  chatRoomId = 'default-room';

  isLoadingMessages = false;

  messageInputText = '';

  // testnachricht
  chatMessages: ChatMessage[] = [
    { text: 'Hallo 👋', userId: 'other-user', userDisplayName: 'User' }
  ];

  private currentUserId = 'my-user-id';

  isMessageFromCurrentUser(message: ChatMessage): boolean {
    return message?.userId === this.currentUserId;
  }

  handleMessageInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  sendMessage(): void {
    const trimmedMessageText = (this.messageInputText ?? '').trim();
    if (!trimmedMessageText) return;

    this.chatMessages.push({
      text: trimmedMessageText,
      userId: this.currentUserId,
      userDisplayName: 'Ich',
      createdTimestamp: Date.now(),
    });

    this.messageInputText = '';
    this.scrollChatToBottom();
  }

  private scrollChatToBottom(): void {
    queueMicrotask(() => {
      const container = this.chatScrollContainer?.nativeElement;
      if (container) container.scrollTop = container.scrollHeight;
    });
  }
}