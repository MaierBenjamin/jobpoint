import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, updateProfile } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, hasFirebaseConfig, initFirebaseAuth } from '../../../firebase';
import { normalizePhoneNumber, phoneNumberValidator } from '../../../validators/phone.validator';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './register.html',
  styleUrls: ['./register.css'],
})
export class RegisterComponent {
  loading = false;
  error = '';
  ok = '';

  form;

  constructor(private fb: FormBuilder, private router: Router) {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, phoneNumberValidator()]],
      age: [null as number | null, [Validators.required, Validators.min(13), Validators.max(120)]],
      qualifications: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]],
      aboutMe: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
      isCompany: [false],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

async register() {
  this.error = '';
  this.ok = '';

  if (!hasFirebaseConfig()) {
    this.error = 'Firebase ist noch nicht konfiguriert';
    return;
  }

  if (this.form.invalid) {
    this.form.markAllAsTouched();
    return;
  }

  this.loading = true;

  try {
    const { email, password, firstName, lastName, phone, age, qualifications, aboutMe, isCompany } =
      this.form.getRawValue();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const normalizedPhone = normalizePhoneNumber(phone as string);

    await initFirebaseAuth();
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password as string);

    await updateProfile(cred.user, {
      displayName: `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim() || null,
    });

    await setDoc(doc(db, 'users', cred.user.uid), {
      firstName,
      lastName,
      email: normalizedEmail,
      phone: normalizedPhone,
      age,
      qualifications,
      aboutMe,
      isCompany,
      isAdmin: false,
      createdAt: serverTimestamp(),
    });

    await sendEmailVerification(cred.user);
    await signOut(auth);

    this.ok = 'Registrierung erfolgreich. Bitte bestätige jetzt deine E-Mail-Adresse.';
    await this.router.navigate(['/login'], { queryParams: { verification: 'sent' } });
  } catch (e: any) {
    const code = String(e?.code || '');

    if (code === 'auth/email-already-in-use') {
      this.error = 'Diese E-Mail ist bereits registriert. Bitte melde dich an oder nutze Passwort vergessen.';
    } else if (code === 'auth/weak-password') {
      this.error = 'Das Passwort ist zu schwach. Bitte mindestens 6 Zeichen verwenden.';
    } else if (code === 'auth/invalid-email') {
      this.error = 'Die E-Mail-Adresse ist ungültig.';
    } else if (code === 'auth/operation-not-allowed') {
      this.error = 'E-Mail/Passwort-Login ist in Firebase Auth nicht aktiviert.';
    } else if (code === 'auth/unauthorized-domain') {
      this.error = 'Diese Domain ist in Firebase Auth nicht freigegeben.';
    } else if (code === 'auth/network-request-failed') {
      this.error = 'Netzwerkfehler. Bitte prüfe Verbindung, Adblocker und versuche es erneut.';
    } else if (code === 'auth/too-many-requests') {
      this.error = 'Zu viele Anfragen. Bitte warte kurz und versuche es erneut.';
    } else {
      this.error = `${code} ${e?.message ?? 'Registrierung fehlgeschlagen'}`.trim();
    }

    console.error('Register error:', e);
  } finally {
    this.loading = false;
  }
}
}