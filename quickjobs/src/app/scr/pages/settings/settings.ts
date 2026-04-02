
import { ChangeDetectorRef, Component, inject, NgZone, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { getFirebaseDb, getFirebaseStorage } from '../../../firebase';
import { AuthStateService } from '../../../auth-state.service';
import { sendEmailVerification, updateEmail, updatePassword, updateProfile } from 'firebase/auth';
import { ThemeService } from '../../../theme.service';
import { Router } from '@angular/router';
import { isValidPhoneNumber, normalizePhoneNumber } from '../../../validators/phone.validator';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';

type UserDocument = {
  name: string;
  url: string;
  storagePath: string;
  size: number;
  contentType: string;
  uploadedAt: string;
};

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
    companyName: '',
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
  documents: UserDocument[] = [];
  pendingDocumentFiles: File[] = [];
  documentPathsMarkedForRemoval = new Set<string>();
  documentUploading = false;
  documentError = '';
  private pendingProfileImageFile: File | null = null;
  private objectPreviewUrl: string | null = null;
  private authState = inject(AuthStateService);
  private themeService = inject(ThemeService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

  private static readonly MAX_PROFILE_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;
  private static readonly MAX_DOCUMENT_FILE_SIZE_BYTES = 5 * 1024 * 1024;
  private static readonly MAX_DOCUMENT_TOTAL_UPLOAD_BYTES = 12 * 1024 * 1024;
  private static readonly MAX_STORED_DOCUMENT_COUNT = 8;
  private static readonly ALLOWED_DOCUMENT_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']);
  private static readonly ALLOWED_DOCUMENT_MIME_PREFIXES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/',
  ];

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
      companyName: '',
      qualifications: '',
      aboutMe: '',
      documents: [],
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
          this.user['companyName'] = data['companyName'] || '';
          this.user['qualifications'] = data['qualifications'] || '';
          this.user['aboutMe'] = data['aboutMe'] || '';
          this.profileImageUrl = String(data['profileImageUrl'] || authUser.photoURL || '').trim();
          this.profileImagePreviewUrl = this.profileImageUrl;
          this.documents = this.parseDocuments(data['documents']);
        });
      } else {
        this.zone.run(() => {
          this.profileImageUrl = String(authUser.photoURL || '').trim();
          this.profileImagePreviewUrl = this.profileImageUrl;
          this.documents = [];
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

  private parseDocuments(rawDocuments: unknown): UserDocument[] {
    if (!Array.isArray(rawDocuments)) {
      return [];
    }

    return rawDocuments
      .map((item) => {
        const value = item as Partial<UserDocument>;
        const name = String(value.name || '').trim();
        const url = String(value.url || '').trim();
        const storagePath = String(value.storagePath || '').trim();
        const size = Number(value.size || 0);
        const contentType = String(value.contentType || 'application/octet-stream').trim();
        const uploadedAt = String(value.uploadedAt || '').trim();

        if (!name || !url) {
          return null;
        }

        return {
          name,
          url,
          storagePath,
          size: Number.isFinite(size) ? size : 0,
          contentType,
          uploadedAt,
        } satisfies UserDocument;
      })
      .filter((item): item is UserDocument => !!item);
  }

  private isAllowedDocument(file: File): boolean {
    const extension = (file.name.split('.').pop() || '').toLowerCase();
    const mimeType = String(file.type || '').toLowerCase();
    const extensionAllowed = Settings.ALLOWED_DOCUMENT_EXTENSIONS.has(extension);
    const mimeAllowed = Settings.ALLOWED_DOCUMENT_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));

    return extensionAllowed || mimeAllowed;
  }

  private sanitizeFileName(name: string): string {
    const cleaned = name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return cleaned || `dokument-${Date.now()}.dat`;
  }

  private formatMb(bytes: number): string {
    return (bytes / (1024 * 1024)).toFixed(0);
  }

  getPendingDocumentsTotalSize(): number {
    return this.pendingDocumentFiles.reduce((sum, file) => sum + file.size, 0);
  }

  onDocumentsSelected(event: Event): void {
    this.successMessage = '';
    this.errorMessage = '';
    this.documentError = '';

    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);

    if (!files.length) {
      return;
    }

    for (const file of files) {
      const estimatedStoredCount =
        this.documents.length + this.pendingDocumentFiles.length - this.documentPathsMarkedForRemoval.size;
      if (estimatedStoredCount >= Settings.MAX_STORED_DOCUMENT_COUNT) {
        this.documentError = `Du kannst maximal ${Settings.MAX_STORED_DOCUMENT_COUNT} Dokumente speichern.`;
        break;
      }

      if (!this.isAllowedDocument(file)) {
        this.documentError = 'Nur PDF, DOC, DOCX, JPG und PNG sind erlaubt.';
        continue;
      }

      if (file.size > Settings.MAX_DOCUMENT_FILE_SIZE_BYTES) {
        this.documentError = `Jede Datei darf maximal ${this.formatMb(Settings.MAX_DOCUMENT_FILE_SIZE_BYTES)} MB gross sein.`;
        continue;
      }

      const totalSize = this.getPendingDocumentsTotalSize() + file.size;
      if (totalSize > Settings.MAX_DOCUMENT_TOTAL_UPLOAD_BYTES) {
        this.documentError = `Die Upload-Gesamtgrösse darf ${this.formatMb(Settings.MAX_DOCUMENT_TOTAL_UPLOAD_BYTES)} MB nicht überschreiten.`;
        continue;
      }

      this.pendingDocumentFiles.push(file);
    }

    if (input) {
      input.value = '';
    }
  }

  removePendingDocument(index: number): void {
    if (index < 0 || index >= this.pendingDocumentFiles.length) {
      return;
    }
    this.pendingDocumentFiles.splice(index, 1);
    this.documentError = '';
  }

  removeStoredDocument(index: number): void {
    if (index < 0 || index >= this.documents.length) {
      return;
    }

    const [removed] = this.documents.splice(index, 1);
    if (removed?.storagePath) {
      this.documentPathsMarkedForRemoval.add(removed.storagePath);
    }

    this.successMessage = '';
    this.errorMessage = '';
    this.documentError = '';
  }

  private async uploadPendingDocuments(uid: string, files: File[]): Promise<UserDocument[]> {
    if (!files.length) {
      return [];
    }

    const storage = getFirebaseStorage();
    const uploadedAt = new Date().toISOString();

    const uploadedDocuments = await Promise.all(
      files.map(async (file, index) => {
        const storagePath = `users/${uid}/documents/${Date.now()}-${index}-${this.sanitizeFileName(file.name)}`;
        const documentRef = ref(storage, storagePath);

        await uploadBytes(documentRef, file, {
          contentType: file.type || 'application/octet-stream',
          cacheControl: 'private,max-age=3600',
        });

        const url = await getDownloadURL(documentRef);

        return {
          name: file.name,
          url,
          storagePath,
          size: file.size,
          contentType: file.type || 'application/octet-stream',
          uploadedAt,
        } satisfies UserDocument;
      })
    );

    return uploadedDocuments;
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
      this.profileImageError = 'Das Profilbild darf maximal 4 MB gross sein.';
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
    const seed = `${this.user.firstName} ${this.user.lastName}`.trim() || this.user.email || 'Jobpoint';
    return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}`;
  }

  onDarkModeChange(): void {
    this.themeService.setDarkMode(this.darkModeEnabled);
  }

  private async syncCreatorDisplayNameOnJobs(uid: string, fallbackDisplayName: string): Promise<void> {
    const db = getFirebaseDb();
    const jobsQuery = query(collection(db, 'jobs'), where('createdBy', '==', uid));
    const snapshot = await getDocs(jobsQuery);

    if (snapshot.empty) {
      return;
    }

    const fullName = `${this.user.firstName} ${this.user.lastName}`.trim();
    const companyName = String(this.user.companyName || '').trim();
    const displayName = this.user.isCompany
      ? (companyName || fullName || fallbackDisplayName || 'Unbekannt')
      : (fullName || fallbackDisplayName || 'Unbekannt');

    const batch = writeBatch(db);
    snapshot.docs.forEach((jobDoc) => {
      batch.update(jobDoc.ref, {
        createdByName: displayName,
        createdByIsCompany: !!this.user.isCompany,
      });
    });

    await batch.commit();
  }

  async saveSettings() {
    this.zone.run(() => {
      this.successMessage = '';
      this.errorMessage = '';
      this.passwordError = '';
      this.profileImageError = '';
      this.documentError = '';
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
    const normalizedCompanyName = String(this.user.companyName || '').trim();

    if (this.user.isCompany && normalizedCompanyName.length < 2) {
      this.zone.run(() => {
        this.errorMessage = 'Bitte gib einen gültigen Unternehmensnamen ein (mind. 2 Zeichen).';
        this.cdr.detectChanges();
      });
      return;
    }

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
      let nextDocuments = [...this.documents];

      if (this.profileImageMarkedForRemoval) {
        nextProfileImageUrl = '';
      } else if (this.pendingProfileImageFile) {
        this.zone.run(() => {
          this.profileImageUploading = true;
          this.cdr.detectChanges();
        });

        nextProfileImageUrl = await this.uploadProfileImage(authUser.uid, this.pendingProfileImageFile);
      }

      if (this.pendingDocumentFiles.length > 0) {
        this.zone.run(() => {
          this.documentUploading = true;
          this.cdr.detectChanges();
        });

        const uploadedDocuments = await this.uploadPendingDocuments(authUser.uid, this.pendingDocumentFiles);
        nextDocuments = [...nextDocuments, ...uploadedDocuments];
      }

      if (this.documentPathsMarkedForRemoval.size > 0) {
        const storage = getFirebaseStorage();
        await Promise.allSettled(
          [...this.documentPathsMarkedForRemoval].map((storagePath) => {
            const fileRef = ref(storage, storagePath);
            return deleteObject(fileRef);
          })
        );
      }

      const db = getFirebaseDb();
      await setDoc(doc(db, 'users', authUser.uid), {
        firstName: this.user.firstName,
        lastName: this.user.lastName,
        phone: normalizedPhone,
        email: normalizedEmail,
        age: this.user.age,
        isCompany: this.user.isCompany,
        companyName: this.user.isCompany ? normalizedCompanyName : '',
        qualifications: this.user.qualifications,
        aboutMe: this.user.aboutMe,
        profileImageUrl: nextProfileImageUrl || '',
        documents: nextDocuments,
      }, { merge: true });

      await this.syncCreatorDisplayNameOnJobs(authUser.uid, String(authUser.displayName || '').trim());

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
        this.user.companyName = this.user.isCompany ? normalizedCompanyName : '';
        this.profileImageUrl = nextProfileImageUrl;
        this.profileImagePreviewUrl = nextProfileImageUrl;
        this.pendingProfileImageFile = null;
        this.profileImageMarkedForRemoval = false;
        this.documents = nextDocuments;
        this.pendingDocumentFiles = [];
        this.documentPathsMarkedForRemoval.clear();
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
      } else if (code.startsWith('storage/') || corsLikeError) {
        this.zone.run(() => {
          this.errorMessage = 'Datei-Upload blockiert. Bitte Firebase Storage-Bucket sowie Storage Rules/CORS für localhost:4200 und Jobpoint.me prüfen.';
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
        this.documentUploading = false;
        this.cdr.detectChanges();
      });
    }
  }
}

