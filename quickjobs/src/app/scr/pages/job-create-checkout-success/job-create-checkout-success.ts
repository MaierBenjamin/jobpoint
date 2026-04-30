import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FirebaseError } from 'firebase/app';
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { AuthStateService } from '../../../auth-state.service';
import { getFirebaseDb } from '../../../firebase';

type PendingUrgentJobPayload = {
  userId: string;
  data: {
    title: string;
    description: string;
    category: string;
    location: string;
    budget: number;
    isUrgent: true;
    urgentFeeChf: 1.9;
    qualifications?: string;
    serviceNeededAt?: string;
    createdBy: string;
    createdByName: string;
    createdByIsCompany: boolean;
  };
};

@Component({
  selector: 'app-job-create-checkout-success',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './job-create-checkout-success.html',
  styleUrl: '../checkout-success/checkout-success.css',
})
export class JobCreateCheckoutSuccess implements OnInit {
  private static readonly MAX_JOBS_PER_DAY = 5;
  private static readonly STORAGE_KEY = 'pendingUrgentJobCreate';
  private static readonly PROCESSED_SESSION_IDS_KEY = 'processedUrgentJobSessions';

  loading = signal(true);
  error = signal('');
  paymentSucceeded = signal(false);
  paymentFailed = signal(false);

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authState = inject(AuthStateService);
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

  private readProcessedSessionIds(): string[] {
    if (typeof window === 'undefined') {
      return [];
    }

    try {
      const raw = window.localStorage.getItem(JobCreateCheckoutSuccess.PROCESSED_SESSION_IDS_KEY);
      if (!raw) {
        return [];
      }

      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((v) => String(v)).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  private markSessionAsProcessed(sessionId: string): void {
    if (typeof window === 'undefined') {
      return;
    }

    const next = this.readProcessedSessionIds();
    if (!next.includes(sessionId)) {
      next.push(sessionId);
      window.localStorage.setItem(
        JobCreateCheckoutSuccess.PROCESSED_SESSION_IDS_KEY,
        JSON.stringify(next.slice(-20))
      );
    }
  }

  private readPendingPayload(): PendingUrgentJobPayload | null {
    if (typeof window === 'undefined') {
      return null;
    }

    const raw = window.sessionStorage.getItem(JobCreateCheckoutSuccess.STORAGE_KEY);
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as PendingUrgentJobPayload;
    } catch {
      return null;
    }
  }

  private clearPendingPayload(): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.sessionStorage.removeItem(JobCreateCheckoutSuccess.STORAGE_KEY);
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.authState.waitForAuthInit();
      const user = this.authState.user;
      const sessionId = this.route.snapshot.queryParamMap.get('session_id');

      if (!user || !sessionId) {
        this.paymentFailed.set(true);
        this.error.set('Zahlung fehlgeschlagen. Zahlungsdaten fehlen.');
        return;
      }

      if (this.readProcessedSessionIds().includes(sessionId)) {
        this.paymentSucceeded.set(true);
        return;
      }

      const verify = await firstValueFrom(
        this.http.post<{ paid: boolean }>('/api/verify-urgent-job-checkout-session', {
          sessionId,
        })
      );

      if (!verify?.paid) {
        this.paymentFailed.set(true);
        this.error.set('Zahlung fehlgeschlagen oder abgebrochen. Der Job wurde nicht erstellt.');
        return;
      }

      const payload = this.readPendingPayload();
      if (!payload || payload.userId !== user.uid || !payload.data) {
        this.paymentFailed.set(true);
        this.error.set('Zahlung war erfolgreich, aber die Jobdaten fehlen. Bitte Support kontaktieren.');
        return;
      }

      const db = getFirebaseDb();
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      const profile = userDoc.exists()
        ? userDoc.data() as { isAdmin?: boolean }
        : {};

      if (!profile.isAdmin) {
        const jobsCreatedToday = await this.getCreatedJobsTodayCount(user.uid);
        if (jobsCreatedToday >= JobCreateCheckoutSuccess.MAX_JOBS_PER_DAY) {
          this.paymentFailed.set(true);
          this.error.set('Zahlung war erfolgreich, aber dein Tageslimit ist erreicht. Bitte Support kontaktieren.');
          return;
        }
      }

      await addDoc(collection(db, 'jobs'), {
        ...payload.data,
        createdAt: serverTimestamp(),
      });

      this.markSessionAsProcessed(sessionId);
      this.clearPendingPayload();
      this.paymentSucceeded.set(true);
    } catch (e: unknown) {
      if (e instanceof FirebaseError && e.code === 'permission-denied') {
        this.paymentFailed.set(true);
        this.error.set('Keine Berechtigung zum Erstellen dieses Jobs. Bitte neu einloggen und erneut versuchen.');
      } else {
        this.paymentFailed.set(true);
        this.error.set('Zahlung fehlgeschlagen. Der Job wurde nicht erstellt. Bitte versuche es erneut.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  goToJobs(): void {
    void this.router.navigate(['/jobs']);
  }

  retryPayment(): void {
    void this.router.navigate(['/jobs/create']);
  }
}
