import { Component, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { getFirebaseDb } from '../../../services/../firebase';
import { AuthStateService } from '../../../auth-state.service';

@Component({
  selector: 'app-job-create',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './job-create.html',
  styleUrl: './job-create.css',
})
export class JobCreate {
  form: FormGroup;
  loading = false;
  error = '';

  categories = [
    'Haushalt',
    'Garten',
    'Umzug',
    'Hund',
    'Schulisch',
    'Nachhilfe',
    'IT',
    'Handwerk',
    'Sonstiges',
  ];

  private fb = inject(FormBuilder);
  private router = inject(Router);
  private auth = inject(AuthStateService);

  constructor() {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(60)]],
      description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1200)]],
      serviceNeededAt: ['', [Validators.maxLength(120)]],
      qualifications: ['', [Validators.maxLength(400)]],
      category: ['', Validators.required],
      location: ['', Validators.required],
      budget: [null, [Validators.required, Validators.min(10)]],
      isUrgent: [false],
    });
  }

  async submit() {
    this.error = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    try {
      const db = getFirebaseDb();
      const user = this.auth.user;
      const data: any = {
        ...this.form.value,
        status: 'open',
        createdAt: serverTimestamp(),
      };

      data.isUrgent = !!this.form.value.isUrgent;
      if (data.isUrgent) {
        data.urgentFeeChf = 1.9;
      }
      const qualifications = (this.form.value.qualifications || '').trim();
      if (qualifications) {
        data.qualifications = qualifications;
      } else {
        delete data.qualifications;
      }

      const serviceNeededAt = (this.form.value.serviceNeededAt || '').trim();
      if (serviceNeededAt) {
        data.serviceNeededAt = serviceNeededAt;
      } else {
        delete data.serviceNeededAt;
      }

      if (user?.uid) {
        data.createdBy = user.uid;

        const userDoc = await getDoc(doc(db, 'users', user.uid));
        const profile = userDoc.exists() ? userDoc.data() as { firstName?: string; lastName?: string; isCompany?: boolean; companyName?: string } : {};
        const fullName = `${String(profile.firstName || '').trim()} ${String(profile.lastName || '').trim()}`.trim();
        const companyName = String(profile.companyName || '').trim();
        const isCompany = !!profile.isCompany;
        const creatorName = isCompany
          ? (companyName || fullName || String(user.displayName || '').trim() || 'Unbekannt')
          : (fullName || String(user.displayName || '').trim() || 'Unbekannt');

        data.createdByName = creatorName;
        data.createdByIsCompany = isCompany;
      }
      await addDoc(collection(db, 'jobs'), data);
      this.router.navigate(['/jobs']);
    } catch (e: any) {
      this.error = 'Fehler beim Speichern. Bitte versuche es erneut.';
    } finally {
      this.loading = false;
    }
  }
}
