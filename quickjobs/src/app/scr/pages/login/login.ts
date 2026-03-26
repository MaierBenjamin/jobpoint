import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirebaseAuth, hasFirebaseConfig, initFirebaseAuth } from '../../../firebase';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './login.html',
  styleUrls: ['./login.css'],
})
export class LoginComponent {
  loading = false;
  error = '';
  ok = '';
  forgotMode = false;

  form;
  resetForm;

  constructor(private fb: FormBuilder, private router: Router) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
    });
    this.resetForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
    });
  }

  toggleForgot() {
    this.forgotMode = !this.forgotMode;
    this.error = '';
    this.ok = '';
  }

  async login() {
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
      const { email, password } = this.form.getRawValue();

      await initFirebaseAuth();
      const auth = getFirebaseAuth();

      await signInWithEmailAndPassword(auth, email as string, password as string);

      await this.router.navigate(['/']);
    } catch (e: any) {
      const code = e?.code as string | undefined;

      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        this.error = 'E-Mail oder Passwort ist falsch';
      } else if (code === 'auth/user-not-found') {
        this.error = 'Kein Benutzer mit dieser E-Mail gefunden';
      } else if (code === 'auth/invalid-email') {
        this.error = 'Ungültige E-Mail-Adresse';
      } else if (code === 'auth/too-many-requests') {
        this.error = 'Zu viele Versuche. Bitte später erneut probieren';
      } else {
        this.error = 'Login fehlgeschlagen';
      }
    } finally {
      this.loading = false;
    }
  }

  async sendReset() {
    this.error = '';
    this.ok = '';

    if (!hasFirebaseConfig()) {
      this.error = 'Firebase ist noch nicht konfiguriert';
      return;
    }

    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }

    this.loading = true;

    try {
      await initFirebaseAuth();
      const auth = getFirebaseAuth();
      const email = this.resetForm.getRawValue().email as string;

      await sendPasswordResetEmail(auth, email);
      this.ok = 'Reset-Link wurde gesendet. Bitte überprüfe deine E-Mails. (überprüfe auch den Spam Ordner)';
    } catch (e: any) {
      const code = e?.code as string | undefined;

      if (code === 'auth/user-not-found') {
        this.error = 'Diese E-Mail-Adresse ist nicht registriert.';
      } else if (code === 'auth/invalid-email') {
        this.error = 'Ungültige E-Mail-Adresse.';
      } else if (code === 'auth/too-many-requests') {
        this.error = 'Zu viele Versuche. Bitte später erneut probieren.';
      } else {
        this.error = 'Fehler beim Senden der E-Mail.';
      }
    } finally {
      this.loading = false;
    }
  }
}