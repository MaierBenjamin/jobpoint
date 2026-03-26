import { Injectable, signal } from '@angular/core';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { getFirebaseAuth, initFirebaseAuth } from './firebase';

@Injectable({ providedIn: 'root' })
export class AuthStateService {
  private _user = signal<User | null>(null);
  private _ready = signal(false);

  constructor() {
    this.init();
  }

  private async init() {
    const auth = getFirebaseAuth();

    await initFirebaseAuth();

    onAuthStateChanged(auth, async (user) => {
      const refreshedUser = await this.refreshUser(user);

      this._user.set(refreshedUser);
      this._ready.set(true);
    });
  }

  private async refreshUser(user: User | null): Promise<User | null> {
    if (!user) {
      return null;
    }

    try {
      await user.reload();
      return getFirebaseAuth().currentUser;
    } catch {
      return user;
    }
  }

  private isVerifiedUser(user: User | null): boolean {
    if (!user) {
      return false;
    }

    const usesPasswordProvider = user.providerData.some((provider) => provider?.providerId === 'password');

    return usesPasswordProvider ? user.emailVerified : true;
  }

  get user() {
    return this._user();
  }

  get ready() {
    return this._ready();
  }

  get loggedIn() {
    return this.isVerifiedUser(this._user());
  }

  async waitForAuthInit(): Promise<void> {
    if (this._ready()) return;

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => resolve(), 6000);
      const check = () => {
        if (this._ready()) {
          clearTimeout(timeout);
          resolve();
        } else {
          setTimeout(check, 50);
        }
      };
      check();
    });
  }

  async logout(): Promise<void> {
    const auth = getFirebaseAuth();
    await signOut(auth);
    this._user.set(null);
  }
}