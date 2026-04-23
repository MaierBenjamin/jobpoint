import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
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

  async markAsPaid(): Promise<void> {
    const user = this.authState.user;
    const job = this.job();
    const application = this.application();

    if (!user || !job?.id || !application?.id) {
      this.error.set('Zahlungsstatus konnte nicht aktualisiert werden.');
      return;
    }

    this.confirming.set(true);
    this.error.set('');
    this.success.set('');

    try {
      await this.jobService.markPaymentPending(job.id, application.id, user.uid);
      this.success.set('Danke. Wir haben die Zahlung als eingereicht markiert.');
      await this.router.navigate(['/dashboard']);
    } catch (e: any) {
      this.error.set(e?.message || 'Zahlung konnte nicht eingereicht werden.');
    } finally {
      this.confirming.set(false);
    }
  }

  goBack(): void {
    void this.router.navigate(['/dashboard']);
  }
}
