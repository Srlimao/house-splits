import { AppEnv, jsonResponse, requireAuth } from '../_auth';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=128&auto=format&fit=crop&q=80';

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { env, request } = context;

    if (ctx.profile?.household_id) {
      return jsonResponse({ error: 'Your account is already a member of a household' }, 409);
    }

    const body = (await request.json().catch(() => ({}))) as { inviteCode?: string };
    const cleanCode = (body.inviteCode || '').trim().replace(/\s+/g, '').toUpperCase();
    if (!cleanCode) {
      return jsonResponse({ error: 'Household invite code is required' }, 400);
    }

    const household = await env.DB.prepare(
      'SELECT id, name FROM households WHERE replace(upper(invite_code), " ", "") = ? LIMIT 1'
    )
      .bind(cleanCode)
      .first<{ id: string; name: string }>();

    if (!household) {
      return jsonResponse(
        { error: 'Invalid household invite code. Please verify with your house admin.' },
        400
      );
    }

    // If caller already has a detached profile (household_id IS NULL), re-attach it
    if (ctx.profile && !ctx.profile.household_id) {
      await env.DB.prepare(
        `UPDATE profiles SET household_id = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(household.id, ctx.profile.id)
        .run();

      return jsonResponse(
        {
          householdName: household.name,
          user: {
            id: ctx.profile.id,
            email: ctx.profile.email,
            fullName: ctx.profile.full_name,
            role: ctx.profile.role,
            isSystemManager: ctx.isSystemManager,
            householdId: household.id,
            avatarUrl: ctx.profile.avatar_url || ctx.authUser.avatarUrl,
            authUserId: ctx.authUser.id,
          },
        },
        201
      );
    }

    // Check if an unlinked roommate profile in this household shares the Google email
    const unlinkedMatch = await env.DB.prepare(
      'SELECT id, full_name, email, role, avatar_url, is_active FROM profiles WHERE household_id = ? AND lower(email) = lower(?) AND auth_user_id IS NULL LIMIT 1'
    )
      .bind(household.id, ctx.authUser.email)
      .first<{
        id: string;
        full_name: string;
        email: string;
        role: string;
        avatar_url: string | null;
        is_active: number;
      }>();

    if (unlinkedMatch) {
      if (!unlinkedMatch.is_active) {
        return jsonResponse({ error: 'Profile is deactivated in this household' }, 403);
      }

      await env.DB.prepare(
        `UPDATE profiles
         SET auth_user_id = ?,
             avatar_url = CASE
               WHEN avatar_url IS NULL OR avatar_url LIKE '%unsplash.com%'
               THEN COALESCE(?, avatar_url)
               ELSE avatar_url
             END,
             updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(ctx.authUser.id, ctx.authUser.avatarUrl || null, unlinkedMatch.id)
        .run();

      return jsonResponse(
        {
          householdName: household.name,
          user: {
            id: unlinkedMatch.id,
            email: unlinkedMatch.email,
            fullName: unlinkedMatch.full_name,
            role: unlinkedMatch.role,
            isSystemManager: ctx.isSystemManager,
            householdId: household.id,
            avatarUrl: ctx.authUser.avatarUrl || unlinkedMatch.avatar_url || undefined,
            authUserId: ctx.authUser.id,
          },
        },
        201
      );
    }

    // Ensure email isn't already bound to a different profile
    const emailConflict = await env.DB.prepare(
      'SELECT id FROM profiles WHERE lower(email) = lower(?) LIMIT 1'
    )
      .bind(ctx.authUser.email)
      .first();

    if (emailConflict) {
      return jsonResponse(
        {
          error:
            'An existing profile with this email already exists. Ask your admin to link your account in Roommates or System Manager.',
        },
        409
      );
    }

    const newId = crypto.randomUUID();
    const avatarUrl = ctx.authUser.avatarUrl || DEFAULT_AVATAR;
    const cleanEmail = ctx.authUser.email.trim().toLowerCase();
    const displayName = ctx.authUser.displayName.trim() || cleanEmail.split('@')[0];

    await env.DB.prepare(
      `INSERT INTO profiles (id, household_id, auth_user_id, full_name, email, password_hash, avatar_url, role, is_system_manager, is_active)
       VALUES (?, ?, ?, ?, ?, 'dunhas_sso', ?, 'member', 0, 1)`
    )
      .bind(newId, household.id, ctx.authUser.id, displayName, cleanEmail, avatarUrl)
      .run();

    return jsonResponse(
      {
        householdName: household.name,
        user: {
          id: newId,
          email: cleanEmail,
          fullName: displayName,
          role: 'member',
          isSystemManager: ctx.isSystemManager,
          householdId: household.id,
          avatarUrl,
          authUserId: ctx.authUser.id,
        },
      },
      201
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to join household';
    return jsonResponse({ error: msg }, 500);
  }
};
