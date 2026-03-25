import { Component, Input, OnInit, OnDestroy } from '@angular/core';
import { AuthStateService } from '../../../auth-state.service';
import { AdminService } from '../../../services/admin.service';
import { Router } from '@angular/router';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class NavbarComponent implements OnInit, OnDestroy {
  @Input() photoUrl: string | null = null;
  @Input() displayName: string | null = null;

  menuOpen = false;
  roomId = 'default-room';
  isAdmin = false;
  private destroy$ = new Subject<void>();

  constructor(
    public auth: AuthStateService,
    private adminService: AdminService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.auth.waitForAuthInit().then(() => {
      this.checkAdminStatus();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private async checkAdminStatus(): Promise<void> {
    const user = this.auth.user;
    if (user) {
      try {
        this.isAdmin = await this.adminService.isUserAdmin(user.uid);
      } catch (error) {
        console.error('Fehler beim Prüfen des Admin-Status:', error);
        this.isAdmin = false;
      }
    } else {
      this.isAdmin = false;
    }
  }

  logout(): void {
    this.auth.logout();
    this.isAdmin = false;
    this.router.navigate(['/login']);
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  get avatarAlt(): string {
    return this.displayName?.trim() ? this.displayName : 'Profil';
  }

  get avatarSrc(): string {
    return this.photoUrl?.trim()
      ? this.photoUrl
      : 'https://api.dicebear.com/9.x/initials/svg?seed=QuickJobs';
  }
}