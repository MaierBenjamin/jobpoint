import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthStateService } from '../../../auth-state.service';
import { Job, JobApplication, JobService } from '../../../services/job.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './checkout.html',
  styleUrl: './checkout.css',
})
export class Checkout implements OnInit {
  loading = signal(true);
  confirming = signal(false);
  cancelling = signal(false);
  error = signal('');
  success = signal('');
  job = signal<Job | null>(null);
  application = signal<JobApplication | null>(null);

  // Originalbetrag für Stripe (vor Abzug der -5 CHF)
  originalTotal = computed(() => this.job()?.budget ?? 0);
  // Anzeigebetrag (Original - und Anzeige
  originalTotal = computed(() => this.job()?.budget ?? 0);
  // Anzeigebetrag (Originalbetrag)
  total = computed(() => this.originalTotal()
  private router = inject(Router);
  private authState = inject(AuthStateService);
  private jobService = inject(JobService);
  private http = inject(HttpClient);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    this.error.set('');

    try {
      await this.authState.waitForAuthInit();
      const user = this.authState.user;

      if (!user) {
        this.error.set('Bitte melde dich zuerst an.');
        return;
      }

      const jobId = this.route.snapshot.paramMap.get('jobId');
      const applicationId = this.route.snapshot.paramMap.get('applicationId');

      if (!jobId || !applicationId) {
        this.error.set('Checkout-Daten fehlen.');
        return;
      }

      const [job, applications] = await Promise.all([
        this.jobService.getJobById(jobId),
        this.jobService.getApplicationsForJob(jobId),
      ]);

      if (!job) {
        this.error.set('Der Job wurde nicht gefunden.');
        return;
      }

      if (job.createdBy && job.createdBy !== user.uid) {
        this.error.set('Du darfst diese Zahlung nicht bestätigen.');
        return;
      }

      const selectedApplication = applications.find((application) => application.id === applicationId);

      if (!selectedApplication) {
        this.error.set('Die ausgewählte Bewerbung wurde nicht gefunden.');
        return;
      }

      this.job.set(job);
      this.application.set(selectedApplication);
    } catch {
      this.error.set('Checkout konnte nicht geladen werden.');
    } finally {
      this.loading.set(false);
    }
  }

  async redirectToStripe(): Promise<void> {
    const job = this.job();
    const application = this.application();

    if (!job?.id || !application?.id) {
      this.error.set('Checkout-Daten fehlen.');
      return;
    }

    this.confirming.set(true);
    this.error.set('');

    try {
      const response = await firstValueFrom(
        this.http.post<{ url: string }>('/api/create-checkout-session', {
          jobId: job.id,
          applicationId: application.id,
          applicantName: application.applicantName,
          amount: this.total(),
          jobTitle: job.title,
        })
      );

      if (!response?.url) {
        this.error.set('Stripe-URL konnte nicht abgerufen werden.');
        return;
      }

      window.location.href = response.url;
    } catch (e: any) {
      const apiError = e?.error?.error;
      const apiDetails = e?.error?.details;

      if (apiDetails && apiError && apiError !== 'Stripe session konnte nicht erstellt werden.') {
        this.error.set(`${apiError} (${apiDetails})`);
      } else {
        this.error.set(apiDetails || apiError || e?.message || 'Zahlung konnte nicht gestartet werden.');
      }
    } finally {
      this.confirming.set(false);
    }
  }

  async cancelPayment(): Promise<void> {
    const user = this.authState.user;
    const job = this.job();

    if (!user || !job?.id) {
      this.error.set('Zahlung konnte nicht abgebrochen werden.');
      return;
    }

    const shouldCancel = typeof window === 'undefined'
      ? true
      : window.confirm('Willst du die aktuelle Zahlung abbrechen und die Bewerber-Auswahl wieder freigeben?');

    if (!shouldCancel) {
      return;
    }

    this.cancelling.set(true);
    this.error.set('');

    try {
      await this.jobService.cancelPayment(job.id, user.uid);
      await this.router.navigate(['/dashboard']);
    } catch (e: any) {
      this.error.set(e?.message || 'Zahlung konnte nicht abgebrochen werden.');
    } finally {
      this.cancelling.set(false);
    }
  }

  goBack(): void {
    void this.router.navigate(['/dashboard']);
  }
}
