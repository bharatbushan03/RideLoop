/** Normalize user input to E.164-ish format for Supabase phone OTP. */
export function normalizePhoneInput(input: string, defaultCountryCode = '+1'): string {
  const trimmed = input.trim();
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 0) {
    return '';
  }

  const code = defaultCountryCode.startsWith('+') ? defaultCountryCode : `+${defaultCountryCode}`;
  return `${code}${digits}`;
}

export function isValidPhone(input: string): boolean {
  const normalized = normalizePhoneInput(input);
  return /^\+\d{10,15}$/.test(normalized);
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}
