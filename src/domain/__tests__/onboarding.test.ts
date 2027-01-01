import { describe, expect, it } from 'vitest';
import {
  formatInvitationLink,
  formatInvitationQrUrl,
  parseInvitationInput,
  validateStep1Password,
  validateStep1Profile,
} from '../onboarding';

describe('onboarding domain rules', () => {
  it('validates required full name and age range on Step 1', () => {
    expect(
      validateStep1Profile({
        fullName: '   ',
        ageRange: '21–24',
        residenceCountry: '',
        preferredLanguage: 'English',
      }),
    ).toBe('Please enter your full name.');

    expect(
      validateStep1Profile({
        fullName: 'Minh Nguyen',
        ageRange: '',
        residenceCountry: 'Japan',
        preferredLanguage: 'Vietnamese',
      }),
    ).toBe('Please select your age range.');

    expect(
      validateStep1Profile({
        fullName: 'Minh Nguyen',
        ageRange: '21–24',
        residenceCountry: 'Japan',
        preferredLanguage: 'English',
      }),
    ).toBeNull();
  });

  it('normalizes raw invitation codes and full invitation URLs', () => {
    expect(parseInvitationInput('  ab12cd  ')).toBe('AB12CD');
    expect(parseInvitationInput('roommatehub.app/join/ab12cd')).toBe('AB12CD');
    expect(parseInvitationInput('https://roommatehub.app/join/INTL4B27/')).toBe('INTL4B27');
    expect(parseInvitationInput('roommatehub://join/xyz789')).toBe('XYZ789');
  });

  it('rejects malformed invitation links and codes', () => {
    expect(() => parseInvitationInput('   ')).toThrow('Enter an invitation link or code.');
    expect(() => parseInvitationInput('https://evil.example/join/AB12CD')).toThrow(
      'Invalid invitation link',
    );
    expect(() => parseInvitationInput('AB1')).toThrow('6–16 letters or numbers');
  });

  it('formats invitation display link and QR URL cleanly', () => {
    expect(formatInvitationLink('ab12cd')).toBe('roommatehub.app/join/AB12CD');
    expect(formatInvitationQrUrl('ab12cd')).toBe('https://roommatehub.app/join/AB12CD');
  });

  it('validates password length and confirmation match on Step 1', () => {
    expect(validateStep1Password('', '')).toEqual({
      passwordError: 'Please enter a password.',
      confirmPasswordError: 'Please re-enter your password.',
    });
    expect(validateStep1Password('123', '123')).toEqual({
      passwordError: 'Password must be at least 6 characters.',
      confirmPasswordError: null,
    });
    expect(validateStep1Password('secret12', 'secret99')).toEqual({
      passwordError: null,
      confirmPasswordError: 'Passwords do not match.',
    });
    expect(validateStep1Password('secret12', 'secret12')).toEqual({
      passwordError: null,
      confirmPasswordError: null,
    });
  });
});
