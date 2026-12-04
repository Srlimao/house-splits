import {
  AppEnv,
  canAdminHousehold,
  generateSecureInviteCode,
  jsonResponse,
  requireAuth,
} from '../_auth';

function safeJsonParse<T extends Record<string, any>>(val: unknown, fallback: T): T {
  if (!val) return fallback;
  if (typeof val === 'object' && !Array.isArray(val)) return { ...fallback, ...val };
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...fallback, ...parsed };
      }
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { env } = context;

    let results: any[] = [];
    if (ctx.isSystemManager) {
      const res = await env.DB.prepare(
        'SELECT id, name, currency, invite_code, admin_payment_info, webhook_settings, created_at FROM households ORDER BY created_at DESC'
      ).all();
      results = res.results || [];
    } else if (ctx.profile?.household_id) {
      const res = await env.DB.prepare(
        'SELECT id, name, currency, invite_code, admin_payment_info, webhook_settings, created_at FROM households WHERE id = ?'
      )
        .bind(ctx.profile.household_id)
        .all();
      results = res.results || [];
    }

    const formatted = results.map((h: any) => {
      const rawHooks = safeJsonParse<Record<string, any>>(h.webhook_settings, {});
      const discordUrl = String(rawHooks.discordUrl ?? rawHooks.discord_url ?? '').trim();
      const isHouseAdmin = canAdminHousehold(ctx, h.id);

      return {
        ...h,
        admin_payment_info: safeJsonParse(h.admin_payment_info, {
          iban: '',
          revolut: '',
          bizum: '',
          notes: '',
        }),
        webhook_settings: {
          ...rawHooks,
          discordUrl: isHouseAdmin ? discordUrl : '',
          discord_url: isHouseAdmin ? discordUrl : '',
          hasDiscordWebhook: Boolean(discordUrl),
          notifyOnNewBill: rawHooks.notifyOnNewBill ?? rawHooks.notify_on_new_bill ?? true,
          notifyOnPayment: rawHooks.notifyOnPayment ?? rawHooks.notify_on_payment ?? true,
        },
      };
    });

    return jsonResponse(formatted, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error fetching households';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!ctx.isSystemManager) {
      return jsonResponse({ error: 'Only System Managers can create households' }, 403);
    }

    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      currency?: string;
      invite_code?: string;
    };

    if (!body.name?.trim()) {
      return jsonResponse({ error: 'Household name is required' }, 400);
    }

    const id = crypto.randomUUID();
    const currency = (body.currency || 'EUR').trim().toUpperCase();
    const inviteCode = body.invite_code?.trim().toUpperCase() || generateSecureInviteCode();

    await env.DB.prepare(
      `INSERT INTO households (id, name, currency, invite_code, admin_payment_info, webhook_settings)
       VALUES (?, ?, ?, ?, '{}', '{}')`
    )
      .bind(id, body.name.trim(), currency, inviteCode)
      .run();

    const categories = [
      { id: crypto.randomUUID(), name: 'Rent', code: 'rent', icon: 'home', color_hex: '#6366f1' },
      { id: crypto.randomUUID(), name: 'Electricity', code: 'electricity', icon: 'zap', color_hex: '#f59e0b' },
      { id: crypto.randomUUID(), name: 'Water', code: 'water', icon: 'droplet', color_hex: '#3b82f6' },
      { id: crypto.randomUUID(), name: 'Internet', code: 'internet', icon: 'wifi', color_hex: '#8b5cf6' },
      { id: crypto.randomUUID(), name: 'Gas', code: 'gas', icon: 'flame', color_hex: '#ef4444' },
    ];

    for (const cat of categories) {
      await env.DB.prepare(
        'INSERT INTO bill_categories (id, household_id, name, code, icon, color_hex) VALUES (?, ?, ?, ?, ?, ?)'
      )
        .bind(cat.id, id, cat.name, cat.code, cat.icon, cat.color_hex)
        .run();
    }

    return jsonResponse(
      {
        id,
        name: body.name.trim(),
        currency,
        invite_code: inviteCode,
      },
      201
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error creating household';
    return jsonResponse({ error: msg }, 500);
  }
};
