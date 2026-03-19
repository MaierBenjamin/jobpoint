
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, HostListener, Inject, OnInit, PLATFORM_ID } from '@angular/core';

interface TeamMember {
  name: string;
  role: string;
  image: string;
  description: string;
}

interface Review {
  name: string;
  initials: string;
  date: string;
  text: string;
}

@Component({
  selector: 'app-ueber-uns',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ueber-uns.html',
  styleUrls: ['./ueber-uns.css']
})
export class UeberUns implements OnInit {
  constructor(@Inject(PLATFORM_ID) private platformId: object) {}

  teamMembers: TeamMember[] = [
    {
      name: 'Hussein Hammade',
      role: 'Webdesigner und Unternehmer',
      image: '/img/chef.jpeg',
      description: 'Hussein verbindet kreatives Webdesign mit unternehmerischem Denken.'
    },
    {
      name: 'Ärber Idrizaj',
      role: 'Webdesignerin',
      image: '/img/arber.jpeg',
      description: 'Ärber entwickelt moderne und benutzerfreundliche Designs.'
    },
    {
      name: 'Benjamin Maier',
      role: 'Content & Kommunikation',
      image: '/img/benjamin.jpeg',
      description: 'Benjamin sorgt für klare Inhalte und eine starke Kommunikation.'
    },
    {
      name: 'Michael Hurschler',
      role: 'Entwicklung & Technik',
      image: '/img/michi.jpeg',
      description: 'Michael kümmert sich um Technik, Performance und saubere Umsetzung.'
    }
  ];

  reviews: Review[] = [
    {
      name: 'Astrid Lautenbacher',
      initials: 'A',
      date: '02/06/2020',
      text: 'Die Zusammenarbeit war professionell, unkompliziert und schnell.'
    },
    {
      name: 'Christine Kiunke',
      initials: 'C',
      date: '09/10/2019',
      text: 'Kreativ und technisch stark zugleich. Ich habe mich bestens aufgehoben gefühlt.'
    },
    {
      name: 'Daniela Landgraf',
      initials: 'D',
      date: '23/06/2019',
      text: 'Kompetent, zuverlässig und sehr engagiert. Klare Empfehlung.'
    },
    {
      name: 'Martin Keller',
      initials: 'M',
      date: '15/03/2021',
      text: 'Von der ersten Idee bis zur finalen Umsetzung lief alles sauber und transparent.'
    },
    {
      name: 'Sabine Huber',
      initials: 'S',
      date: '11/08/2022',
      text: 'Sehr persönliche Betreuung und ein Ergebnis, das überzeugt hat.'
    }
  ];

  visibleReviews: Review[] = [];
  currentIndex = 0;

  overallRating = '5 von 5';
  totalReviews = 16;

  stats = {
    years: 8,
    projects: 120,
    satisfaction: 100
  };

  ngOnInit(): void {
    this.updateVisibleReviews();
  }

  @HostListener('window:resize')
  onResize(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.updateVisibleReviews();
    }
  }

  prevReview(): void {
    this.currentIndex =
      (this.currentIndex - 1 + this.reviews.length) % this.reviews.length;
    this.updateVisibleReviews();
  }

  nextReview(): void {
    this.currentIndex = (this.currentIndex + 1) % this.reviews.length;
    this.updateVisibleReviews();
  }

  private updateVisibleReviews(): void {
    this.visibleReviews = [];

    const numberOfCards =
      isPlatformBrowser(this.platformId) && window.innerWidth > 1100 ? 3 : 1;

    for (let i = 0; i < numberOfCards; i++) {
      const index = (this.currentIndex + i) % this.reviews.length;
      this.visibleReviews.push(this.reviews[index]);
    }
  }
}

