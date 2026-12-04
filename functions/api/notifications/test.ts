import { AppEnv, jsonResponse, requireAuth } from '../_auth';
import { sendWebPush } from '../_webpush';

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { env } = context;

    if (!ctx.profile) {
      return jsonResponse({ error: 'A household profile is required to test notifications' }, 403);
    }

    const { results } = await env.DB.prepare(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE profile_id = ?'
    )
      .bind(ctx.profile.id)
      .all();

    if (!results || results.length === 0) {
      return jsonResponse(
        {
          error:
            'No active push subscriptions found for your profile. Please enable notifications on this device first.',
        },
        404
      );
    }

    const payload = {
      title: 'HouseSplits Alert',
      body: 'Notifications are working! You will receive bill reminders 5 days and 1 day before due dates.',
      url: '/',
    };

    let sent = 0;
    for (const sub of results as any[]) {
      const res = await sendWebPush(env, sub, payload);
      if (res.success) {
        sent++;
      } else if (res.gone) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?')
          .bind(sub.endpoint)
          .run();
      }
    }

    return jsonResponse(
      { success: true, sentCount: sent, totalDevices: results.length },
      200
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error sending test notification';
    return jsonResponse({ error: msg }, 500);
  }
};
