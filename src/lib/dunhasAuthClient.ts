export const DUNHAS_HUB_ORIGIN = 'https://auth.dunhas.com';
export const DUNHAS_APP_ID = 'splits';
const TOKEN_STORAGE_KEY = 'dunhas_auth_token';

export function captureAuthTokenFromHash(): string | null {
  if (typeof window === 'undefined' || !window.location.hash) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('auth_token');
  if (!token) return null;

  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }

  params.delete('auth_token');
  const remaining = params.toString();
  const cleanUrl =
    window.location.pathname + window.location.search + (remaining ? `#${remaining}` : '');
  window.history.replaceState({}, document.title, cleanUrl);
  return token;
}

export function getFallbackBearerToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearFallbackBearerToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getFallbackBearerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function loginWithDunhasGoogle(inviteCode?: string): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.hash = '';
  const cleanInvite = inviteCode?.trim();
  if (cleanInvite) {
    url.searchParams.set('invite', cleanInvite);
  }
  const redirectUri = url.toString();
  const loginUrl = `${DUNHAS_HUB_ORIGIN}/api/auth/google/login?app_id=${encodeURIComponent(
    DUNHAS_APP_ID
  )}&redirect_uri=${encodeURIComponent(redirectUri)}`;
  window.location.href = loginUrl;
}

export async function logoutFromDunhasHub(): Promise<void> {
  const headers = getAuthHeaders();
  clearFallbackBearerToken();
  try {
    await fetch(`${DUNHAS_HUB_ORIGIN}/api/auth/logout`, {
      method: 'POST',
      headers,
      credentials: 'include',
    });
  } catch {
    // ignore network errors during sign-out
  }
}
