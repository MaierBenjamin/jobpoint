
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { JobService, Job, JobApplication } from '../../../services/job.service';
import { AuthStateService } from '../../../auth-state.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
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
  selectingApplicationId = signal<string | null>(null);
  error = signal('');
  success = signal('');
  assignedCreatedJobs = computed(() => this.createdJobs().filter(job => job.status === 'assigned'));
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

    const shouldDelete = typeof window === 'undefined'
      ? true
      : window.confirm(`Job \"${job.title}\" wirklich löschen?`);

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

    if (job.status === 'assigned') {
      return applications.filter((application) => application.status === 'selected');
    }

    return applications;
  }

  canShowApplicationContact(job: Job, application: JobApplication): boolean {
    return job.paymentStatus === 'confirmed' && application.status === 'selected';
  }

  canShowSelectedContact(job: Job): boolean {
    return job.paymentStatus === 'confirmed';
  }

  paymentStatusLabel(job: Job): string {
    if (job.paymentStatus === 'confirmed') {
      return 'bezahlt / bestaetigt';
    }

    if (job.paymentStatus === 'pending') {
      return 'pending / wartet auf Bestaetigung';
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

    if (job.status === 'assigned') {
      this.error.set('Dieser Job wurde bereits vergeben.');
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

      this.applicationsByJob.update((all) => {
        const currentApplications = all[job.id!] ?? [];
        const nextApplications: JobApplication[] = currentApplications.map((currentApplication) => {
          const nextStatus: JobApplication['status'] =
            currentApplication.id === application.id ? 'selected' : 'rejected';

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

      this.success.set('Bewerber wurde ausgewaehlt. Bitte jetzt die Zahlung abschliessen.');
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
  }
}
