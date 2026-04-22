import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStateService } from './auth-state.service';
import { getFirebaseAuth } from './firebase';

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const authState = inject(AuthStateService);

  await authState.waitForAuthInit();

  let user = authState.user ?? getFirebaseAuth().currentUser;

  // Stripe and other external redirects can briefly race with Firebase rehydration.
  // Retry shortly before redirecting to login.
  let attempts = 0;
  while (!user && attempts < 20) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    user = authState.user ?? getFirebaseAuth().currentUser;
    attempts++;
  }

  return user
    ? true
    : router.createUrlTree(['/login']);
};