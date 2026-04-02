import { Injectable } from '@angular/core';
import { Resolve } from '@angular/router';
import { Observable, of } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ChatResolver implements Resolve<any> {
  resolve(): Observable<any> {
    // Einfacher Resolver - könnte später erweitert werden
    // z.B. um Chat-Verlauf zu laden oder Initialisierung zu machen
    return of({ initialized: true });
  }
}