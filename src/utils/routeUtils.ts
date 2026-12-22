export type AppRoute = 'journey' | 'admin';
export type JourneyTab = 'overview' | 'donate' | 'leaderboard' | 'story';

export const JOURNEY_TABS: readonly JourneyTab[] = [
  'overview',
  'donate',
  'leaderboard',
  'story',
] as const;

/**
 * Resolves the current browser pathname into either the public journey view
 * or the hidden /admin console.
 */
export function resolveAppRoute(pathname: string): AppRoute {
  const normalized = (pathname || '/').replace(/\/+$/, '') || '/';
  return normalized === '/admin' ? 'admin' : 'journey';
}

/**
 * Parses a URL hash (e.g. "#leaderboard", "#kahani", "#donate") into a valid JourneyTab.
 */
export function resolveJourneyTabFromHash(hash: string): JourneyTab {
  const clean = (hash || '').replace(/^#/, '').trim().toLowerCase();
  if (clean === 'donate' || clean === 'support') return 'donate';
  if (clean === 'leaderboard' || clean === 'supporters') return 'leaderboard';
  if (clean === 'story' || clean === 'kahani') return 'story';
  return 'overview';
}

/**
 * Validates a new admin passcode / password input before sending to the server.
 */
export function validateNewAdminPassword(
  nextPassword: string,
  confirmPassword: string
): { valid: boolean; error?: string } {
  const trimmed = nextPassword.trim();
  if (trimmed.length < 4) {
    return { valid: false, error: 'Password kam se kam 4 characters ya digits ka hona chahiye.' };
  }
  if (trimmed.length > 64) {
    return { valid: false, error: 'Password 64 characters se chhota rakho.' };
  }
  if (trimmed !== confirmPassword.trim()) {
    return { valid: false, error: 'Dono password match nahi kar rahe hain.' };
  }
  return { valid: true };
}
