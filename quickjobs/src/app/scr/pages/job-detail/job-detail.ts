import { ChangeDetectorRef, Component, computed, inject, NgZone, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { JobService, Job } from '../../../services/job.service';
import { AuthStateService } from '../../../auth-state.service';

@Component({
  selector: 'app-job-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.css',
})
export class JobDetail implements OnInit {
  job: Job | null = null;
  loading = true;
  pageError = '';
  error = '';
  statusHint = '';
  successMessage = '';
  motivation = '';
  applied = false;
  alreadyApplied = false;
  submittingApplication = false;

  // Anzeigebetrag: Budget - 5 CHF (ohne MWSt)
  displayedBudget = computed(() => (this.job?.budget ?? 0) - 5);

  private route = inject(ActivatedRoute);
  private jobService = inject(JobService);
  private authState = inject(AuthStateService);
  private cdr = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

  async ngOnInit() {
    this.job = this.route.snapshot.data['job'];

    if (!this.job) {
      this.pageError = 'Job nicht gefunden.';
      this.loading = false;
      return;
    }

    // Zeige Job-Daten direkt, ohne zu warten auf Auth-Prüfung.
    this.loading = false;

    await this.authState.waitForAuthInit();
    const user = this.authState.user;

    if (user && this.job.id) {
      try {
        const timeout = new Promise<boolean>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 5000)
        );
        this.applied = await Promise.race([
          this.jobService.hasAppliedToJob(this.job.id, user.uid),
          timeout,
        ]);

        if (this.applied) {
          this.alreadyApplied = true;
          this.successMessage = 'Du hast dich bereits auf diesen Job beworben.';
        }
      } catch {
        this.applied = false;
        this.statusHint = 'Bewerbungsstatus konnte nicht geladen werden. Du kannst dich trotzdem bewerben.';
      }
    }
  }

  async applyForJob() {
    if (!this.job || !this.job.id) return;
    if (this.submittingApplication) return;

    this.error = '';
    this.successMessage = '';
    this.statusHint = '';

    const user = this.authState.user;
    if (!user) {
      this.error = 'Du musst eingeloggt sein, um dich zu bewerben.';
      return;
    }

    if (this.job.createdBy === user.uid) {
      this.error = 'Du kannst dich nicht auf deinen eigenen Job bewerben.';
      return;
    }

    if (this.job.status !== 'open') {
      this.error = 'Dieser Job ist nicht mehr offen.';
      return;
    }

    if (this.applied) {
      this.error = 'Du hast dich bereits auf diesen Job beworben.';
      return;
    }

    if (this.motivation.trim().length < 20) {
      this.error = 'Bitte schreibe ein Motivationsschreiben mit mindestens 20 Zeichen.';
      return;
    }

    try {
      this.submittingApplication = true;
      await this.jobService.submitApplication(
        this.job,
        user.uid,
        this.motivation,
        {
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
        },
      );

      this.zone.run(() => {
        this.applied = true;
        this.alreadyApplied = true;
        this.successMessage = 'Bewerbung erfolgreich.';
        this.motivation = '';
        this.submittingApplication = false;
        this.cdr.detectChanges();
      });
    } catch (e: any) {
      this.zone.run(() => {
        this.error = 'Fehler beim Bewerben: ' + (e?.message || e?.toString() || e);
        this.submittingApplication = false;
        this.cdr.detectChanges();
      });
    }
  }

  isOwnJob(): boolean {
    const user = this.authState.user;
    return !!(user && this.job?.createdBy === user.uid);
  }
}