import { Component, Input } from '@angular/core';
import { AuthStateService } from '../../../auth-state.service';
import { Router } from '@angular/router';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})

export class NavbarComponent {
  constructor(public auth: AuthStateService, private router: Router) {}

    logout() {
      this.auth.logout();
      this.router.navigate(['/login']);
    }
  @Input() photoUrl: string | null = null;
  @Input() displayName: string | null = null;

  menuOpen = false;
  roomId = 'default-room';

  toggleMenu() {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  get avatarAlt() {
    return this.displayName?.trim() ? this.displayName : 'Profil';
  }

  get avatarSrc() {
    return this.photoUrl?.trim()
      ? this.photoUrl
      : 'https://api.dicebear.com/9.x/initials/svg?seed=QuickJobs';
  }
}