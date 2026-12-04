import {
  AppEnv,
  canAdminHousehold,
  isValidDiscordWebhookUrl,
  jsonResponse,
  requireAuth,
} from '../_auth';
import { sendDiscordWebhookServer } from '../_webhooksServer';

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const body = (await request.json().catch(() => ({}))) as {
      householdId?: string;
      discordUrl?: string;
    };

    const householdId = body.householdId || ctx.profile?.household_id;
    if (!canAdminHousehold(ctx, householdId)) {
      return jsonResponse({ error: 'Household admin privileges required' }, 403);
    }

    const discordUrl = (body.discordUrl || '').trim();
    if (!isValidDiscordWebhookUrl(discordUrl)) {
      return jsonResponse(
        { error: 'Please provide a valid https://discord.com/api/webhooks/... URL' },
        400
      );
    }

    const house = householdId
      ? await env.DB.prepare('SELECT name FROM households WHERE id = ?')
          .bind(householdId)
          .first<{ name: string }>()
      : null;

    const ok = await sendDiscordWebhookServer(discordUrl, {
      username: 'HouseSplits Bot',
      embeds: [
        {
          title: 'HouseSplits Test Notification',
          description: `Webhook connected successfully to **${house?.name || 'your household'}**!`,
          color: 1095905,
          timestamp: new Date().toISOString(),
        },
      ],
    });

    if (!ok) {
      return jsonResponse({ error: 'Discord rejected the test notification' }, 502);
    }

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to test webhook';
    return jsonResponse({ error: msg }, 500);
  }
};
