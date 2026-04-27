
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { JobService, Job, JobApplication } from '../../../services/job.service';
import { AuthStateService } from '../../../auth-state.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  myJobs = signal<Job[]>([]);
  createdJobs = signal<Job[]>([]);
  applicationsByJob = signal<Record<string, JobApplication[]>>({});
  loadingApplicationsByJob = signal<Record<string, boolean>>({});
  loading = signal(true);
  deletingJobId = signal<string | null>(null);
  cancellingPaymentJobId = signal<string | null>(null);
  selectingApplicationId = signal<string | null>(null);
  submittingRatingJobId = signal<string | null>(null);
  ratingForms = signal<Record<string, { points: number; reason: string }>>({});
  ratingSuccessJobIds = signal<Set<string>>(new Set());
  error = signal('');
  success = signal('');

  activeMyJobs = computed(() => this.myJobs().filter(job => job.status !== 'completed'));
  activeCreatedJobs = computed(() => this.createdJobs().filter(job => job.status !== 'completed'));
  assignedCreatedJobs = computed(() => this.createdJobs().filter(job => job.status === 'assigned'));
  completedJobs = computed(() => {
    const seen = new Set<string>();
    return [...this.createdJobs(), ...this.myJobs()].filter(job => {
      if (job.status !== 'completed' || !job.id || seen.has(job.id)) return false;
      seen.add(job.id);
      return true;
    });
  });

  applicantProfiles = signal<Record<string, { avgRating?: number; ratingCount?: number }>>({});

  totalApplications = computed(() =>
    Object.values(this.applicationsByJob()).reduce((sum, applications) => sum + applications.length, 0)
  );
  total = computed(() => this.myJobs().reduce((sum, job) => sum + (job.budget || 0), 0));

  private jobService = inject(JobService);
  private authState = inject(AuthStateService);
  private router = inject(Router);

  async ngOnInit() {
    await this.loadJobs();
  }

  async deleteJob(job: Job) {
    const user = this.authState.user;

    if (!user || !job.id || job.createdBy !== user.uid) {
      this.error.set('Dieser Job kann nicht gelöscht werden.');
      return;
    }

    if (job.status === 'completed') {
      this.error.set('Abgeschlossene Jobs können nur von einem Admin gelöscht werden.');
      return;
    }

    const shouldDelete = typeof window === 'undefined'
      ? true
      : window.confirm(`Job "${job.title}" wirklich löschen?`);

    if (!shouldDelete) {
      return;
    }

    this.deletingJobId.set(job.id);
    this.error.set('');
    this.success.set('');

    try {
      await this.jobService.deleteJob(job.id);
      this.createdJobs.update((jobs) => jobs.filter((currentJob) => currentJob.id !== job.id));
      this.myJobs.update((jobs) => jobs.filter((currentJob) => currentJob.id !== job.id));
      this.applicationsByJob.update((all) => {
        const next = { ...all };
        delete next[job.id!];
        return next;
      });
      this.success.set('Job erfolgreich gelöscht.');
    } catch {
      this.error.set('Fehler beim Löschen des Jobs.');
    } finally {
      this.deletingJobId.set(null);
    }
  }

  async cancelPayment(job: Job) {
    const user = this.authState.user;

    if (!user || !job.id || job.createdBy !== user.uid) {
      this.error.set('Diese Zahlung kann nicht abgebrochen werden.');
      return;
    }

    if (job.paymentStatus === 'confirmed') {
      this.error.set('Eine bestätigte Zahlung kann nicht abgebrochen werden.');
      return;
    }

    const shouldCancel = typeof window === 'undefined'
      ? true
      : window.confirm('Willst du die aktuelle Zahlung abbrechen? Die Bewerber-Auswahl wird wieder freigegeben.');

    if (!shouldCancel) {
      return;
    }

    this.cancellingPaymentJobId.set(job.id);
    this.error.set('');
    this.success.set('');

    try {
      await this.jobService.cancelPayment(job.id, user.uid);
      this.createdJobs.update((jobs) =>
        jobs.map((currentJob) =>
          currentJob.id === job.id
            ? {
                ...currentJob,
                status: 'open',
                assignedTo: undefined,
                assignedApplicantName: undefined,
                assignedAt: undefined,
                selectedApplicationId: undefined,
                paymentStatus: 'not_started' as const,
                paymentRequestedAt: undefined,
                paymentConfirmedAt: undefined,
              }
            : currentJob
        )
      );
      this.applicationsByJob.update((all) => {
        if (!job.id) return all;
        const applications = all[job.id] ?? [];
        const nextApplications = applications.map((app) => ({
          ...app,
          status: 'pending' as const,
          selectedAt: undefined,
        }));
        return {
          ...all,
          [job.id]: nextApplications,
        };
      });
      this.success.set('Zahlung erfolgreich abgebrochen. Bewerberauswahl wurde zurückgesetzt.');
    } catch (e: any) {
      this.error.set(e?.message || 'Fehler beim Abbrechen der Zahlung.');
    } finally {
      this.cancellingPaymentJobId.set(null);
    }
  }

  getApplications(jobId?: string): JobApplication[] {
    if (!jobId) {
      return [];
    }

    return this.applicationsByJob()[jobId] ?? [];
  }

  getVisibleApplications(job?: Job): JobApplication[] {
    if (!job?.id) {
      return [];
    }

    const applications = this.getApplications(job.id);

    if (job.status === 'assigned' && job.paymentStatus === 'confirmed') {
      return applications.filter((application) => application.status === 'selected');
    }

    return applications;
  }

  canReselectApplicant(job: Job): boolean {
    return job.status === 'assigned' && job.paymentStatus !== 'confirmed';
  }

  canAssignApplicant(job: Job, application: JobApplication): boolean {
    if (this.selectingApplicationId() === application.id) {
      return false;
    }

    if (job.status === 'open') {
      return application.status === 'pending';
    }

    if (this.canReselectApplicant(job)) {
      return application.id !== job.selectedApplicationId;
    }

    return false;
  }

  canShowApplicationContact(job: Job, application: JobApplication): boolean {
    return job.paymentStatus === 'confirmed' && application.status === 'selected';
  }

  canShowSelectedContact(job: Job): boolean {
    return job.paymentStatus === 'confirmed';
  }

  paymentStatusLabel(job: Job): string {
    if (job.paymentStatus === 'confirmed') {
      return 'bezahlt / bestätigt';
    }

    if (job.paymentStatus === 'pending') {
      return 'Zahlung wird automatisch bestätigt';
    }

    return 'Zahlung offen';
  }

  getVisibleApplicationsCount(job?: Job): number {
    return this.getVisibleApplications(job).length;
  }

  isApplicationsLoading(jobId?: string): boolean {
    if (!jobId) {
      return false;
    }

    return !!this.loadingApplicationsByJob()[jobId];
  }

  async assignApplicant(job: Job, application: JobApplication) {
    const user = this.authState.user;

    if (!user || !job.id || !application.id || job.createdBy !== user.uid) {
      this.error.set('Dieser Bewerber kann nicht ausgewählt werden.');
      return;
    }

    if (job.status === 'assigned' && job.paymentStatus === 'confirmed') {
      this.error.set('Dieser Job wurde bereits bezahlt und bestätigt.');
      return;
    }

    const shouldAssign = typeof window === 'undefined'
      ? true
      : window.confirm(`Moechtest du ${application.applicantName} fuer "${job.title}" auswählen?`);

    if (!shouldAssign) {
      return;
    }

    this.selectingApplicationId.set(application.id);
    this.error.set('');
    this.success.set('');

    try {
      await this.jobService.assignApplicant(job, application, user.uid);

      this.createdJobs.update((jobs) =>
        jobs.map((currentJob) =>
          currentJob.id === job.id
            ? {
                ...currentJob,
                status: 'assigned',
                assignedTo: application.applicantId,
                assignedApplicantName: application.applicantName,
                selectedApplicationId: application.id,
                paymentStatus: 'not_started',
              }
            : currentJob
        )
      );

      const canReselect = this.canReselectApplicant(job);

      this.applicationsByJob.update((all) => {
        const currentApplications = all[job.id!] ?? [];
        const nextApplications: JobApplication[] = currentApplications.map((currentApplication) => {
          const nextStatus: JobApplication['status'] = currentApplication.id === application.id
            ? 'selected'
            : canReselect ? 'pending' : 'rejected';

          return {
            ...currentApplication,
            status: nextStatus,
          };
        });

        return {
          ...all,
          [job.id!]: nextApplications,
        };
      });

      this.success.set('Bewerber wurde ausgewählt. Bitte jetzt die Zahlung abschliessen.');
      await this.router.navigate(['/checkout', job.id, application.id]);
    } catch (e: any) {
      this.error.set(e?.message || 'Fehler beim Auswählen des Bewerbers.');
    } finally {
      this.selectingApplicationId.set(null);
    }
  }

  statusLabel(status: string): string {
    if (status === 'pending') return 'Offen';
    if (status === 'selected') return 'Ausgewählt';
    if (status === 'rejected') return 'Abgelehnt';
    return status;
  }

  isEmployerFor(job: Job): boolean {
    return job.createdBy === this.authState.user?.uid;
  }

  isEmployeeFor(job: Job): boolean {
    return job.assignedTo === this.authState.user?.uid;
  }

  hasRated(job: Job): boolean {
    if (this.isEmployerFor(job)) return !!job.ratedByEmployer;
    if (this.isEmployeeFor(job)) return !!job.ratedByEmployee;
    return false;
  }

  getReceivedRating(job: Job): { points: number; reason: string } | null {
    if (this.isEmployerFor(job) && job.employeeRating) {
      return { points: job.employeeRating.points, reason: job.employeeRating.reason };
    }
    if (this.isEmployeeFor(job) && job.employerRating) {
      return { points: job.employerRating.points, reason: job.employerRating.reason };
    }
    return null;
  }

  getRatingForm(jobId: string): { points: number; reason: string } {
    return this.ratingForms()[jobId] ?? { points: 5, reason: '' };
  }

  setRatingPoints(jobId: string, points: number): void {
    this.ratingForms.update(forms => ({ ...forms, [jobId]: { ...this.getRatingForm(jobId), points } }));
  }

  setRatingReason(jobId: string, reason: string): void {
    this.ratingForms.update(forms => ({ ...forms, [jobId]: { ...this.getRatingForm(jobId), reason } }));
  }

  async submitRatingForJob(job: Job): Promise<void> {
    const user = this.authState.user;
    if (!user || !job.id) return;

    const role: 'employer' | 'employee' = this.isEmployerFor(job) ? 'employer' : 'employee';
    const toUserId = role === 'employer' ? job.assignedTo : job.createdBy;

    if (!toUserId) {
      this.error.set('Bewertung konnte nicht zugeordnet werden.');
      return;
    }

    const form = this.getRatingForm(job.id);
    this.submittingRatingJobId.set(job.id);
    this.error.set('');

    try {
      await this.jobService.submitRating(job.id, user.uid, toUserId, role, form.points, form.reason);

      const ratedFlag = role === 'employer' ? 'ratedByEmployer' : 'ratedByEmployee';
      const ratingField = role === 'employer' ? 'employerRating' : 'employeeRating';

      this.createdJobs.update(jobs => jobs.map(j =>
        j.id === job.id ? { ...j, [ratedFlag]: true, [ratingField]: { points: form.points, reason: form.reason, fromUserId: user.uid } } : j
      ));
      this.myJobs.update(jobs => jobs.map(j =>
        j.id === job.id ? { ...j, [ratedFlag]: true, [ratingField]: { points: form.points, reason: form.reason, fromUserId: user.uid } } : j
      ));

      this.ratingSuccessJobIds.update(ids => new Set([...ids, job.id!]));
    } catch (e: any) {
      this.error.set(e?.message || 'Fehler beim Speichern der Bewertung.');
    } finally {
      this.submittingRatingJobId.set(null);
    }
  }

  private async loadJobs() {
    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    try {
      await this.authState.waitForAuthInit();

      const user = this.authState.user;

      if (!user) {
        this.myJobs.set([]);
        this.createdJobs.set([]);
        this.error.set('Nicht eingeloggt.');
        return;
      }

      const [myJobs, createdJobs] = await Promise.all([
        this.jobService.getAssignedJobsForUser(user.uid),
        this.jobService.getJobsByCreator(user.uid),
      ]);

      this.myJobs.set(myJobs);
      this.createdJobs.set(createdJobs);
      try {
        await this.loadApplications(createdJobs);
      } catch {
        this.applicationsByJob.set({});
        this.loadingApplicationsByJob.set({});
        this.error.set('Jobs geladen, aber Bewerbungen konnten nicht geladen werden.');
      }
    } catch {
      this.error.set('Fehler beim Laden der Jobs.');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadApplications(createdJobs: Job[]) {
    const jobsWithId = createdJobs.filter((job): job is Job & { id: string } => !!job.id);

    if (jobsWithId.length === 0) {
      this.applicationsByJob.set({});
      this.loadingApplicationsByJob.set({});
      return;
    }

    const loadingMap: Record<string, boolean> = {};
    jobsWithId.forEach((job) => {
      loadingMap[job.id] = true;
    });

    this.loadingApplicationsByJob.set(loadingMap);

    const applicationEntries = await Promise.all(
      jobsWithId.map(async (job) => {
        try {
          const applications = await this.jobService.getApplicationsForJob(job.id);
          return [job.id, applications] as const;
        } catch {
          return [job.id, [] as JobApplication[]] as const;
        }
      })
    );

    const applicationsByJob: Record<string, JobApplication[]> = {};
    applicationEntries.forEach(([jobId, applications]) => {
      applicationsByJob[jobId] = applications;
    });

    this.applicationsByJob.set(applicationsByJob);
    this.loadingApplicationsByJob.set({});

    // Load applicant profiles for avg rating display
    const applicantIds = new Set<string>();
    Object.values(applicationsByJob).forEach(apps => apps.forEach(a => applicantIds.add(a.applicantId)));
    if (applicantIds.size > 0) {
      const profiles = await Promise.all(
        [...applicantIds].map(async id => {
          const p = await this.jobService.getUserPublicProfile(id).catch(() => null);
          return [id, p] as const;
        })
      );
      const profileMap: Record<string, { avgRating?: number; ratingCount?: number }> = {};
      profiles.forEach(([id, p]) => {
        if (p) profileMap[id] = { avgRating: p.avgRating, ratingCount: p.ratingCount };
      });
      this.applicantProfiles.set(profileMap);
    }
  }

  getApplicantRating(applicantId: string): { avgRating?: number; ratingCount?: number } | null {
    return this.applicantProfiles()[applicantId] ?? null;
  }

  getApplicantAvatarUrl(application: JobApplication): string {
    return (application.applicantProfileImageUrl || '').trim();
  }

  getApplicantInitials(application: JobApplication): string {
    const source = (application.applicantName || '').trim();
    if (!source) {
      return '?';
    }

    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0].slice(0, 1).toUpperCase();
    }

    return (parts[0].slice(0, 1) + parts[1].slice(0, 1)).toUpperCase();
  }
}
