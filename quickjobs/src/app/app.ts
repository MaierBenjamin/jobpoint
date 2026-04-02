import { Component, signal } from '@angular/core';
import { AuthStateService } from './auth-state.service';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './scr/components/navbar/navbar';
import { FooterComponent } from './scr/components/footer/footer';
import { CommonModule } from '@angular/common';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent, FooterComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Jobpoint');
  constructor(
    public auth: AuthStateService,
    private themeService: ThemeService
  ) {
    this.themeService.initTheme();
  }

  get showNavbar() {
    return this.auth.ready && this.auth.loggedIn;
  }
}