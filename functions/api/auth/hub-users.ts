import { AppEnv, jsonResponse, requireAuth } from '../_auth';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { env } = context;

    const isAdmin = ctx.isSystemManager || ctx.profile?.role === 'admin';
    if (!isAdmin) {
      return jsonResponse({ error: 'Admin privileges required' }, 403);
    }

    if (!env.AUTH_DB) {
      return jsonResponse(
        { error: 'AUTH_DB (general-db) binding is not configured in this environment' },
        503
      );
    }

    const { results: hubUsers } = await env.AUTH_DB.prepare(
      `SELECT id, email, display_name, avatar_url, role, status
       FROM users
       WHERE status != 'blocked'
       ORDER BY created_at ASC`
    ).all<{
      id: string;
      email: string;
      display_name: string | null;
      avatar_url: string | null;
      role: string | null;
      status: string | null;
    }>();

    const { results: linkedProfiles } = await env.DB.prepare(
      'SELECT id, household_id, full_name, auth_user_id FROM profiles WHERE auth_user_id IS NOT NULL'
    ).all<{
      id: string;
      household_id: string | null;
      full_name: string;
      auth_user_id: string;
    }>();

    const linkedByAuthId = new Map(
      (linkedProfiles || []).map((p) => [p.auth_user_id, p])
    );

    const callerHouseId = ctx.profile?.household_id || null;

    const annotated = (hubUsers || []).map((u) => {
      const link = linkedByAuthId.get(u.id);
      const sameHouse = Boolean(link && callerHouseId && link.household_id === callerHouseId);
      const canSeeLinkDetails = ctx.isSystemManager || sameHouse;

      return {
        id: u.id,
        email: u.email,
        displayName: u.display_name || u.email.split('@')[0],
        avatarUrl: u.avatar_url || undefined,
        role: u.role || 'user',
        status: u.status || 'active',
        linkedProfileId: canSeeLinkDetails && link ? link.id : null,
        linkedProfileName: canSeeLinkDetails && link ? link.full_name : null,
        linkedHouseholdId: canSeeLinkDetails && link ? link.household_id : null,
        linkedElsewhere: Boolean(link && !ctx.isSystemManager && !sameHouse),
      };
    });

    return jsonResponse(annotated, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to list hub users';
    return jsonResponse({ error: msg }, 500);
  }
};
