
import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getFirebaseDb, getFirebaseAuth } from '../../../firebase';
import { AuthStateService } from '../../../auth-state.service';
import { updateEmail, updatePassword } from 'firebase/auth';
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
  newPassword = '';
  repeatPassword = '';
  passwordError = '';
  loading = false;
  darkModeEnabled = false;
  successMessage = '';
  errorMessage = '';
  private authState = inject(AuthStateService);
  private themeService = inject(ThemeService);

  async ngOnInit() {
    this.loading = true;
    this.darkModeEnabled = this.themeService.isDarkMode();
    try {
      const authUser = this.authState.user;
      if (!authUser) throw new Error('Nicht eingeloggt');
      this.user.email = authUser.email ?? '';
      this.profileImageUrl = authUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(authUser.displayName || this.user.email)}&background=0D8ABC&color=fff`;
      const db = getFirebaseDb();
      const userDoc = await getDoc(doc(db, 'users', authUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        this.user['firstName'] = data['firstName'] || '';
        this.user['lastName'] = data['lastName'] || '';
        this.user['phone'] = data['phone'] || '';
      }
    } catch (e: any) {
      this.errorMessage = e?.message || 'Fehler beim Laden der Daten';
    } finally {
      this.loading = false;
    }
  }

  onDarkModeChange(): void {
    this.themeService.setDarkMode(this.darkModeEnabled);
  }

  async saveSettings() {
    this.successMessage = '';
    this.errorMessage = '';
    this.passwordError = '';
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
      if (this.user.email && this.user.email !== authUser.email) {
        await updateEmail(authUser, this.user.email);
      }
      if (this.newPassword) {
        await updatePassword(authUser, this.newPassword);
      }
      const db = getFirebaseDb();
      await updateDoc(doc(db, 'users', authUser.uid), {
        firstName: this.user.firstName,
        lastName: this.user.lastName,
        phone: this.user.phone,
        email: this.user.email,
      });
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
