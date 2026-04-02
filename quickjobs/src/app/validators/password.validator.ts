import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export function isValidPassword(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') {
    return false;
  }

  // Mindestens 6 Zeichen
  if (value.length < 6) {
    return false;
  }

  // Mindestens 1 Grossbuchstabe
  if (!/[A-Z]/.test(value)) {
    return false;
  }

  // Mindestens 1 Kleinbuchstabe
  if (!/[a-z]/.test(value)) {
    return false;
  }

  // Mindestens 1 Zahl
  if (!/\d/.test(value)) {
    return false;
  }

  return true;
}

export function passwordValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '');

    if (!value.trim()) {
      return null; // Lassen wir required Validator das handhaben
    }

    return isValidPassword(value)
      ? null
      : { invalidPassword: true };
  };
}