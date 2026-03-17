import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { AuthStateService } from '../../../auth-state.service';

type JobCard = {
  title: string;
  img: string;
};

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
})
export class HomeComponent {

  auth = new AuthStateService();
  constructor(private router: Router) {}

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
    { title: 'Haushalt', img: '/img/haushaltshilfe.jpg' },
    { title: 'Garten', img: '/img/garden.jpg' },
    { title: 'Umzug', img: '/img/move.jpg' },
    { title: 'Hund', img: '/img/dog.jpg' },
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