import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { environment } from '../environments/environment';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let authInitPromise: Promise<void> | null = null;

export function hasFirebaseConfig(): boolean {
  const cfg = (environment as any)?.firebase;
  return !!(cfg?.apiKey && cfg?.authDomain && cfg?.projectId && cfg?.appId);
}

export function getFirebaseApp(): FirebaseApp {
  if (app) return app;

  if (getApps().length) {
    app = getApps()[0]!;
    return app;
  }

  if (!hasFirebaseConfig()) {
    throw new Error('Firebase config fehlt. Prüfe .env und ob environment.ts generiert wurde.');
  }

  app = initializeApp(environment.firebase);
  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
  }
  return auth;
}

export function getFirebaseDb(): Firestore {
  if (!db) {
    const firebaseApp = getFirebaseApp();

    if (typeof window !== 'undefined') {
      db = initializeFirestore(firebaseApp, {
        experimentalForceLongPolling: true,
      });
    } else {
      db = getFirestore(firebaseApp);
    }
  }
  return db;
}

export async function initFirebaseAuth(): Promise<void> {
  if (!authInitPromise) {
    const firebaseAuth = getFirebaseAuth();
    authInitPromise = setPersistence(firebaseAuth, browserLocalPersistence).then(() => {});
  }

  await authInitPromise;
}

export function getFirebaseStorage(): FirebaseStorage {
  if (!storage) {
    storage = getStorage(getFirebaseApp());
  }
  return storage;
}