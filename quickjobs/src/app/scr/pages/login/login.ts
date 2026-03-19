import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { signInWithEmailAndPassword } from 'firebase/auth';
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

  form;

  constructor(private fb: FormBuilder, private router: Router) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
    });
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
}