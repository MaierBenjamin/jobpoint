import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { JobService, Job } from '../../../services/job.service';
import { AuthStateService } from '../../../auth-state.service';
import { collection, setDoc, doc, updateDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../../../firebase';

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
  applied = false;

  private route = inject(ActivatedRoute);
  private jobService = inject(JobService);
  private authState = inject(AuthStateService);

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

  async applyForJob() {
    if (!this.job || !this.job.id) return;
    const user = this.authState.user;
    if (!user) {
      this.error = 'Du musst eingeloggt sein, um dich zu bewerben.';
      return;
    }
    try {
      const db = getFirebaseDb();
      await setDoc(doc(collection(db, 'users', user.uid, 'activeJobs'), this.job.id), {
        ...this.job,
        assignedAt: new Date(),
        status: 'active',
      });
      await updateDoc(doc(db, 'jobs', this.job.id), { status: 'assigned' });
      this.applied = true;
    } catch (e: any) {
      this.error = 'Fehler beim Bewerben: ' + (e?.message || e?.toString() || e);
      console.error('Fehler beim Bewerben:', e);
    }
  }
}
