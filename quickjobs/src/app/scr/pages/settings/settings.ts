
import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirebaseDb, getFirebaseAuth } from '../../../firebase';
import { AuthStateService } from '../../../auth-state.service';
import { updateEmail, updatePassword, updateProfile } from 'firebase/auth';
import { ThemeService } from '../../../theme.service';

@Component({
  selector: 'app-settings',
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit {
  user = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
  };
  profileImageUrl = '';
  profileImageError = '';
  profileImageSuccess = '';
  profileImageSaving = false;
  newPassword = '';
  repeatPassword = '';
  passwordError = '';
  loading = false;
  darkModeEnabled = false;
  successMessage = '';
  errorMessage = '';
  private authState = inject(AuthStateService);
  private themeService = inject(ThemeService);

  private fallbackAvatar(seed: string): string {
    const safeSeed = encodeURIComponent(seed || 'QuickJobs');
    return `https://api.dicebear.com/9.x/initials/svg?seed=${safeSeed}`;
  }

  private fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
      reader.readAsDataURL(file);
    });
  }

  private async compressImage(file: File): Promise<string> {
    const rawDataUrl = await this.fileToDataUrl(file);
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bild konnte nicht verarbeitet werden.'));
      img.src = rawDataUrl;
    });

    const maxSide = 320;
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Bild konnte nicht verarbeitet werden.');
    }

    ctx.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  async ngOnInit() {
    this.loading = true;
    this.darkModeEnabled = this.themeService.isDarkMode();
    try {
      const authUser = this.authState.user;
      if (!authUser) throw new Error('Nicht eingeloggt');
      this.user.email = authUser.email ?? '';
      this.profileImageUrl = authUser.photoURL || this.fallbackAvatar(authUser.displayName || this.user.email);
      const db = getFirebaseDb();
      const userDoc = await getDoc(doc(db, 'users', authUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        this.user['firstName'] = data['firstName'] || '';
        this.user['lastName'] = data['lastName'] || '';
        this.user['phone'] = data['phone'] || '';
        this.profileImageUrl = data['profileImageUrl'] || this.profileImageUrl;
      }
    } catch (e: any) {
      this.errorMessage = e?.message || 'Fehler beim Laden der Daten';
    } finally {
      this.loading = false;
    }
  }

  async onProfileImageSelected(event: Event) {
    this.profileImageError = '';
    this.profileImageSuccess = '';
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.profileImageError = 'Bitte eine Bilddatei auswählen.';
      input.value = '';
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      this.profileImageError = 'Das Bild ist zu groß (max. 8 MB).';
      input.value = '';
      return;
    }

    try {
      this.profileImageUrl = await this.compressImage(file);
      await this.saveProfileImageOnly();
      this.profileImageSuccess = 'Profilbild wurde erfolgreich gespeichert.';
    } catch (e: any) {
      this.profileImageError = e?.message || 'Bild konnte nicht verarbeitet werden.';
    } finally {
      input.value = '';
    }
  }

  private async saveProfileImageOnly() {
    const authUser = this.authState.user;
    if (!authUser) {
      throw new Error('Nicht eingeloggt.');
    }

    this.profileImageSaving = true;
    try {
      const db = getFirebaseDb();
      await setDoc(doc(db, 'users', authUser.uid), {
        profileImageUrl: this.profileImageUrl,
      }, { merge: true });
    } finally {
      this.profileImageSaving = false;
    }
  }

  onDarkModeChange(): void {
    this.themeService.setDarkMode(this.darkModeEnabled);
  }

  async saveSettings() {
    this.successMessage = '';
    this.errorMessage = '';
    this.passwordError = '';
    this.profileImageError = '';
    const authUser = this.authState.user;
    if (!authUser) {
      this.errorMessage = 'Nicht eingeloggt.';
      return;
    }
    if (this.newPassword || this.repeatPassword) {
      if (this.newPassword.length < 6) {
        this.passwordError = 'Das Passwort muss mindestens 6 Zeichen lang sein.';
        return;
      }
      if (this.newPassword !== this.repeatPassword) {
        this.passwordError = 'Die Passwörter stimmen nicht überein.';
        return;
      }
    }
    this.loading = true;
    try {
      const fullName = `${this.user.firstName} ${this.user.lastName}`.trim();

      const db = getFirebaseDb();
      await setDoc(doc(db, 'users', authUser.uid), {
        firstName: this.user.firstName,
        lastName: this.user.lastName,
        phone: this.user.phone,
        email: this.user.email,
        profileImageUrl: this.profileImageUrl,
      }, { merge: true });

      await updateProfile(authUser, {
        displayName: fullName || null,
      });

      if (this.user.email && this.user.email !== authUser.email) {
        await updateEmail(authUser, this.user.email);
      }
      if (this.newPassword) {
        await updatePassword(authUser, this.newPassword);
      }

      this.successMessage = 'Einstellungen gespeichert!';
      this.newPassword = '';
      this.repeatPassword = '';
    } catch (e: any) {
      this.errorMessage = e?.message || 'Fehler beim Speichern.';
    } finally {
      this.loading = false;
    }
  }
}
