import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '../../../firebase';

type ChatMessage = {
  id?: string;
  text: string;
  userId: string;
  userDisplayName: string;
  userEmail?: string;
  roomId: string;
  createdAt?: Timestamp | null;
};

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.html',
  styleUrls: ['./chat.css'],
  imports: [CommonModule, FormsModule],
})
export class Chat implements OnInit, OnDestroy {
  @ViewChild('scrollArea') chatScrollContainer?: ElementRef<HTMLElement>;

  private route = inject(ActivatedRoute);

  chatRoomId = '';
  isLoadingMessages = true;
  messageInputText = '';
  chatMessages: ChatMessage[] = [];
  currentUser: User | null = null;

  private unsubscribeAuth: (() => void) | null = null;
  private unsubscribeMessages: (() => void) | null = null;

  ngOnInit(): void {
    this.unsubscribeAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      this.currentUser = user;
      this.chatRoomId = this.route.snapshot.paramMap.get('roomId')?.trim() || 'default-room';
      this.subscribeToMessages();
    });
  }

  ngOnDestroy(): void {
    if (this.unsubscribeAuth) this.unsubscribeAuth();
    if (this.unsubscribeMessages) this.unsubscribeMessages();
  }

  isMessageFromCurrentUser(message: ChatMessage): boolean {
    return !!this.currentUser && message.userId === this.currentUser.uid;
  }

  handleMessageInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  async sendMessage(): Promise<void> {
    const trimmedMessageText = (this.messageInputText ?? '').trim();

    if (!trimmedMessageText || !this.currentUser || !this.chatRoomId) return;

    try {
      const db = getFirebaseDb();

      await addDoc(collection(db, 'chatRooms', this.chatRoomId, 'messages'), {
        text: trimmedMessageText,
        userId: this.currentUser.uid,
        userDisplayName:
          this.currentUser.displayName ||
          this.currentUser.email ||
          'User',
        userEmail: this.currentUser.email || '',
        roomId: this.chatRoomId,
        createdAt: serverTimestamp(),
      });

      this.messageInputText = '';
      this.scrollChatToBottom();
    } catch (error) {
      console.error('Fehler beim Senden der Nachricht:', error);
      alert('Nachricht konnte nicht gesendet werden. Prüfe Firestore und die Rules.');
    }
  }

  private subscribeToMessages(): void {
    if (this.unsubscribeMessages) {
      this.unsubscribeMessages();
      this.unsubscribeMessages = null;
    }

    this.isLoadingMessages = true;

    const db = getFirebaseDb();
    const messagesRef = collection(db, 'chatRooms', this.chatRoomId, 'messages');
    const messagesQuery = query(messagesRef);

    this.unsubscribeMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        this.chatMessages = snapshot.docs
          .map((doc) => {
            const data = doc.data() as ChatMessage;

            return {
              id: doc.id,
              text: data.text,
              userId: data.userId,
              userDisplayName: data.userDisplayName,
              userEmail: data.userEmail,
              roomId: data.roomId,
              createdAt: data.createdAt ?? null,
            };
          })
          .sort((a, b) => {
            const aTime = a.createdAt?.seconds ?? 0;
            const bTime = b.createdAt?.seconds ?? 0;
            return aTime - bTime;
          });

        this.isLoadingMessages = false;
        this.scrollChatToBottom();
      },
      (error) => {
        console.error('Fehler beim Laden der Nachrichten:', error);
        this.isLoadingMessages = false;
      }
    );
  }

  private scrollChatToBottom(): void {
    queueMicrotask(() => {
      const container = this.chatScrollContainer?.nativeElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
  }
}