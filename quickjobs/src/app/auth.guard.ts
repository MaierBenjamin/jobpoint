import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStateService } from './auth-state.service';

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const authState = inject(AuthStateService);

  await authState.waitForAuthInit();

  return authState.loggedIn
    ? true
    : router.createUrlTree(['/login'], { queryParams: { verification: 'required' } });
};