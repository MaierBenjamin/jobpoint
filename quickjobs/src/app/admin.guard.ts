import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStateService } from './auth-state.service';
import { AdminService } from './services/admin.service';

export const adminGuard: CanActivateFn = async (route, state) => {
  const authState = inject(AuthStateService);
  const adminService = inject(AdminService);
  const router = inject(Router);

  // Warte zuverlässig auf Auth-Initialisierung
  let attempts = 0;
  while (!authState.ready && attempts < 120) { // 6 Sekunden max warten
    await new Promise(resolve => setTimeout(resolve, 50));
    attempts++;
  }

  const user = authState.user;

  if (!user) {
    console.log('[AdminGuard] Kein User eingeloggt, leite zu /login weiter');
    router.navigate(['/login']);
    return false;
  }

  try {
    const isAdmin = await adminService.isUserAdmin(user.uid);

    if (!isAdmin) {
      console.log('[AdminGuard] User ist kein Admin, leite zu /dashboard weiter');
      router.navigate(['/dashboard']);
      return false;
    }

    console.log('[AdminGuard] Admin-Zugang erlaubt');
    return true;
  } catch (error) {
    console.error('[AdminGuard] Fehler beim Admin-Check:', error);
    router.navigate(['/dashboard']);
    return false;
  }
};
