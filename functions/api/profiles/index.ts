import { AppEnv, canAccessHousehold, canAdminHousehold, jsonResponse, requireAuth } from '../_auth';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=128&auto=format&fit=crop&q=80';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const url = new URL(request.url);
    const householdId = url.searchParams.get('household_id');

    const baseQuery =
      'SELECT id, household_id, auth_user_id, full_name, nickname, email, avatar_url, role, is_system_manager, is_active, created_at FROM profiles';
    let results: any[];

    if (householdId) {
      if (!canAccessHousehold(ctx, householdId)) {
        return jsonResponse({ error: 'Access denied for this household' }, 403);
      }
      const res = await env.DB.prepare(
        `${baseQuery} WHERE household_id = ? AND role != 'system_manager' AND is_system_manager = 0 ORDER BY created_at ASC`
      )
        .bind(householdId)
        .all();
      results = res.results || [];
    } else {
      if (!ctx.isSystemManager) {
        return jsonResponse({ error: 'System Manager privileges required to list all profiles' }, 403);
      }
      const res = await env.DB.prepare(`${baseQuery} ORDER BY created_at DESC`).all();
      results = res.results || [];
    }

    const mapped = results.map((p) => ({
      id: p.id,
      householdId: p.household_id,
      authUserId: p.auth_user_id || null,
      fullName: p.full_name,
      nickname: p.nickname,
      email: p.email,
      avatarUrl: p.avatar_url,
      role: p.role,
      isSystemManager: Boolean(p.is_system_manager),
      isActive: Boolean(p.is_active),
      createdAt: p.created_at,
    }));

    return jsonResponse(mapped, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error fetching profiles';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const body = (await request.json().catch(() => ({}))) as Record<string, any>;
    const requestedRole = String(body.role || 'member');
    const isSys = requestedRole === 'system_manager';

    if (isSys && !ctx.isSystemManager) {
      return jsonResponse({ error: 'Only System Managers can create System Manager accounts' }, 403);
    }

    const householdId: string | null = isSys
      ? null
      : body.household_id || body.householdId || ctx.profile?.household_id || null;

    if (!ctx.isSystemManager && !canAdminHousehold(ctx, householdId)) {
      return jsonResponse({ error: 'Admin privileges required to add roommates' }, 403);
    }

    if (!isSys && householdId) {
      const houseExists = await env.DB.prepare('SELECT id FROM households WHERE id = ?')
        .bind(householdId)
        .first();
      if (!houseExists) {
        return jsonResponse({ error: 'Target household not found' }, 400);
      }
    }

    const id = body.id || crypto.randomUUID();
    const fullName = String(body.full_name || body.fullName || 'Roommate').trim();
    const email = String(body.email || `${id.substring(0, 8)}@example.com`).trim().toLowerCase();
    const avatarUrl = body.avatar_url || body.avatarUrl || DEFAULT_AVATAR;
    const authUserId: string | null =
      typeof body.auth_user_id === 'string' && body.auth_user_id.trim()
        ? body.auth_user_id.trim()
        : null;

    if (authUserId) {
      if (env.AUTH_DB) {
        const hubUser = await env.AUTH_DB.prepare('SELECT id FROM users WHERE id = ?')
          .bind(authUserId)
          .first();
        if (!hubUser) {
          return jsonResponse({ error: 'Auth account not found in Dunhas Auth Hub' }, 404);
        }
      }
      const alreadyLinked = await env.DB.prepare(
        'SELECT id FROM profiles WHERE auth_user_id = ? LIMIT 1'
      )
        .bind(authUserId)
        .first();
      if (alreadyLinked) {
        return jsonResponse({ error: 'This auth account is already linked to another profile' }, 409);
      }
    }

    const safeRole = requestedRole === 'admin' || requestedRole === 'system_manager' ? requestedRole : 'member';

    await env.DB.prepare(
      `INSERT INTO profiles (id, household_id, auth_user_id, full_name, email, password_hash, role, is_system_manager, avatar_url, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'dunhas_sso', ?, ?, ?, 1, datetime('now'), datetime('now'))`
    )
      .bind(id, householdId, authUserId, fullName, email, safeRole, isSys ? 1 : 0, avatarUrl)
      .run();

    return jsonResponse({ success: true, id }, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error creating profile';
    return jsonResponse({ error: msg }, 500);
  }
};
