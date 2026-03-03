import { Injectable, signal } from '@angular/core';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { getFirebaseAuth } from './firebase';

@Injectable({ providedIn: 'root' })
export class AuthStateService {
  private _user = signal<User | null>(null);
  private _ready = signal(false);

  constructor() {
    const auth = getFirebaseAuth();
    onAuthStateChanged(auth, (user) => {
      this._user.set(user);
      this._ready.set(true);
    });
  }

  get user() {
    return this._user();
  }

  get ready() {
    return this._ready();
  }

  get loggedIn() {
    return !!this._user();
  }

  logout() {
    const auth = getFirebaseAuth();
    signOut(auth);
    this._user.set(null);
  }
}
