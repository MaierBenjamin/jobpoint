
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';

interface TeamMember {
  name: string;
  initials: string;
  role: string;
  description: string;
}

@Component({
  selector: 'app-ueber-uns',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ueber-uns.html',
  styleUrls: ['./ueber-uns.css']
})
export class UeberUns {
  teamMembers: TeamMember[] = [
    {
      name: 'Michael Hurschler',
      initials: 'MH',
      role: '',
      description: ''
    },
    {
      name: 'Ärber Idrizaj',
      initials: 'ÄI',
      role: '',
      description: ''
    },
    {
      name: 'Benjamin Maier',
      initials: 'BM',
      role: '',
      description: ''
    },
    {
      name: 'Hussein Hammade',
      initials: 'HH',
      role: '',
      description: ''
    },

  ];

  stats = {
    jobs: 50,
    users: 100,
    satisfaction: 100
  };
}

