import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  fetchSignInMethodsForEmail,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth, hasFirebaseConfig, initFirebaseAuth } from '../../../firebase';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './login.html',
  styleUrls: ['./login.css'],
})
export class LoginComponent {
  private static readonly AUTH_TIMEOUT_MS = 12000;

  loading = false;
  error = '';
  ok = '';
  forgotMode = false;

  form;
  resetForm;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private zone: NgZone,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
    this.resetForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
    });

    this.applyRouteMessage();
  }

  private updateUi(update: () => void): void {
    this.zone.run(() => {
      update();
      this.cdr.detectChanges();
    });
  }

  private withTimeout<T>(operation: Promise<T>, timeoutMs = LoginComponent.AUTH_TIMEOUT_MS): Promise<T> {
    return Promise.race([
      operation,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject({ code: 'app/timeout' }), timeoutMs)
      ),
    ]);
  }

  private applyRouteMessage() {
    const verificationState = this.route.snapshot.queryParamMap.get('verification');

    if (verificationState === 'sent') {
      this.ok = 'Bitte bestätige deine E-Mail-Adresse über den Link in der E-Mail. Prüfe auch deinen Spam-Ordner.';
    } else if (verificationState === 'required') {
      this.error = 'Bitte bestätige zuerst deine E-Mail-Adresse, bevor du geschützte Bereiche nutzt.';
    }
  }

  toggleForgot() {
    this.forgotMode = !this.forgotMode;
    this.error = '';
    this.ok = '';
  }

  async login() {
    this.updateUi(() => {
      this.error = '';
      this.ok = '';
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
      const { email, password } = this.form.getRawValue();
      const normalizedEmail = String(email || '').trim().toLowerCase();

      await this.withTimeout(initFirebaseAuth());
      const auth = getFirebaseAuth();

      const methods = await this.withTimeout(fetchSignInMethodsForEmail(auth, normalizedEmail));

      if (!methods.length) {
        this.updateUi(() => {
          this.error = 'Diese E-Mail-Adresse ist nicht registriert.';
        });
        return;
      }

      if (!methods.includes('password')) {
        this.updateUi(() => {
          this.error = 'Diese E-Mail ist registriert, aber nicht mit Passwort-Login. Nutze die passende Anmeldemethode.';
        });
        return;
      }

      const credential = await this.withTimeout(
        signInWithEmailAndPassword(auth, normalizedEmail, password as string)
      );

      await this.withTimeout(reload(credential.user));

      if (!credential.user.emailVerified) {
        this.updateUi(() => {
          this.error = 'Bitte bestätige zuerst deine E-Mail-Adresse. Ohne Bestätigung ist kein Login möglich.';
        });

        try {
          await this.withTimeout(sendEmailVerification(credential.user));
          this.updateUi(() => {
            this.ok = 'Wir haben dir eine neue Bestätigungs-E-Mail gesendet. Bitte prüfe auch den Spam-Ordner.';
          });
        } catch {
          this.updateUi(() => {
            this.ok = 'Deine E-Mail ist noch nicht bestätigt. Bitte prüfe dein Postfach und den Spam-Ordner.';
          });
        }

        await this.withTimeout(signOut(auth));
        return;
      }

      await this.router.navigate(['/']);
    } catch (e: any) {
      const code = e?.code as string | undefined;

      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        this.updateUi(() => {
          this.error = 'Das Passwort ist falsch.';
        });
      } else if (code === 'auth/user-not-found') {
        this.updateUi(() => {
          this.error = 'Diese E-Mail-Adresse ist nicht registriert.';
        });
      } else if (code === 'auth/invalid-email') {
        this.updateUi(() => {
          this.error = 'Die E-Mail-Adresse ist ungültig.';
        });
      } else if (code === 'auth/too-many-requests') {
        this.updateUi(() => {
          this.error = 'Zu viele Login-Versuche. Bitte warte kurz und versuche es erneut.';
        });
      } else if (code === 'auth/user-disabled') {
        this.updateUi(() => {
          this.error = 'Dieses Konto wurde deaktiviert. Bitte kontaktiere den Support.';
        });
      } else if (code === 'auth/network-request-failed') {
        this.updateUi(() => {
          this.error = 'Netzwerkfehler beim Login. Bitte Internetverbindung prüfen und erneut versuchen.';
        });
      } else if (code === 'app/timeout') {
        this.updateUi(() => {
          this.error = 'Der Login hat zu lange gedauert. Bitte erneut versuchen.';
        });
      } else {
        this.updateUi(() => {
          this.error = 'Login fehlgeschlagen. Bitte prüfe deine Eingaben und versuche es erneut.';
        });
      }
    } finally {
      this.updateUi(() => {
        this.loading = false;
      });
    }
  }

  async sendReset() {
    this.updateUi(() => {
      this.error = '';
      this.ok = '';
    });

    if (!hasFirebaseConfig()) {
      this.updateUi(() => {
        this.error = 'Firebase ist noch nicht konfiguriert';
      });
      return;
    }

    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }

    this.updateUi(() => {
      this.loading = true;
    });

    try {
      await this.withTimeout(initFirebaseAuth());
      const auth = getFirebaseAuth();
      const email = String(this.resetForm.getRawValue().email || '').trim().toLowerCase();

      const methods = await this.withTimeout(fetchSignInMethodsForEmail(auth, email));

      if (!methods.length) {
        this.updateUi(() => {
          this.error = 'Diese E-Mail-Adresse ist nicht registriert.';
        });
        return;
      }

      await this.withTimeout(sendPasswordResetEmail(auth, email));
      this.updateUi(() => {
        this.ok = 'Reset-Link wurde gesendet. Bitte überprüfe deine E-Mails. (überprüfe auch den Spam Ordner)';
      });
    } catch (e: any) {
      const code = e?.code as string | undefined;

      if (code === 'auth/user-not-found') {
        this.updateUi(() => {
          this.error = 'Diese E-Mail-Adresse ist nicht registriert.';
        });
      } else if (code === 'auth/invalid-email') {
        this.updateUi(() => {
          this.error = 'Ungültige E-Mail-Adresse.';
        });
      } else if (code === 'auth/too-many-requests') {
        this.updateUi(() => {
          this.error = 'Zu viele Versuche. Bitte später erneut probieren.';
        });
      } else if (code === 'auth/network-request-failed') {
        this.updateUi(() => {
          this.error = 'Netzwerkfehler beim Senden. Bitte Internetverbindung prüfen und erneut versuchen.';
        });
      } else if (code === 'app/timeout') {
        this.updateUi(() => {
          this.error = 'Die Anfrage hat zu lange gedauert. Bitte erneut versuchen.';
        });
      } else {
        this.updateUi(() => {
          this.error = 'Fehler beim Senden der E-Mail.';
        });
      }
    } finally {
      this.updateUi(() => {
        this.loading = false;
      });
    }
  }
}