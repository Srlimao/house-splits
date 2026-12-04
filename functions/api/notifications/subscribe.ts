import { AppEnv, jsonResponse, requireAuth } from '../_auth';
import { isAllowedPushEndpoint } from '../_webpush';

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!ctx.profile) {
      return jsonResponse({ error: 'A household profile is required to enable notifications' }, 403);
    }

    const body = (await request.json().catch(() => ({}))) as any;
    const { subscription } = body;

    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return jsonResponse({ error: 'Invalid push subscription payload' }, 400);
    }

    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      return jsonResponse({ error: 'Unsupported push endpoint origin' }, 400);
    }

    const id = crypto.randomUUID();
    const userAgent = (request.headers.get('user-agent') || 'Browser / PWA').slice(0, 250);

    await env.DB.prepare(
      `INSERT INTO push_subscriptions (id, profile_id, household_id, endpoint, p256dh, auth, user_agent, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(endpoint) DO UPDATE SET
         profile_id = excluded.profile_id,
         household_id = excluded.household_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         user_agent = excluded.user_agent,
         updated_at = datetime('now')`
    )
      .bind(
        id,
        ctx.profile.id,
        ctx.profile.household_id || null,
        subscription.endpoint,
        subscription.keys.p256dh,
        subscription.keys.auth,
        userAgent
      )
      .run();

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error saving subscription';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestDelete: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!ctx.profile) {
      return jsonResponse({ error: 'Profile required' }, 403);
    }

    const body = (await request.json().catch(() => ({}))) as any;
    const { endpoint } = body;

    if (!endpoint || typeof endpoint !== 'string') {
      return jsonResponse({ error: 'endpoint is required' }, 400);
    }

    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
      .bind(endpoint, ctx.profile.id)
      .run();

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error removing subscription';
    return jsonResponse({ error: msg }, 500);
  }
};
