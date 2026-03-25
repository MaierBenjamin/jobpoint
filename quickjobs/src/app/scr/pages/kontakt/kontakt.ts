import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import emailjs from '@emailjs/browser';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-kontakt',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './kontakt.html',
  styleUrl: './kontakt.css',
})
export class Kontakt {
  sending = false;
  successMessage = '';
  errorMessage = '';

  private cfg = environment.contact;

  form;

  constructor(private fb: FormBuilder) {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      subject: ['', [Validators.required, Validators.minLength(4)]],
      message: ['', [Validators.required, Validators.minLength(10)]],
    });
  }

  async submit(): Promise<void> {
    this.successMessage = '';
    this.errorMessage = '';

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    const templateParams = {
      name: raw.name ?? '',
      from_name: raw.name ?? '',
      from_email: raw.email ?? '',
      to_email: this.cfg.recipientEmail ?? '',
      subject: raw.subject ?? '',
      message: raw.message ?? '',
      reply_to: raw.email ?? '',
      time: new Date().toLocaleString('de-CH'),
    };

    this.sending = true;

    try {
      await emailjs.send(
        this.cfg.serviceId,
        this.cfg.templateId,
        templateParams,
        {
          publicKey: this.cfg.publicKey,
          limitRate: {
            throttle: 1000,
          },
        }
      );

      this.successMessage = 'Deine Nachricht wurde erfolgreich gesendet.';
      this.form.reset();
    } catch (error) {
      console.error('EmailJS send failed', error);

      const errorText =
        typeof error === 'object' &&
        error !== null &&
        'text' in error &&
        typeof error.text === 'string'
          ? error.text
          : 'Nachricht konnte nicht gesendet werden.';

      this.errorMessage = errorText;
    } finally {
      this.sending = false;
    }
  }
}
