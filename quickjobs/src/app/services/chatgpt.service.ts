import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatgptService {
  private apiUrl =
    typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'http://localhost:4001/api/chat'
      : '/api/chat';

  constructor(private http: HttpClient) {}

  sendMessage(messages: ChatMessage[]): Observable<any> {
    return this.http.post(this.apiUrl, { messages });
  }
}