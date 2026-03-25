import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, hasFirebaseConfig, getFirebaseApp } from '../../../firebase';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './register.html',
  styleUrls: ['./register.css'],
})
export class RegisterComponent {

  loading = false;
  error = '';
  ok = '';

  form;

  constructor(private fb: FormBuilder, private router: Router) {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, Validators.minLength(8)]],
      age: [null as number | null, [Validators.required, Validators.min(13), Validators.max(120)]],
      isCompany: [false],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

async register() {
  this.error = '';
  this.ok = '';

  if (!hasFirebaseConfig()) {
    this.error = 'Firebase ist noch nicht konfiguriert';
    return;
  }

  if (this.form.invalid) {
    this.form.markAllAsTouched();
    return;
  }

  this.loading = true;

  try {
    const { email, password, firstName, lastName, phone, age, isCompany } =
      this.form.getRawValue();

    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    console.log('FIREBASE PROJECT (runtime):', getFirebaseApp().options.projectId);
    console.log('REGISTER: creating auth user...');

    const cred = await createUserWithEmailAndPassword(auth, email as string, password as string);

    console.log('REGISTER: auth ok uid=', cred.user.uid);
    console.log('REGISTER: writing firestore user doc...');

    await setDoc(doc(db, 'users', cred.user.uid), {
      firstName,
      lastName,
      email,
      phone,
      age,
      isCompany,
      isAdmin: false,
      createdAt: serverTimestamp(),
    });

    console.log('REGISTER: firestore write ok');

    this.ok = 'Registrierung erfolgreich';
    this.router.navigate(['/']);
  } catch (e: any) {
    console.log('REGISTER ERROR FULL:', e);
    console.log('CODE:', e?.code);
    console.log('MESSAGE:', e?.message);
    this.error = `${e?.code ?? ''} ${e?.message ?? 'Registrierung fehlgeschlagen'}`.trim();
  } finally {
    this.loading = false;
  }
}
}