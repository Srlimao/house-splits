export interface AppEnv {
  DB: D1Database;
  AUTH_DB?: D1Database;
  BILLS_BUCKET?: R2Bucket;
  GEMINI_API_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
  CRON_SECRET?: string;
}

export interface DunhasAuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  role: string;
  status: string;
}

export interface HouseProfileRow {
  id: string;
  household_id: string | null;
  auth_user_id: string | null;
  full_name: string;
  nickname: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  is_system_manager: number;
  is_active: number;
}

export interface AuthContext {
  authUser: DunhasAuthUser;
  profile: HouseProfileRow | null;
  isSystemManager: boolean;
  deactivated: boolean;
}

const DUNHAS_SESSION_COOKIE = 'dunhas_session';
const LEGACY_SESSION_COOKIE = 'housesplits_session';

export function clearLegacySessionCookieHeader(): string {
  return `${LEGACY_SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    Object.entries(extraHeaders).forEach(([k, v]) => headers.set(k, v));
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function extractDunhasToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === DUNHAS_SESSION_COOKIE) {
      const rawVal = part.slice(idx + 1).trim();
      if (!rawVal) return null;
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyDunhasAuthUser(
  request: Request,
  env: AppEnv
): Promise<DunhasAuthUser | null> {
  const rawToken = extractDunhasToken(request);
  if (!rawToken) return null;

  if (env.AUTH_DB) {
    const tokenHash = await sha256Hex(rawToken);
    const now = Date.now();
    const row = await env.AUTH_DB.prepare(
      `SELECT u.id, u.email, u.display_name, u.avatar_url, u.role, u.status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`
    )
      .bind(tokenHash, now)
      .first<{
        id: string;
        email: string;
        display_name: string | null;
        avatar_url: string | null;
        role: string | null;
        status: string | null;
      }>();

    if (!row || row.status === 'blocked') return null;

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name || row.email.split('@')[0],
      avatarUrl: row.avatar_url,
      role: row.role || 'user',
      status: row.status || 'active',
    };
  }

  try {
    const res = await fetch('https://auth.dunhas.com/api/auth/me', {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; user?: DunhasAuthUser };
    if (!data?.ok || !data.user?.id || data.user.status === 'blocked') return null;
    return data.user;
  } catch {
    return null;
  }
}

const PROFILE_SELECT =
  'SELECT id, household_id, auth_user_id, full_name, nickname, email, avatar_url, role, is_system_manager, is_active FROM profiles';

export async function resolveAuthContext(
  request: Request,
  env: AppEnv
): Promise<AuthContext | null> {
  const authUser = await verifyDunhasAuthUser(request, env);
  if (!authUser) return null;

  let profile = await env.DB.prepare(`${PROFILE_SELECT} WHERE auth_user_id = ? LIMIT 1`)
    .bind(authUser.id)
    .first<HouseProfileRow>();

  if (!profile && authUser.email) {
    const emailMatch = await env.DB.prepare(
      `${PROFILE_SELECT} WHERE lower(email) = lower(?) AND auth_user_id IS NULL LIMIT 1`
    )
      .bind(authUser.email)
      .first<HouseProfileRow>();

    if (emailMatch && emailMatch.is_active) {
      await env.DB.prepare(
        `UPDATE profiles
         SET auth_user_id = ?,
             avatar_url = CASE
               WHEN avatar_url IS NULL OR avatar_url LIKE '%unsplash.com%'
               THEN COALESCE(?, avatar_url)
               ELSE avatar_url
             END,
             updated_at = datetime('now')
         WHERE id = ? AND auth_user_id IS NULL`
      )
        .bind(authUser.id, authUser.avatarUrl || null, emailMatch.id)
        .run();

      profile = await env.DB.prepare(`${PROFILE_SELECT} WHERE id = ? LIMIT 1`)
        .bind(emailMatch.id)
        .first<HouseProfileRow>();
    } else if (emailMatch) {
      profile = emailMatch;
    }
  }

  if (profile && !profile.is_active) {
    return { authUser, profile, isSystemManager: false, deactivated: true };
  }

  const isSystemManager =
    authUser.role === 'admin' ||
    Boolean(profile?.is_system_manager) ||
    profile?.role === 'system_manager';

  return {
    authUser,
    profile: profile || null,
    isSystemManager,
    deactivated: false,
  };
}

export async function requireAuth(
  request: Request,
  env: AppEnv
): Promise<{ ctx: AuthContext } | { response: Response }> {
  if (!env.DB) {
    return { response: jsonResponse({ error: 'Database binding DB is not configured' }, 500) };
  }
  const ctx = await resolveAuthContext(request, env);
  if (!ctx) {
    return { response: jsonResponse({ error: 'Authentication required' }, 401) };
  }
  if (ctx.deactivated) {
    return { response: jsonResponse({ error: 'Account has been deactivated' }, 403) };
  }
  return { ctx };
}

export function canAccessHousehold(ctx: AuthContext, householdId?: string | null): boolean {
  if (ctx.isSystemManager) return true;
  return Boolean(householdId && ctx.profile?.household_id === householdId);
}

export function canAdminHousehold(ctx: AuthContext, householdId?: string | null): boolean {
  if (ctx.isSystemManager) return true;
  return Boolean(
    householdId &&
      ctx.profile?.household_id === householdId &&
      ctx.profile?.role === 'admin'
  );
}

export function isSafeStoredFilePath(path: unknown): boolean {
  if (path === null || path === undefined || path === '') return true;
  if (typeof path !== 'string') return false;
  if (path.startsWith('/api/files/') && !path.includes('..')) {
    return true;
  }
  return /^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(
    path
  );
}

export function isValidDiscordWebhookUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(
    url.trim()
  );
}

export function generateSecureInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `HOUSE-${suffix}`;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length, 1);
  const bufA = new Uint8Array(maxLen);
  const bufB = new Uint8Array(maxLen);
  bufA.set(bytesA);
  bufB.set(bytesB);

  const subtle = crypto.subtle as unknown as {
    timingSafeEqual?: (x: BufferSource, y: BufferSource) => boolean;
  };
  let equal = bytesA.length === bytesB.length;
  if (typeof subtle.timingSafeEqual === 'function') {
    equal = subtle.timingSafeEqual(bufA, bufB) && equal;
  } else {
    let diff = bytesA.length ^ bytesB.length;
    for (let i = 0; i < maxLen; i++) {
      diff |= bufA[i] ^ bufB[i];
    }
    equal = diff === 0;
  }
  return equal;
}
