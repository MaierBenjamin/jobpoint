import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { JobService, Job } from '../../../services/job.service';

@Component({
  selector: 'app-job-detail',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.css',
})
export class JobDetail implements OnInit {
  job: Job | null = null;
  loading = true;
  error = '';

  private route = inject(ActivatedRoute);
  private jobService = inject(JobService);

  constructor() {
    this.loadJob();
  }

  async ngOnInit() {
    this.loadJob();
  }

  private async loadJob() {
    this.loading = true;
    try {
      const id = this.route.snapshot.paramMap.get('id');
      if (id) {
        this.job = await this.jobService.getJobById(id);
      }
      if (!this.job) this.error = 'Job nicht gefunden.';
    } catch (e) {
      this.error = 'Fehler beim Laden des Jobs.';
    } finally {
      this.loading = false;
    }
  }
}
