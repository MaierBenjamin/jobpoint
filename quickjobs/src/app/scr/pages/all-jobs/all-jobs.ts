import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { JobService, Job } from '../../../services/job.service';
import { FormsModule } from '@angular/forms';

const NEW_JOB_MAX_AGE_HOURS = 24;

@Component({
  selector: 'app-all-jobs',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './all-jobs.html',
  styleUrl: './all-jobs.css',
})
export class AllJobs implements OnInit {
  jobs: Job[] = [];
  filteredJobs: Job[] = [];
  error = '';
  loading = true;

  filterCategory = 'Alle';
  filterLocation = '';
  filterBudget = '';
  filterTitle = '';
  sortOption = 'newest';

  categories = [
    'Alle',
    'Haushalt',
    'Garten',
    'Umzug',
    'Hund',
    'Schulisch',
    'Nachhilfe',
    'IT',
    'Handwerk',
    'Sonstiges',
  ];

  private router = inject(Router);
  private route = inject(ActivatedRoute);

  ngOnInit() {
    const jobsFromResolver = (this.route.snapshot.data['jobs'] || []) as Job[];
    this.jobs = jobsFromResolver.filter((job) => job.status !== 'completed');
    this.filter();
    this.loading = false;
  }

  private createdAtMs(job: Job): number {
    const value: any = job.createdAt;
    if (!value) {
      return 0;
    }
    if (typeof value?.toMillis === 'function') {
      return value.toMillis();
    }
    if (typeof value?.seconds === 'number') {
      return value.seconds * 1000;
    }
    if (value instanceof Date) {
      return value.getTime();
    }
    return 0;
  }

  private sortUrgentFirst(list: Job[]): Job[] {
    return [...list].sort((a, b) => {
      const urgentDiff = Number(!!b.isUrgent) - Number(!!a.isUrgent);
      if (urgentDiff !== 0) {
        return urgentDiff;
      }
      return this.createdAtMs(b) - this.createdAtMs(a);
    });
  }

  isNewJob(job: Job): boolean {
    const createdAtMs = this.createdAtMs(job);
    if (!createdAtMs) {
      return false;
    }

    return Date.now() - createdAtMs <= NEW_JOB_MAX_AGE_HOURS * 60 * 60 * 1000;
  }

  filter() {
  let result = [...this.jobs];

  if (this.filterTitle) {
    result = result.filter(job =>
      job.title?.toLowerCase().includes(this.filterTitle.toLowerCase())
    );
  }

  if (this.filterCategory && this.filterCategory !== 'Alle') {
    result = result.filter(job => job.category === this.filterCategory);
  }

  if (this.filterLocation) {
    result = result.filter(job =>
      job.location?.toLowerCase().includes(this.filterLocation.toLowerCase())
    );
  }

  if (this.filterBudget) {
    result = result.filter(job => Number(job.budget) <= Number(this.filterBudget));
  }

  if (this.sortOption === 'budgetAsc') {
    result = [...result].sort((a, b) => Number(a.budget) - Number(b.budget));
  } else if (this.sortOption === 'budgetDesc') {
    result = [...result].sort((a, b) => Number(b.budget) - Number(a.budget));
  } else {
    result = this.sortUrgentFirst(result);
  }

  this.filteredJobs = result;
}

  clearFilter() {
  this.filterCategory = 'Alle';
  this.filterLocation = '';
  this.filterBudget = '';
  this.filterTitle = '';
  this.sortOption = 'newest';
  this.filter();
}

getDisplayPrice(budget: number | undefined): number {
  return (budget || 0) - 5;
}

  openDetail(job: Job) {
    if (job.id) {
      this.router.navigate(['/jobs', job.id]);
    }
  }
}