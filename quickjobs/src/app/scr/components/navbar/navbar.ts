import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class NavbarComponent {
  @Input() photoUrl: string | null = null;
  @Input() displayName: string | null = null;

  get avatarAlt() {
    return this.displayName?.trim() ? this.displayName : 'Profil';
  }

  get avatarSrc() {
    return this.photoUrl?.trim()
      ? this.photoUrl
      : 'https://api.dicebear.com/9.x/initials/svg?seed=QuickJobs';
  }
}