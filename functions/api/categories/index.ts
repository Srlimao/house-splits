import { AppEnv, canAccessHousehold, jsonResponse, requireAuth } from '../_auth';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const url = new URL(request.url);
    const householdId = url.searchParams.get('household_id') || ctx.profile?.household_id || null;

    const query = 'SELECT id, household_id, name, code, icon, color_hex, created_at FROM bill_categories';
    let results: any[];

    if (householdId) {
      if (!canAccessHousehold(ctx, householdId)) {
        return jsonResponse({ error: 'Access denied for this household' }, 403);
      }
      const res = await env.DB.prepare(`${query} WHERE household_id = ? ORDER BY created_at ASC`)
        .bind(householdId)
        .all();
      results = res.results || [];
    } else {
      if (!ctx.isSystemManager) {
        return jsonResponse({ error: 'System Manager privileges required' }, 403);
      }
      const res = await env.DB.prepare(`${query} ORDER BY created_at ASC`).all();
      results = res.results || [];
    }

    const mapped = (results || []).map((c: any) => ({
      id: c.id,
      householdId: c.household_id,
      name: c.name,
      code: c.code,
      icon: c.icon,
      colorHex: c.color_hex,
      createdAt: c.created_at,
    }));

    return jsonResponse(mapped, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error fetching categories';
    return jsonResponse({ error: msg }, 500);
  }
};
