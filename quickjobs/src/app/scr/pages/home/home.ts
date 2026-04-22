import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, NgZone, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { AuthStateService } from '../../../auth-state.service';
import { Job, JobService } from '../../../services/job.service';
import { ThemeService } from '../../../theme.service';

type PopularJobCard = {
  id: string;
  title: string;
  category: string;
  time: string;
  location: string;
  price: string;
  badge: string;
  applicationCount: number;
  isUrgent: boolean;
  isNew: boolean;
};

type PopularFilter = 'Alle' | 'Dringend' | 'Neu' | 'Haushalt' | 'Garten' | 'Umzug' | 'Tierbetreuung' | 'Schulisch' | 'Nachhilfe';

const NEW_JOB_MAX_AGE_HOURS = 24;


@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
})
export class HomeComponent implements OnInit {
  auth = inject(AuthStateService);
  private jobService = inject(JobService);
  private themeService = inject(ThemeService);
  private zone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);
  readonly isDarkMode = this.themeService.isDarkMode;

  cards: PopularJobCard[] = [];
  loadingPopularJobs = true;
  activeFilter: PopularFilter = 'Alle';
  readonly filters: PopularFilter[] = ['Alle', 'Dringend', 'Neu', 'Haushalt', 'Garten', 'Umzug', 'Tierbetreuung', 'Schulisch', 'Nachhilfe'];
  private centerIndex = 1;

  constructor(
    private router: Router,
  ) {}

  async ngOnInit(): Promise<void> {
    void this.loadPopularJobsWithRetry();
    await this.auth.waitForAuthInit();
  }

  goLogin(): void {
    this.router.navigate(['/login']);
  }

  goJobs(): void {
    this.router.navigate(['/jobs']);
  }

  goJobsCreate(): void {
    this.router.navigate(['/jobs/create']);
  }

  openJobDetail(jobId: string): void {
    this.router.navigate(['/jobs', jobId]);
  }

  setDarkMode(enabled: boolean): void {
    this.themeService.setDarkMode(enabled);
  }

  prev(): void {
    const listLength = this.filteredCards.length;
    if (listLength <= 1) {
      return;
    }

    this.centerIndex = (this.centerIndex - 1 + listLength) % listLength;
  }

  next(): void {
    const listLength = this.filteredCards.length;
    if (listLength <= 1) {
      return;
    }

    this.centerIndex = (this.centerIndex + 1) % listLength;
  }

  setFilter(filter: PopularFilter): void {
    this.activeFilter = filter;
    this.centerIndex = Math.min(1, Math.max(0, this.filteredCards.length - 1));
  }

  get filteredCards(): PopularJobCard[] {
    if (this.activeFilter === 'Alle') {
      return this.cards;
    }

    if (this.activeFilter === 'Dringend') {
      return this.cards.filter((card) => card.isUrgent);
    }

    if (this.activeFilter === 'Neu') {
      return this.cards.filter((card) => card.isNew);
    }

    return this.cards.filter((card) => this.normalizeCategory(card.category) === this.activeFilter);
  }

  get visible(): PopularJobCard[] {
    const list = this.filteredCards;
    if (list.length <= 3) {
      return list;
    }

    const leftIndex = (this.centerIndex - 1 + list.length) % list.length;
    const rightIndex = (this.centerIndex + 1) % list.length;

    return [
      list[leftIndex],
      list[this.centerIndex],
      list[rightIndex],
    ];
  }

  getDisplayPrice(budget: number | null | undefined): number {
    return (budget || 0) - 5;
  }

  private async loadPopularJobsWithRetry(): Promise<void> {
    this.updateViewState(() => {
      this.loadingPopularJobs = true;
    });

    const maxAttempts = 6;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const success = await this.loadPopularJobs();
      if (success) {
        return;
      }

      if (attempt < maxAttempts) {
        await this.delay(450 * attempt);
      }
    }

    this.updateViewState(() => {
      this.loadingPopularJobs = false;
    });
  }

  private async loadPopularJobs(): Promise<boolean> {
    this.updateViewState(() => {
      this.loadingPopularJobs = true;
    });

    try {
      const jobs = await this.jobService.getAllJobs();
      const jobsWithId = jobs.filter(
        (job): job is Job & { id: string } => !!job.id && job.status !== 'completed'
      );

      const jobsWithApplicationCount = await Promise.all(
        jobsWithId.map(async (job) => {
          try {
            const applications = await this.jobService.getApplicationsForJob(job.id);
            return { job, applicationCount: applications.length };
          } catch {
            return { job, applicationCount: 0 };
          }
        })
      );

      jobsWithApplicationCount.sort((a, b) => {
        if (b.applicationCount !== a.applicationCount) {
          return b.applicationCount - a.applicationCount;
        }

        return this.getCreatedAtMs(b.job) - this.getCreatedAtMs(a.job);
      });

      const nextCards = jobsWithApplicationCount.map(({ job, applicationCount }) => {
        const createdAtMs = this.getCreatedAtMs(job);
        const isNew = this.isRecent(createdAtMs, NEW_JOB_MAX_AGE_HOURS);
        const isUrgent = !!job.isUrgent;

        return {
          id: job.id,
          title: job.title,
          category: job.category,
          time: `Erstellt: ${this.getCreatedAtLabel(job)}`,
          location: job.location || 'Ort nicht angegeben',
          price: `${this.getDisplayPrice(job.budget).toLocaleString('de-CH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} CHF`,
          badge: this.getBadge(applicationCount, isUrgent, isNew),
          applicationCount,
          isUrgent,
          isNew,
        };
      });

      this.updateViewState(() => {
        this.cards = nextCards;

        if (this.cards.length > 0) {
          this.centerIndex = Math.min(1, this.cards.length - 1);
        }

        this.loadingPopularJobs = false;
      });
      return true;
    } catch {
      this.updateViewState(() => {
        this.cards = [];
      });
      return false;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private updateViewState(update: () => void): void {
    this.zone.run(() => {
      update();
      this.cdr.detectChanges();
    });
  }

  private getBadge(applicationCount: number, isUrgent: boolean, isNew: boolean): string {
    if (isUrgent) return 'Dringend';
    if (isNew) return 'Neu';
    if (applicationCount >= 6) return 'Beliebt';
    if (applicationCount >= 1) return 'Aktiv';
    return 'Offen';
  }

  private isRecent(createdAtMs: number, maxAgeHours: number): boolean {
    if (!createdAtMs) {
      return false;
    }

    const ageMs = Date.now() - createdAtMs;
    return ageMs <= maxAgeHours * 60 * 60 * 1000;
  }

  private normalizeCategory(category: string): PopularFilter {
    const key = (category || '').trim().toLowerCase();

    if (key.includes('haushalt')) return 'Haushalt';
    if (key.includes('garten')) return 'Garten';
    if (key.includes('umzug')) return 'Umzug';
    if (key.includes('tier') || key.includes('hund')) return 'Tierbetreuung';
    if (key.includes('schul')) return 'Schulisch';
    if (key.includes('nachhilfe')) return 'Nachhilfe';

    return 'Alle';
  }

  private getCreatedAtMs(job: Job): number {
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

  private getCreatedAtLabel(job: Job): string {
    const ms = this.getCreatedAtMs(job);
    if (!ms) {
      return 'Datum unbekannt';
    }

    return new Date(ms).toLocaleDateString('de-CH');
  }
}