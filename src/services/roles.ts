import type { User } from 'firebase/auth';

/**
 * Primary Manager/Admin Google Account email.
 * Can be changed later when switching to another manager account (update firestore.rules too).
 */
export const MANAGER_EMAIL = 'midommb4@gmail.com';

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isManagerUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return normalizeEmail(user.email) === normalizeEmail(MANAGER_EMAIL);
}
