import {
  AppEnv,
  canAdminHousehold,
  isValidDiscordWebhookUrl,
  jsonResponse,
  requireAuth,
} from '../_auth';

export const onRequestDelete: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, env } = context;

    if (!ctx.isSystemManager) {
      return jsonResponse({ error: 'Only System Managers can delete households' }, 403);
    }

    const householdId = params.id as string;
    const exists = await env.DB.prepare('SELECT id FROM households WHERE id = ?')
      .bind(householdId)
      .first();
    if (!exists) {
      return jsonResponse({ error: 'Household not found' }, 404);
    }

    await env.DB.prepare('DELETE FROM bills WHERE household_id = ?').bind(householdId).run();
    await env.DB.prepare('DELETE FROM bill_categories WHERE household_id = ?').bind(householdId).run();
    await env.DB.prepare('UPDATE profiles SET household_id = NULL WHERE household_id = ?').bind(householdId).run();
    await env.DB.prepare('DELETE FROM households WHERE id = ?').bind(householdId).run();

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error deleting household';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestPut: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, request, env } = context;
    const householdId = params.id as string;

    if (!canAdminHousehold(ctx, householdId)) {
      return jsonResponse({ error: 'Household admin privileges required' }, 403);
    }

    const exists = await env.DB.prepare('SELECT id FROM households WHERE id = ?')
      .bind(householdId)
      .first();
    if (!exists) {
      return jsonResponse({ error: 'Household not found' }, 404);
    }

    const updates = (await request.json().catch(() => ({}))) as Record<string, any>;

    if (updates.webhook_settings !== undefined) {
      let hookObj: Record<string, any> = {};
      if (typeof updates.webhook_settings === 'string') {
        try {
          hookObj = JSON.parse(updates.webhook_settings);
        } catch {
          return jsonResponse({ error: 'Invalid webhook_settings JSON' }, 400);
        }
      } else if (updates.webhook_settings && typeof updates.webhook_settings === 'object') {
        hookObj = { ...updates.webhook_settings };
      }

      const discordUrl = String(hookObj.discordUrl ?? hookObj.discord_url ?? '').trim();
      if (discordUrl && !isValidDiscordWebhookUrl(discordUrl)) {
        return jsonResponse(
          { error: 'Discord webhook URL must be a valid https://discord.com/api/webhooks/... URL' },
          400
        );
      }

      delete hookObj.hasDiscordWebhook;
      hookObj.discordUrl = discordUrl;
      hookObj.discord_url = discordUrl;

      await env.DB.prepare(
        'UPDATE households SET webhook_settings = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(JSON.stringify(hookObj), householdId)
        .run();
    }

    if (typeof updates.name === 'string' && updates.name.trim()) {
      await env.DB.prepare('UPDATE households SET name = ?, updated_at = datetime("now") WHERE id = ?')
        .bind(updates.name.trim(), householdId)
        .run();
    }

    if (typeof updates.currency === 'string' && updates.currency.trim()) {
      await env.DB.prepare('UPDATE households SET currency = ?, updated_at = datetime("now") WHERE id = ?')
        .bind(updates.currency.trim().toUpperCase(), householdId)
        .run();
    }

    if (typeof updates.invite_code === 'string' && updates.invite_code.trim()) {
      await env.DB.prepare('UPDATE households SET invite_code = ?, updated_at = datetime("now") WHERE id = ?')
        .bind(updates.invite_code.trim().toUpperCase(), householdId)
        .run();
    }

    if (updates.admin_payment_info !== undefined) {
      const infoStr =
        typeof updates.admin_payment_info === 'string'
          ? updates.admin_payment_info
          : JSON.stringify(updates.admin_payment_info);
      await env.DB.prepare(
        'UPDATE households SET admin_payment_info = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(infoStr, householdId)
        .run();
    }

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error updating household';
    return jsonResponse({ error: msg }, 500);
  }
};
