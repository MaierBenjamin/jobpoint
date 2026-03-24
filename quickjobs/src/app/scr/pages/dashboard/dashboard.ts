
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { JobService, Job } from '../../../services/job.service';
import { AuthStateService } from '../../../auth-state.service';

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
  loading = signal(true);
  deletingJobId = signal<string | null>(null);
  error = signal('');
  assignedCreatedJobs = computed(() => this.createdJobs().filter(job => job.status === 'assigned'));
  total = computed(() => this.myJobs().reduce((sum, job) => sum + (job.budget || 0), 0));

  private jobService = inject(JobService);
  private authState = inject(AuthStateService);

  async ngOnInit() {
    await this.loadJobs();
  }

  async deleteJob(job: Job) {
    const user = this.authState.user;

    if (!user || !job.id || job.createdBy !== user.uid) {
      this.error.set('Dieser Job kann nicht geloescht werden.');
      return;
    }

    const shouldDelete = typeof window === 'undefined'
      ? true
      : window.confirm(`Job \"${job.title}\" wirklich loeschen?`);

    if (!shouldDelete) {
      return;
    }

    this.deletingJobId.set(job.id);
    this.error.set('');

    try {
      await this.jobService.deleteJob(job.id);
      this.createdJobs.update((jobs) => jobs.filter((currentJob) => currentJob.id !== job.id));
      this.myJobs.update((jobs) => jobs.filter((currentJob) => currentJob.id !== job.id));
    } catch {
      this.error.set('Fehler beim Löschen des Jobs.');
    } finally {
      this.deletingJobId.set(null);
    }
  }

  private async loadJobs() {
    this.loading.set(true);
    this.error.set('');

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
        this.jobService.getActiveJobsForUser(user.uid),
        this.jobService.getJobsByCreator(user.uid),
      ]);

      this.myJobs.set(myJobs);
      this.createdJobs.set(createdJobs);
    } catch {
      this.error.set('Fehler beim Laden der Jobs.');
    } finally {
      this.loading.set(false);
    }
  }
}
