import { ChangeDetectorRef, Component, Input, NgZone, OnDestroy, OnInit } from '@angular/core';
import { AuthStateService } from '../../../auth-state.service';
import { AdminService } from '../../../services/admin.service';
import { Router } from '@angular/router';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../../../firebase';
import { Subject } from 'rxjs';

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
  private profileImageUrl: string | null = null;

  menuOpen = false;
  roomId = 'default-room';
  isAdmin = false;
  private destroy$ = new Subject<void>();
  private refreshRequestId = 0;

  constructor(
    public auth: AuthStateService,
    private adminService: AdminService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
  ) {}

  ngOnInit(): void {
    this.auth.waitForAuthInit().then(() => {
      this.refreshNavbarState();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private async checkAdminStatus(): Promise<boolean> {
    const user = this.auth.user;
    if (user) {
      try {
        return await this.adminService.isUserAdmin(user.uid);
      } catch (error) {
        console.error('Fehler beim Prüfen des Admin-Status:', error);
        return false;
      }
    }

    return false;
  }

  private async loadProfileImage(): Promise<string | null> {
    const user = this.auth.user;
    if (!user) {
      return null;
    }

    try {
      const snapshot = await getDoc(doc(getFirebaseDb(), 'users', user.uid));
      return (snapshot.data()?.['profileImageUrl'] as string | undefined)?.trim() || null;
    } catch {
      return null;
    }
  }

  private async refreshNavbarState(): Promise<void> {
    const currentRequestId = ++this.refreshRequestId;

    if (!this.auth.user) {
      this.zone.run(() => {
        this.isAdmin = false;
        this.profileImageUrl = null;
        this.cdr.detectChanges();
      });
      return;
    }

    const [isAdmin, profileImageUrl] = await Promise.all([
      this.checkAdminStatus(),
      this.loadProfileImage(),
    ]);

    if (currentRequestId !== this.refreshRequestId) {
      return;
    }

    this.zone.run(() => {
      this.isAdmin = isAdmin;
      this.profileImageUrl = profileImageUrl;
      this.cdr.detectChanges();
    });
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
    return this.displayName?.trim() || this.auth.user?.displayName?.trim() || 'Profil';
  }

  get avatarSrc(): string {
    const explicitPhoto = this.photoUrl?.trim();
    if (explicitPhoto) return explicitPhoto;

    if (this.profileImageUrl?.trim()) return this.profileImageUrl;

    const userPhoto = this.auth.user?.photoURL?.trim();
    if (userPhoto) return userPhoto;

    const nameSeed = this.avatarAlt || this.auth.user?.email || 'QuickJobs';
    return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(nameSeed)}`;
  }
}