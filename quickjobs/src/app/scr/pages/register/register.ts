import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, updateProfile } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseAuth, getFirebaseDb, getFirebaseStorage, hasFirebaseConfig, initFirebaseAuth } from '../../../firebase';
import { normalizePhoneNumber, phoneNumberValidator } from '../../../validators/phone.validator';
import { passwordValidator } from '../../../validators/password.validator';

type UserDocument = {
  name: string;
  url: string;
  storagePath: string;
  size: number;
  contentType: string;
  uploadedAt: string;
};

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './register.html',
  styleUrls: ['./register.css'],
})
export class RegisterComponent {
  private static readonly REQUEST_TIMEOUT_MS = 15000;

  loading = false;
  error = '';
  ok = '';
  documentError = '';
  selectedDocuments: File[] = [];

  form;

  private static readonly MAX_DOCUMENT_FILE_SIZE_BYTES = 5 * 1024 * 1024;
  private static readonly MAX_DOCUMENT_TOTAL_SIZE_BYTES = 12 * 1024 * 1024;
  private static readonly MAX_DOCUMENT_COUNT = 3;
  private static readonly ALLOWED_DOCUMENT_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']);
  private static readonly ALLOWED_DOCUMENT_MIME_PREFIXES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/',
  ];

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private zone: NgZone,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, phoneNumberValidator()]],
      age: [null as number | null, [Validators.required, Validators.min(13), Validators.max(120)]],
      qualifications: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]],
      aboutMe: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
      isCompany: [false],
      companyName: ['', [Validators.maxLength(120)]],
      password: ['', [Validators.required, passwordValidator()]],
    });

    this.form.controls.isCompany.valueChanges.subscribe(() => {
      this.applyCompanyNameValidation();
    });

    this.applyCompanyNameValidation();
  }

  private updateUi(update: () => void): void {
    this.zone.run(() => {
      update();
      this.cdr.detectChanges();
    });
  }

  private withTimeout<T>(operation: Promise<T>, timeoutMs = RegisterComponent.REQUEST_TIMEOUT_MS): Promise<T> {
    return Promise.race([
      operation,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject({ code: 'app/timeout' }), timeoutMs)
      ),
    ]);
  }

  private applyCompanyNameValidation(): void {
    const isCompany = !!this.form.controls.isCompany.value;
    const companyNameControl = this.form.controls.companyName;

    if (isCompany) {
      companyNameControl.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(120)]);
    } else {
      companyNameControl.setValue('', { emitEvent: false });
      companyNameControl.setValidators([Validators.maxLength(120)]);
      companyNameControl.setErrors(null);
    }

    companyNameControl.updateValueAndValidity({ emitEvent: false });
  }

  onDocumentsSelected(event: Event): void {
    this.documentError = '';
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);

    if (!files.length) {
      return;
    }

    for (const file of files) {
      if (this.selectedDocuments.length >= RegisterComponent.MAX_DOCUMENT_COUNT) {
        this.documentError = `Du kannst maximal ${RegisterComponent.MAX_DOCUMENT_COUNT} Dokumente hochladen.`;
        break;
      }

      if (!this.isAllowedDocument(file)) {
        this.documentError = 'Nur PDF, DOC, DOCX, JPG und PNG sind erlaubt.';
        continue;
      }

      if (file.size > RegisterComponent.MAX_DOCUMENT_FILE_SIZE_BYTES) {
        this.documentError = `Jede Datei darf maximal ${this.formatMb(RegisterComponent.MAX_DOCUMENT_FILE_SIZE_BYTES)} MB gross sein.`;
        continue;
      }

      const nextTotal = this.getSelectedDocumentsTotalSize() + file.size;
      if (nextTotal > RegisterComponent.MAX_DOCUMENT_TOTAL_SIZE_BYTES) {
        this.documentError = `Die Gesamtgroesse aller Dokumente darf ${this.formatMb(RegisterComponent.MAX_DOCUMENT_TOTAL_SIZE_BYTES)} MB nicht ueberschreiten.`;
        continue;
      }

      this.selectedDocuments.push(file);
    }

    if (input) {
      input.value = '';
    }
  }

  removeSelectedDocument(index: number): void {
    if (index < 0 || index >= this.selectedDocuments.length) {
      return;
    }
    this.selectedDocuments.splice(index, 1);
    this.documentError = '';
  }

  getSelectedDocumentsTotalSize(): number {
    return this.selectedDocuments.reduce((sum, file) => sum + file.size, 0);
  }

  private isAllowedDocument(file: File): boolean {
    const extension = (file.name.split('.').pop() || '').toLowerCase();
    const mimeType = String(file.type || '').toLowerCase();
    const extensionAllowed = RegisterComponent.ALLOWED_DOCUMENT_EXTENSIONS.has(extension);
    const mimeAllowed = RegisterComponent.ALLOWED_DOCUMENT_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));

    return extensionAllowed || mimeAllowed;
  }

  private sanitizeFileName(name: string): string {
    const cleaned = name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return cleaned || `datei-${Date.now()}.dat`;
  }

  private formatMb(bytes: number): string {
    return (bytes / (1024 * 1024)).toFixed(0);
  }

  private async uploadRegistrationDocuments(userId: string): Promise<UserDocument[]> {
    if (!this.selectedDocuments.length) {
      return [];
    }

    const storage = getFirebaseStorage();
    const uploadedAt = new Date().toISOString();

    const documents = await Promise.all(
      this.selectedDocuments.map(async (file, index) => {
        const storagePath = `users/${userId}/documents/${Date.now()}-${index}-${this.sanitizeFileName(file.name)}`;
        const fileRef = ref(storage, storagePath);

        await uploadBytes(fileRef, file, {
          contentType: file.type || 'application/octet-stream',
          cacheControl: 'private,max-age=3600',
        });

        const url = await getDownloadURL(fileRef);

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

    return documents;
  }

async register() {
  this.updateUi(() => {
    this.error = '';
    this.ok = '';
    this.documentError = '';
  });

  if (!hasFirebaseConfig()) {
    this.updateUi(() => {
      this.error = 'Firebase ist noch nicht konfiguriert';
    });
    return;
  }

  if (this.form.invalid) {
    this.form.markAllAsTouched();
    return;
  }

  this.updateUi(() => {
    this.loading = true;
  });

  try {
    const { email, password, firstName, lastName, phone, age, qualifications, aboutMe, isCompany, companyName } =
      this.form.getRawValue();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const normalizedPhone = normalizePhoneNumber(phone as string);
    const normalizedCompanyName = String(companyName || '').trim();

    if (isCompany && normalizedCompanyName.length < 2) {
      this.updateUi(() => {
        this.error = 'Bitte gib einen gültigen Unternehmensnamen ein.';
        this.loading = false;
      });
      return;
    }

    await this.withTimeout(initFirebaseAuth());
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    const cred = await this.withTimeout(
      createUserWithEmailAndPassword(auth, normalizedEmail, password as string)
    );

    await this.withTimeout(updateProfile(cred.user, {
      displayName: `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim() || null,
    }));

    const documents = await this.withTimeout(this.uploadRegistrationDocuments(cred.user.uid));

    await this.withTimeout(setDoc(doc(db, 'users', cred.user.uid), {
      firstName,
      lastName,
      email: normalizedEmail,
      phone: normalizedPhone,
      age,
      qualifications,
      aboutMe,
      documents,
      isCompany,
      companyName: isCompany ? normalizedCompanyName : '',
      isAdmin: false,
      createdAt: serverTimestamp(),
    }));

    await this.withTimeout(sendEmailVerification(cred.user));
    await this.withTimeout(signOut(auth));

    this.updateUi(() => {
      this.ok = 'Registrierung erfolgreich. Bitte bestätige jetzt deine E-Mail-Adresse.';
    });
    await this.router.navigate(['/login'], { queryParams: { verification: 'sent' } });
  } catch (e: any) {
    const code = String(e?.code || '');
    const message = String(e?.message || '');
    const corsLikeError =
      /cors|preflight|failed to fetch|networkerror|network request failed/i.test(message);

    if (code === 'auth/email-already-in-use') {
      this.updateUi(() => {
        this.error = 'Diese E-Mail ist bereits registriert. Bitte melde dich an oder nutze Passwort vergessen.';
      });
    } else if (code === 'auth/weak-password') {
      this.updateUi(() => {
        this.error = 'Das Passwort ist zu schwach. Bitte mindestens 6 Zeichen verwenden.';
      });
    } else if (code === 'auth/invalid-email') {
      this.updateUi(() => {
        this.error = 'Die E-Mail-Adresse ist ungültig.';
      });
    } else if (code === 'auth/operation-not-allowed') {
      this.updateUi(() => {
        this.error = 'E-Mail/Passwort-Login ist in Firebase Auth nicht aktiviert.';
      });
    } else if (code === 'auth/unauthorized-domain') {
      this.updateUi(() => {
        this.error = 'Diese Domain ist in Firebase Auth nicht freigegeben.';
      });
    } else if (code === 'auth/network-request-failed') {
      this.updateUi(() => {
        this.error = 'Netzwerkfehler. Bitte prüfe Verbindung, Adblocker und versuche es erneut.';
      });
    } else if (code === 'auth/too-many-requests') {
      this.updateUi(() => {
        this.error = 'Zu viele Anfragen. Bitte warte kurz und versuche es erneut.';
      });
    } else if (code === 'app/timeout') {
      this.updateUi(() => {
        this.error = 'Die Registrierung hat zu lange gedauert. Bitte erneut versuchen.';
      });
    } else if (code.startsWith('storage/') || corsLikeError) {
      this.updateUi(() => {
        this.error = 'Dokument-Upload blockiert. Bitte prüfe Firebase Storage-Bucket, Storage Rules und CORS für localhost:4200.';
      });
    } else {
      this.updateUi(() => {
        this.error = `${code} ${e?.message ?? 'Registrierung fehlgeschlagen'}`.trim();
      });
    }

    console.error('Register error:', e);
  } finally {
    this.updateUi(() => {
      this.loading = false;
    });
  }
}
}