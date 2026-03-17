import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth } from './app/firebase';

const auth = getFirebaseAuth();

new Promise<void>(resolve => {
  onAuthStateChanged(auth, () => {
    resolve();
  });
}).then(() => {
  bootstrapApplication(App, appConfig)
    .catch((err) => console.error(err));
});
