
import { ChangeDetectorRef, Component, inject, NgZone, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../../../firebase';
import { AuthStateService } from '../../../auth-state.service';
import { sendEmailVerification, updateEmail, updatePassword, updateProfile } from 'firebase/auth';
import { ThemeService } from '../../../theme.service';
import { Router } from '@angular/router';
import { isValidPhoneNumber, normalizePhoneNumber } from '../../../validators/phone.validator';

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
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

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
      await this.authState.waitForAuthInit();
      const authUser = this.authState.user;
      if (!authUser) throw new Error('Nicht eingeloggt');

      await this.ensureUserProfileDocument(authUser.uid);

      this.user.email = authUser.email ?? '';
      const db = getFirebaseDb();
      const userDoc = await getDoc(doc(db, 'users', authUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        this.zone.run(() => {
          this.user['firstName'] = data['firstName'] || '';
          this.user['lastName'] = data['lastName'] || '';
          this.user['phone'] = data['phone'] || '';
          this.user['age'] = data['age'] || null;
          this.user['isCompany'] = !!data['isCompany'];
          this.user['qualifications'] = data['qualifications'] || '';
          this.user['aboutMe'] = data['aboutMe'] || '';
        });
      }
    } catch (e: any) {
      this.zone.run(() => {
        this.errorMessage = e?.message || 'Fehler beim Laden der Daten';
      });
    } finally {
      this.zone.run(() => {
        this.loading = false;
        this.cdr.detectChanges();
      });
    }
  }

  onDarkModeChange(): void {
    this.themeService.setDarkMode(this.darkModeEnabled);
  }

  async saveSettings() {
    this.zone.run(() => {
      this.successMessage = '';
      this.errorMessage = '';
      this.passwordError = '';
    });
    const authUser = this.authState.user;
    if (!authUser) {
      this.zone.run(() => {
        this.errorMessage = 'Nicht eingeloggt.';
        this.cdr.detectChanges();
      });
      return;
    }
    const nextPassword = String(this.newPassword || '').trim();
    const repeatNextPassword = String(this.repeatPassword || '').trim();
    const wantsPasswordChange = nextPassword.length > 0 || repeatNextPassword.length > 0;

    if (wantsPasswordChange) {
      if (!nextPassword || !repeatNextPassword) {
        this.zone.run(() => {
          this.passwordError = 'Bitte beide Passwortfelder ausfüllen.';
          this.cdr.detectChanges();
        });
        return;
      }

      if (nextPassword.length < 6) {
        this.zone.run(() => {
          this.passwordError = 'Das Passwort muss mindestens 6 Zeichen lang sein.';
          this.cdr.detectChanges();
        });
        return;
      }

      if (nextPassword !== repeatNextPassword) {
        this.zone.run(() => {
          this.passwordError = 'Die Passwörter stimmen nicht überein.';
          this.cdr.detectChanges();
        });
        return;
      }
    }

    const normalizedEmail = String(this.user.email || '').trim().toLowerCase();
    const normalizedPhone = normalizePhoneNumber(this.user.phone);

    if (!normalizedEmail) {
      this.zone.run(() => {
        this.errorMessage = 'Bitte eine gültige E-Mail-Adresse eingeben.';
        this.cdr.detectChanges();
      });
      return;
    }

    if (normalizedPhone && !isValidPhoneNumber(normalizedPhone)) {
      this.zone.run(() => {
        this.errorMessage = 'Bitte eine gültige Telefonnummer mit 10 bis 15 Ziffern eingeben.';
        this.cdr.detectChanges();
      });
      return;
    }

    this.zone.run(() => {
      this.loading = true;
      this.cdr.detectChanges();
    });
    try {
      const fullName = `${this.user.firstName} ${this.user.lastName}`.trim();
      const emailChanged = normalizedEmail !== String(authUser.email || '').trim().toLowerCase();

      const db = getFirebaseDb();
      await setDoc(doc(db, 'users', authUser.uid), {
        firstName: this.user.firstName,
        lastName: this.user.lastName,
        phone: normalizedPhone,
        email: normalizedEmail,
        age: this.user.age,
        isCompany: this.user.isCompany,
        qualifications: this.user.qualifications,
        aboutMe: this.user.aboutMe,
      }, { merge: true });

      await updateProfile(authUser, {
        displayName: fullName || null,
      });

      if (emailChanged) {
        await updateEmail(authUser, normalizedEmail);
        await sendEmailVerification(authUser);
      }
      if (wantsPasswordChange) {
        await updatePassword(authUser, nextPassword);
      }

      this.zone.run(() => {
        this.user.email = normalizedEmail;
        this.user.phone = normalizedPhone;
      });

      if (emailChanged) {
        await this.authState.logout();
        await this.router.navigate(['/login'], { queryParams: { verification: 'sent' } });
        return;
      }

      this.zone.run(() => {
        this.successMessage = 'Einstellungen gespeichert!';
        this.newPassword = '';
        this.repeatPassword = '';
      });
    } catch (e: any) {
      const code = String(e?.code || '');

      if (code === 'auth/requires-recent-login') {
        this.zone.run(() => {
          this.errorMessage = 'Bitte melde dich erneut an, bevor du E-Mail oder Passwort änderst.';
        });
      } else if (code === 'auth/email-already-in-use') {
        this.zone.run(() => {
          this.errorMessage = 'Diese E-Mail-Adresse wird bereits verwendet.';
        });
      } else if (code === 'auth/invalid-email') {
        this.zone.run(() => {
          this.errorMessage = 'Die E-Mail-Adresse ist ungültig.';
        });
      } else {
        this.zone.run(() => {
          this.errorMessage = e?.message || 'Fehler beim Speichern.';
        });
      }
    } finally {
      this.zone.run(() => {
        this.loading = false;
        this.cdr.detectChanges();
      });
    }
  }
}
