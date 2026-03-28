import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, Inject, PLATFORM_ID, AfterViewInit, OnDestroy } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { AuthStateService } from '../../../auth-state.service';

type JobCard = {
  title: string;
  img: string;
  category: string;
  time: string;
  location: string;
  price: string;
  badge: string;
};

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
})
export class HomeComponent implements AfterViewInit, OnDestroy {
  auth = new AuthStateService();

  introReady = false;
  private introTimerId: number | null = null;
  private readonly isBrowser: boolean;

  constructor(
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
    this.introReady = !this.isBrowser;
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) {
      return;
    }

    this.introTimerId = window.setTimeout(() => {
      this.introReady = true;
    }, 50);
  }

  ngOnDestroy(): void {
    if (this.introTimerId !== null) {
      window.clearTimeout(this.introTimerId);
    }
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

  cards: JobCard[] = [
    {
      title: 'Haushaltshilfe gesucht',
      img: '/img/haushaltshilfe.jpg',
      category: 'Haushalt',
      time: 'Heute · flexibel',
      location: '2,1 km entfernt',
      price: '20–28.- CHF / Std.',
      badge: 'Beliebt',
    },
    {
      title: 'Gartenarbeit am Wochenende',
      img: '/img/garden.jpg',
      category: 'Garten',
      time: 'Sa–So',
      location: '4,3 km entfernt',
      price: 'ab 60.- CHF / Tag',
      badge: 'Saisonal',
    },
    {
      title: 'Hilfe beim Umzug',
      img: '/img/move.jpg',
      category: 'Umzug',
      time: 'Morgen',
      location: '3,4 km entfernt',
      price: '18–25.- CHF / Std.',
      badge: 'Dringend',
    },
    {
      title: 'Hundesitting gesucht',
      img: '/img/dog.jpg',
      category: 'Tierbetreuung',
      time: 'Heute oder morgen',
      location: '1,7 km entfernt',
      price: '15–22.- CHF / Std.',
      badge: 'Neu',
    },
  ];

  private centerIndex = 1;

  prev(): void {
    this.centerIndex = (this.centerIndex - 1 + this.cards.length) % this.cards.length;
  }

  next(): void {
    this.centerIndex = (this.centerIndex + 1) % this.cards.length;
  }

  get visible(): JobCard[] {
    if (this.cards.length <= 3) return this.cards;

    const leftIndex = (this.centerIndex - 1 + this.cards.length) % this.cards.length;
    const rightIndex = (this.centerIndex + 1) % this.cards.length;

    return [
      this.cards[leftIndex],
      this.cards[this.centerIndex],
      this.cards[rightIndex],
    ];
  }
}