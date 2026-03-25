import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'quickjobs-theme';
  private readonly darkMode = signal(false);
  readonly isDarkMode = this.darkMode.asReadonly();

  constructor(
    @Inject(PLATFORM_ID) private platformId: object,
    @Inject(DOCUMENT) private document: Document
  ) {}

  initTheme(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const savedTheme = localStorage.getItem(this.storageKey);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldUseDarkMode = savedTheme ? savedTheme === 'dark' : prefersDark;

    this.setDarkMode(shouldUseDarkMode, false);
  }

  setDarkMode(enabled: boolean, persist = true): void {
    this.darkMode.set(enabled);

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.document.body.classList.toggle('dark-theme', enabled);
    this.document.documentElement.style.colorScheme = enabled ? 'dark' : 'light';

    if (persist) {
      localStorage.setItem(this.storageKey, enabled ? 'dark' : 'light');
    }
  }

  toggleDarkMode(): void {
    this.setDarkMode(!this.darkMode());
  }
}
