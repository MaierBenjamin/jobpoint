import { Component } from '@angular/core';
import { NavbarComponent } from '../../components/navbar/navbar'; // ggf. Pfad anpassen

@Component({
  selector: 'app-test',
  standalone: true,
  imports: [NavbarComponent],
  templateUrl: './test.html',
  styleUrl: './test.css',
})
export class Test {

  
}