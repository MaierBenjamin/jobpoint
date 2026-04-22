import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthStateService } from '../../../auth-state.service';
import { JobService } from '../../../services/job.service';

@Component({
  selector: 'app-checkout-success',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './checkout-success.html',
  styleUrl: './checkout-success.css',
})
export class CheckoutSuccess implements OnInit {
  loading = signal(true);
  error = signal('');
  paymentSucceeded = signal(false);
  paymentFailed = signal(false);
  private jobId = signal<string | null>(null);
  private applicationId = signal<string | null>(null);

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authState = inject(AuthStateService);
  private jobService = inject(JobService);
  private http = inject(HttpClient);

  async ngOnInit(): Promise<void> {
    try {
      await this.authState.waitForAuthInit();
      const user = this.authState.user;

      const jobId = this.route.snapshot.queryParamMap.get('jobId');
      const applicationId = this.route.snapshot.queryParamMap.get('applicationId');
      const sessionId = this.route.snapshot.queryParamMap.get('session_id');

      this.jobId.set(jobId);
      this.applicationId.set(applicationId);

      if (!user || !jobId || !applicationId || !sessionId) {
        this.paymentFailed.set(true);
        this.error.set('Zahlung fehlgeschlagen. Zahlungsdaten fehlen.');
        return;
      }

      const verify = await firstValueFrom(
        this.http.post<{ paid: boolean }>('/api/verify-checkout-session', {
          sessionId,
          jobId,
          applicationId,
        })
      );

      if (!verify?.paid) {
        this.paymentFailed.set(true);
        this.error.set('Zahlung fehlgeschlagen oder abgebrochen. Bitte versuche es erneut.');
        return;
      }

      await this.jobService.markPaymentConfirmed(jobId, applicationId, user.uid);
      this.paymentSucceeded.set(true);
    } catch {
      this.paymentFailed.set(true);
      this.error.set('Zahlung fehlgeschlagen. Bitte versuche es erneut.');
    } finally {
      this.loading.set(false);
    }
  }

  goToDashboard(): void {
    void this.router.navigate(['/dashboard']);
  }

  retryPayment(): void {
    const jobId = this.jobId();
    const applicationId = this.applicationId();

    if (!jobId || !applicationId) {
      void this.router.navigate(['/dashboard']);
      return;
    }

    void this.router.navigate(['/checkout', jobId, applicationId]);
  }
}
