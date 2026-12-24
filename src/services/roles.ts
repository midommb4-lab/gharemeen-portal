import type { User } from 'firebase/auth';

/**
 * Primary Admin + Researcher Google Account email.
 * Holds both Admin (Manager) and Researcher permissions simultaneously.
 */
export const MANAGER_EMAIL = 'midommb4@gmail.com';
export const ADMIN_RESEARCHER_EMAIL = MANAGER_EMAIL;

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isManagerUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return normalizeEmail(user.email) === normalizeEmail(MANAGER_EMAIL);
}

export function isDualAdminResearcher(user: User | null): boolean {
  return isManagerUser(user);
}

export function getUserRoleLabel(user: User | null): string {
  if (!user) return '';
  if (isDualAdminResearcher(user)) return 'أدمن + باحث';
  return 'باحث / متطوع';
}
