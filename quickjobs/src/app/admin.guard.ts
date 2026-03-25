import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStateService } from './auth-state.service';
import { AdminService } from './services/admin.service';

export const adminGuard: CanActivateFn = async (route, state) => {
  const authState = inject(AuthStateService);
  const adminService = inject(AdminService);
  const router = inject(Router);

  await authState.waitForAuthInit();

  const user = authState.user;

  if (!user) {
    router.navigate(['/login']);
    return false;
  }

  try {
    const isAdmin = await adminService.isUserAdmin(user.uid);

    if (!isAdmin) {
      router.navigate(['/dashboard']);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Fehler beim Admin-Check:', error);
    router.navigate(['/dashboard']);
    return false;
  }
};
