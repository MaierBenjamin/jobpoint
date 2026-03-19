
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
  jobs = signal<Job[]>([]);
  loading = signal(true);
  error = signal('');
  total = computed(() => this.jobs().reduce((sum, job) => sum + (job.budget || 0), 0));

  private jobService = inject(JobService);
  private authState = inject(AuthStateService);

  async ngOnInit() {
    this.loading.set(true);
    try {
      const user = this.authState.user;
      if (!user) {
        this.jobs.set([]);
        this.error.set('Nicht eingeloggt.');
        return;
      }
      const jobsCollection = await this.jobService.getAllJobs();
      const myJobs = jobsCollection.filter(j => j.status === 'assigned' && j.createdBy === user.uid);
      this.jobs.set(myJobs);
    } catch (e: any) {
      this.error.set('Fehler beim Laden der Jobs.');
    } finally {
      this.loading.set(false);
    }
  }
}
