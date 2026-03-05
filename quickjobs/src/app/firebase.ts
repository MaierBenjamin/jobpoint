import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { environment } from '../environments/environment.example';

let app: FirebaseApp | null = null;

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
  return getAuth(getFirebaseApp());
}

export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}