
import { ChangeDetectorRef, Component, inject, NgZone, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseDb, getFirebaseStorage } from '../../../firebase';
import { AuthStateService } from '../../../auth-state.service';
import { sendEmailVerification, updateEmail, updatePassword, updateProfile } from 'firebase/auth';
import { ThemeService } from '../../../theme.service';
import { Router } from '@angular/router';
import { isValidPhoneNumber, normalizePhoneNumber } from '../../../validators/phone.validator';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';

@Component({
  selector: 'app-settings',
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit, OnDestroy {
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
  profileImageUrl = '';
  profileImagePreviewUrl = '';
  profileImageUploading = false;
  profileImageError = '';
  profileImageMarkedForRemoval = false;
  private pendingProfileImageFile: File | null = null;
  private objectPreviewUrl: string | null = null;
  private authState = inject(AuthStateService);
  private themeService = inject(ThemeService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

  private static readonly MAX_PROFILE_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;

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
          this.profileImageUrl = String(data['profileImageUrl'] || authUser.photoURL || '').trim();
          this.profileImagePreviewUrl = this.profileImageUrl;
        });
      } else {
        this.zone.run(() => {
          this.profileImageUrl = String(authUser.photoURL || '').trim();
          this.profileImagePreviewUrl = this.profileImageUrl;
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

  ngOnDestroy(): void {
    this.cleanupPreviewObjectUrl();
  }

  private cleanupPreviewObjectUrl(): void {
    if (this.objectPreviewUrl) {
      URL.revokeObjectURL(this.objectPreviewUrl);
      this.objectPreviewUrl = null;
    }
  }

  private isSupportedProfileImage(file: File): boolean {
    const type = String(file.type || '').toLowerCase();
    return type.startsWith('image/');
  }

  private async uploadProfileImage(uid: string, file: File): Promise<string> {
    const storage = getFirebaseStorage();
    const extension = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const safeExtension = extension.replace(/[^a-z0-9]/g, '') || 'jpg';
    const imageRef = ref(storage, `users/${uid}/profile/profile-${Date.now()}.${safeExtension}`);

    await uploadBytes(imageRef, file, {
      contentType: file.type || 'image/jpeg',
      cacheControl: 'public,max-age=86400',
    });

    return getDownloadURL(imageRef);
  }

  onProfileImageSelected(event: Event): void {
    this.successMessage = '';
    this.errorMessage = '';
    this.profileImageError = '';
    this.profileImageMarkedForRemoval = false;

    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;

    if (!file) {
      return;
    }

    if (!this.isSupportedProfileImage(file)) {
      this.pendingProfileImageFile = null;
      this.profileImageError = 'Bitte ein gültiges Bild auswählen (JPG, PNG, WEBP oder GIF).';
      if (input) input.value = '';
      return;
    }

    if (file.size > Settings.MAX_PROFILE_IMAGE_SIZE_BYTES) {
      this.pendingProfileImageFile = null;
      this.profileImageError = 'Das Profilbild darf maximal 4 MB groß sein.';
      if (input) input.value = '';
      return;
    }

    this.pendingProfileImageFile = file;
    this.cleanupPreviewObjectUrl();
    this.objectPreviewUrl = URL.createObjectURL(file);
    this.profileImagePreviewUrl = this.objectPreviewUrl;
    if (input) input.value = '';
  }

  removeProfileImage(): void {
    this.successMessage = '';
    this.errorMessage = '';
    this.profileImageError = '';
    this.pendingProfileImageFile = null;
    this.profileImageMarkedForRemoval = true;
    this.cleanupPreviewObjectUrl();
    this.profileImagePreviewUrl = '';
  }

  canRemoveProfileImage(): boolean {
    return !!(this.profileImageUrl || this.profileImagePreviewUrl || this.pendingProfileImageFile);
  }

  getProfileFallbackAvatarUrl(): string {
    const seed = `${this.user.firstName} ${this.user.lastName}`.trim() || this.user.email || 'QuickJobs';
    return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}`;
  }

  onDarkModeChange(): void {
    this.themeService.setDarkMode(this.darkModeEnabled);
  }

  async saveSettings() {
    this.zone.run(() => {
      this.successMessage = '';
      this.errorMessage = '';
      this.passwordError = '';
      this.profileImageError = '';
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
      let nextProfileImageUrl = this.profileImageUrl;

      if (this.profileImageMarkedForRemoval) {
        nextProfileImageUrl = '';
      } else if (this.pendingProfileImageFile) {
        this.zone.run(() => {
          this.profileImageUploading = true;
          this.cdr.detectChanges();
        });

        nextProfileImageUrl = await this.uploadProfileImage(authUser.uid, this.pendingProfileImageFile);
      }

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
        profileImageUrl: nextProfileImageUrl || '',
      }, { merge: true });

      await updateProfile(authUser, {
        displayName: fullName || null,
        photoURL: nextProfileImageUrl || null,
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
        this.profileImageUrl = nextProfileImageUrl;
        this.profileImagePreviewUrl = nextProfileImageUrl;
        this.pendingProfileImageFile = null;
        this.profileImageMarkedForRemoval = false;
        this.cleanupPreviewObjectUrl();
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
      const message = String(e?.message || '');
      const corsLikeError =
        /cors|preflight|failed to fetch|networkerror|network request failed/i.test(message);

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
      } else if (corsLikeError) {
        this.zone.run(() => {
          this.errorMessage = 'Profilbild-Upload blockiert (CORS). Bitte Firebase Storage CORS für localhost und quickjobs.me konfigurieren.';
        });
      } else {
        this.zone.run(() => {
          this.errorMessage = e?.message || 'Fehler beim Speichern.';
        });
      }
    } finally {
      this.zone.run(() => {
        this.loading = false;
        this.profileImageUploading = false;
        this.cdr.detectChanges();
      });
    }
  }
}
