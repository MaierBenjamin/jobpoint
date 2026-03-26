
import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../../../firebase';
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
    age: null as number | null,
    isCompany: false,
    qualifications: '',
    aboutMe: '',
  };
  newPassword = '';
  repeatPassword = '';
  passwordError = '';
  loading = false;
  darkModeEnabled = false;
  successMessage = '';
  errorMessage = '';
  private authState = inject(AuthStateService);
  private themeService = inject(ThemeService);

  private async ensureUserProfileDocument(uid: string): Promise<void> {
    const db = getFirebaseDb();
    const userRef = doc(db, 'users', uid);
    const snapshot = await getDoc(userRef);

    if (snapshot.exists()) {
      return;
    }

    const fullName = (this.authState.user?.displayName || '').trim();
    const [firstName = '', ...rest] = fullName.split(' ');
    const lastName = rest.join(' ').trim();

    await setDoc(userRef, {
      firstName,
      lastName,
      email: this.authState.user?.email || '',
      phone: '',
      age: 18,
      qualifications: '',
      aboutMe: '',
      isCompany: false,
      isAdmin: false,
      createdAt: serverTimestamp(),
    }, { merge: true });
  }

  async ngOnInit() {
    this.loading = true;
    this.darkModeEnabled = this.themeService.isDarkMode();
    try {
      const authUser = this.authState.user;
      if (!authUser) throw new Error('Nicht eingeloggt');

      await this.ensureUserProfileDocument(authUser.uid);

      this.user.email = authUser.email ?? '';
      const db = getFirebaseDb();
      const userDoc = await getDoc(doc(db, 'users', authUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        this.user['firstName'] = data['firstName'] || '';
        this.user['lastName'] = data['lastName'] || '';
        this.user['phone'] = data['phone'] || '';
        this.user['age'] = data['age'] || null;
        this.user['isCompany'] = !!data['isCompany'];
        this.user['qualifications'] = data['qualifications'] || '';
        this.user['aboutMe'] = data['aboutMe'] || '';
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
    const nextPassword = String(this.newPassword || '').trim();
    const repeatNextPassword = String(this.repeatPassword || '').trim();
    const wantsPasswordChange = nextPassword.length > 0 || repeatNextPassword.length > 0;

    if (wantsPasswordChange) {
      if (!nextPassword || !repeatNextPassword) {
        this.passwordError = 'Bitte beide Passwortfelder ausfüllen.';
        return;
      }

      if (nextPassword.length < 6) {
        this.passwordError = 'Das Passwort muss mindestens 6 Zeichen lang sein.';
        return;
      }

      if (nextPassword !== repeatNextPassword) {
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
        age: this.user.age,
        isCompany: this.user.isCompany,
        qualifications: this.user.qualifications,
        aboutMe: this.user.aboutMe,
      }, { merge: true });

      await updateProfile(authUser, {
        displayName: fullName || null,
      });

      if (this.user.email && this.user.email !== authUser.email) {
        await updateEmail(authUser, this.user.email);
      }
      if (wantsPasswordChange) {
        await updatePassword(authUser, nextPassword);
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
