import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth } from './app/firebase';

const CHUNK_RELOAD_FLAG = 'jobpoint_chunk_reload_once';

function isChunkLoadErrorMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('failed to fetch dynamically imported module')
    || normalized.includes('importing a module script failed')
    || normalized.includes('chunkloaderror');
}

function reloadOnceOnChunkError(message: string): void {
  if (!isChunkLoadErrorMessage(message)) {
    return;
  }

  if (sessionStorage.getItem(CHUNK_RELOAD_FLAG) === '1') {
    return;
  }

  sessionStorage.setItem(CHUNK_RELOAD_FLAG, '1');
  window.location.reload();
}

window.addEventListener('error', (event) => {
  const message = event?.message || '';
  reloadOnceOnChunkError(message);
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason as unknown;
  if (typeof reason === 'string') {
    reloadOnceOnChunkError(reason);
    return;
  }

  if (reason && typeof reason === 'object' && 'message' in reason) {
    const message = String((reason as { message?: unknown }).message ?? '');
    reloadOnceOnChunkError(message);
  }
});

const auth = getFirebaseAuth();

new Promise<void>(resolve => {
  onAuthStateChanged(auth, () => {
    resolve();
  });
}).then(() => {
  bootstrapApplication(App, appConfig)
    .catch((err) => console.error(err));
});
