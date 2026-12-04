import { AppEnv, jsonResponse, resolveAuthContext, timingSafeEqualStr } from '../_auth';
import { sendWebPush } from '../_webpush';

export const onRequest: PagesFunction<AppEnv> = async (context) => {
  try {
    const { request, env } = context;
    if (!env.DB) return jsonResponse({ error: 'DB not available' }, 500);

    const authHeader = request.headers.get('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    let authorized = false;
    if (env.CRON_SECRET && bearer && timingSafeEqualStr(bearer, env.CRON_SECRET)) {
      authorized = true;
    } else {
      const ctx = await resolveAuthContext(request, env);
      if (ctx && !ctx.deactivated && ctx.isSystemManager) {
        authorized = true;
      }
    }

    if (!authorized) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const now = new Date();
    const plus5 = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const plus1 = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const { results } = await env.DB.prepare(
      `SELECT b.id as bill_id, b.household_id, b.provider_name, b.due_date, b.currency,
              s.id as split_id, s.profile_id, s.amount, s.status,
              p.full_name
       FROM bills b
       JOIN bill_splits s ON b.id = s.bill_id
       JOIN profiles p ON s.profile_id = p.id
       WHERE (b.due_date = ? OR b.due_date = ? OR b.due_date = date('now', '+5 days') OR b.due_date = date('now', '+1 day'))
         AND s.status != 'confirmed_by_admin'
         AND p.is_active = 1`
    )
      .bind(plus5, plus1)
      .all();

    const pendingSplits = (results || []) as any[];
    let pushNotificationsSent = 0;
    const expiredSubscriptions: string[] = [];

    for (const split of pendingSplits) {
      const isDueTomorrow = split.due_date === plus1;
      const daysText = isDueTomorrow ? 'due tomorrow' : 'due in 5 days';
      const currencySymbol = split.currency === 'USD' ? '$' : split.currency === 'GBP' ? '£' : '€';
      const amountStr = `${currencySymbol}${Number(split.amount || 0).toFixed(2)}`;

      const title = isDueTomorrow
        ? `${split.provider_name} due tomorrow!`
        : `${split.provider_name} due in 5 days`;

      const body = `Hi ${split.full_name?.split(' ')[0] || 'Roommate'}, your share of ${amountStr} is ${daysText} (${split.due_date}).`;

      const { results: subs } = await env.DB.prepare(
        'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE profile_id = ?'
      )
        .bind(split.profile_id)
        .all();

      if (subs && subs.length > 0) {
        for (const sub of subs as any[]) {
          const pushRes = await sendWebPush(env, sub, {
            title,
            body,
            url: `/?billId=${split.bill_id}`,
            billId: split.bill_id,
          });

          if (pushRes.success) {
            pushNotificationsSent++;
          } else if (pushRes.gone) {
            expiredSubscriptions.push(sub.endpoint);
          }
        }
      }
    }

    if (expiredSubscriptions.length > 0) {
      for (const endpoint of expiredSubscriptions) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?')
          .bind(endpoint)
          .run();
      }
    }

    return jsonResponse(
      {
        success: true,
        checkedAt: new Date().toISOString(),
        pendingSplitsEvaluated: pendingSplits.length,
        pushNotificationsSent,
        expiredSubscriptionsCleaned: expiredSubscriptions.length,
      },
      200
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error processing reminders';
    return jsonResponse({ error: msg }, 500);
  }
};
