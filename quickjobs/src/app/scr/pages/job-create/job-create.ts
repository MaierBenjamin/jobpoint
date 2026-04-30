import { Component, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FirebaseError } from 'firebase/app';
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { getFirebaseDb } from '../../../services/../firebase';
import { AuthStateService } from '../../../auth-state.service';

type JobCreatePayload = {
  title: string;
  description: string;
  serviceNeededAt?: string;
  qualifications?: string;
  category: string;
  location: string;
  budget: number;
  status: 'open';
  isUrgent: boolean;
  urgentFeeChf?: number;
  createdBy: string;
  createdByName: string;
  createdByIsCompany: boolean;
};

@Component({
  selector: 'app-job-create',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './job-create.html',
  styleUrl: './job-create.css',
})
export class JobCreate {
  private static readonly MAX_JOBS_PER_DAY = 5;
  private static readonly URGENT_FEE_CHF = 1.9;
  private static readonly URGENT_PENDING_STORAGE_KEY = 'pendingUrgentJobCreate';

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
  private http = inject(HttpClient);

  private async getCreatedJobsTodayCount(userId: string): Promise<number> {
    const db = getFirebaseDb();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const jobsRef = collection(db, 'jobs');
    const q = query(jobsRef, where('createdBy', '==', userId));

    const snapshot = await getDocs(q);
    return snapshot.docs.filter((jobDoc) => {
      const createdAt = (jobDoc.data() as { createdAt?: { toDate?: () => Date } }).createdAt;
      if (!createdAt?.toDate) {
        return false;
      }

      return createdAt.toDate() >= todayStart;
    }).length;
  }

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

  private buildJobData(profile: {
    firstName?: string;
    lastName?: string;
    isCompany?: boolean;
    companyName?: string;
  }, user: { uid: string; displayName?: string | null }): JobCreatePayload {
    const data: JobCreatePayload = {
      title: String(this.form.value.title || '').trim(),
      description: String(this.form.value.description || '').trim(),
      category: String(this.form.value.category || '').trim(),
      location: String(this.form.value.location || '').trim(),
      budget: Number(this.form.value.budget || 0),
      status: 'open',
      isUrgent: !!this.form.value.isUrgent,
      createdBy: user.uid,
      createdByName: '',
      createdByIsCompany: false,
    };

    if (data.isUrgent) {
      data.urgentFeeChf = JobCreate.URGENT_FEE_CHF;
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

    const fullName = `${String(profile.firstName || '').trim()} ${String(profile.lastName || '').trim()}`.trim();
    const companyName = String(profile.companyName || '').trim();
    const isCompany = !!profile.isCompany;
    const creatorName = isCompany
      ? (companyName || fullName || String(user.displayName || '').trim() || 'Unbekannt')
      : (fullName || String(user.displayName || '').trim() || 'Unbekannt');

    data.createdByName = creatorName;
    data.createdByIsCompany = isCompany;

    return data;
  }

  private persistUrgentJobPayload(userId: string, data: JobCreatePayload): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.sessionStorage.setItem(
      JobCreate.URGENT_PENDING_STORAGE_KEY,
      JSON.stringify({ userId, data })
    );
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

      if (!user?.uid) {
        this.error = 'Bitte melde dich zuerst an.';
        return;
      }

      const userDoc = await getDoc(doc(db, 'users', user.uid));
      const profile = userDoc.exists()
        ? userDoc.data() as { firstName?: string; lastName?: string; isCompany?: boolean; companyName?: string; isAdmin?: boolean }
        : {};

      if (!profile.isAdmin) {
        const jobsCreatedToday = await this.getCreatedJobsTodayCount(user.uid);
        if (jobsCreatedToday >= JobCreate.MAX_JOBS_PER_DAY) {
          this.error = `Du kannst pro Tag maximal ${JobCreate.MAX_JOBS_PER_DAY} Jobs erstellen. Versuche es morgen erneut.`;
          return;
        }
      }

      const data = this.buildJobData(profile, user);

      if (data.isUrgent) {
        this.persistUrgentJobPayload(user.uid, data);

        const checkout = await firstValueFrom(
          this.http.post<{ url: string }>('/api/create-urgent-job-checkout-session', {
            jobTitle: String(data.title || 'Job'),
          })
        );

        if (!checkout?.url) {
          this.error = 'Stripe-URL konnte nicht erstellt werden.';
          return;
        }

        if (typeof window !== 'undefined') {
          window.location.href = checkout.url;
          return;
        }
      }

      await addDoc(collection(db, 'jobs'), {
        ...data,
        createdAt: serverTimestamp(),
      });
      this.router.navigate(['/jobs']);
    } catch (e: unknown) {
      if (e instanceof FirebaseError) {
        if (e.code === 'permission-denied') {
          this.error = 'Keine Berechtigung zum Erstellen dieses Jobs. Bitte neu einloggen und erneut versuchen.';
          return;
        }

        if (e.code === 'failed-precondition') {
          this.error = 'Firestore benötigt noch einen Index für diese Abfrage. Bitte kurz später erneut versuchen.';
          return;
        }

        if (e.code === 'unavailable') {
          this.error = 'Firestore ist aktuell nicht erreichbar. Bitte Internetverbindung prüfen und erneut versuchen.';
          return;
        }
      }

      this.error = 'Fehler beim Speichern. Bitte versuche es erneut.';
    } finally {
      this.loading = false;
    }
  }
}
