import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const PHONE_ALLOWED_CHARACTERS = /^[+\d\s()./-]+$/;

export function normalizePhoneNumber(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function isValidPhoneNumber(value: string | null | undefined): boolean {
  const normalizedValue = normalizePhoneNumber(value);

  if (!normalizedValue || !PHONE_ALLOWED_CHARACTERS.test(normalizedValue)) {
    return false;
  }

  const digitsOnly = normalizedValue.replace(/\D/g, '');

  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    return false;
  }

  if (/^(\d)\1+$/.test(digitsOnly)) {
    return false;
  }

  return true;
}

export function phoneNumberValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '');

    if (!value.trim()) {
      return null;
    }

    return isValidPhoneNumber(value)
      ? null
      : { invalidPhoneNumber: true };
  };
}