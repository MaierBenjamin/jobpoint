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

      if (!user || !jobId || !applicationId || !sessionId) {
        this.error.set('Zahlungsdaten fehlen.');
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
        this.error.set('Stripe hat diese Zahlung noch nicht als erfolgreich markiert.');
        return;
      }

      await this.jobService.markPaymentConfirmed(jobId, applicationId, user.uid);
    } catch {
      this.error.set('Zahlung wurde verarbeitet, aber Status konnte nicht aktualisiert werden.');
    } finally {
      this.loading.set(false);
    }
  }

  goToDashboard(): void {
    void this.router.navigate(['/dashboard']);
  }
}
