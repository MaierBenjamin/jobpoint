import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { JobService, Job } from '../../../services/job.service';
import { FormsModule } from '@angular/forms';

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

  categories = [
    'Alle',
    'Haushalt',
    'Garten',
    'Umzug',
    'Hund',
    'Nachhilfe',
    'IT',
    'Handwerk',
    'Sonstiges',
  ];

  private router = inject(Router);
  private route = inject(ActivatedRoute);

  ngOnInit() {
    this.jobs = this.route.snapshot.data['jobs'];
    this.filter();
    this.loading = false;
  }

  filter() {
    if (
      (this.filterCategory === 'Alle' || !this.filterCategory) &&
      !this.filterLocation &&
      !this.filterBudget
    ) {
      this.filteredJobs = [...this.jobs];
      return;
    }

    this.filteredJobs = this.jobs.filter(job => {
      const cat =
        this.filterCategory && this.filterCategory !== 'Alle'
          ? job.category === this.filterCategory
          : true;

      const loc = this.filterLocation
        ? job.location?.toLowerCase().includes(this.filterLocation.toLowerCase())
        : true;

      const bud = this.filterBudget
        ? Number(job.budget) <= Number(this.filterBudget)
        : true;

      return cat && loc && bud;
    });
  }

  clearFilter() {
    this.filterCategory = 'Alle';
    this.filterLocation = '';
    this.filterBudget = '';
    this.filter();
  }

  openDetail(job: Job) {
    if (job.id) {
      this.router.navigate(['/jobs', job.id]);
    }
  }
}