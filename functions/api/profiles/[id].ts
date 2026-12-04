import { AppEnv, canAdminHousehold, jsonResponse, requireAuth } from '../_auth';

interface TargetProfileRow {
  id: string;
  household_id: string | null;
  auth_user_id: string | null;
  role: string;
  is_system_manager: number;
}

export const onRequestPut: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, request, env } = context;
    const profileId = params.id as string;

    const target = await env.DB.prepare(
      'SELECT id, household_id, auth_user_id, role, is_system_manager FROM profiles WHERE id = ?'
    )
      .bind(profileId)
      .first<TargetProfileRow>();

    if (!target) {
      return jsonResponse({ error: 'Profile not found' }, 404);
    }

    const isTargetSys = target.role === 'system_manager' || Boolean(target.is_system_manager);
    if (!ctx.isSystemManager) {
      if (isTargetSys || !target.household_id || !canAdminHousehold(ctx, target.household_id)) {
        return jsonResponse({ error: 'Admin privileges required to modify this profile' }, 403);
      }
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, any>;

    if (body.role !== undefined) {
      const nextRole = String(body.role);
      if (!['member', 'admin', 'system_manager'].includes(nextRole)) {
        return jsonResponse({ error: 'Invalid role' }, 400);
      }
      const isSys = nextRole === 'system_manager';
      if (isSys && !ctx.isSystemManager) {
        return jsonResponse({ error: 'Only System Managers can assign System Manager role' }, 403);
      }

      if (isSys) {
        await env.DB.prepare(
          'UPDATE profiles SET role = ?, is_system_manager = 1, household_id = NULL, updated_at = datetime("now") WHERE id = ?'
        )
          .bind(nextRole, profileId)
          .run();
      } else {
        await env.DB.prepare(
          'UPDATE profiles SET role = ?, is_system_manager = 0, updated_at = datetime("now") WHERE id = ?'
        )
          .bind(nextRole, profileId)
          .run();
      }
    }

    if (body.household_id !== undefined) {
      if (!ctx.isSystemManager) {
        return jsonResponse({ error: 'Only System Managers can reassign households' }, 403);
      }
      const targetHouse = body.household_id === 'none' || !body.household_id ? null : String(body.household_id);
      const current = await env.DB.prepare('SELECT role FROM profiles WHERE id = ?')
        .bind(profileId)
        .first<{ role: string }>();
      if (current?.role !== 'system_manager') {
        await env.DB.prepare(
          'UPDATE profiles SET household_id = ?, updated_at = datetime("now") WHERE id = ?'
        )
          .bind(targetHouse, profileId)
          .run();
      }
    }

    if (body.auth_user_id !== undefined) {
      const nextAuthId =
        body.auth_user_id === null || body.auth_user_id === ''
          ? null
          : String(body.auth_user_id).trim();

      if (nextAuthId === null) {
        await env.DB.prepare(
          'UPDATE profiles SET auth_user_id = NULL, updated_at = datetime("now") WHERE id = ?'
        )
          .bind(profileId)
          .run();
      } else {
        let hubAvatarUrl: string | null = null;
        if (env.AUTH_DB) {
          const hubUser = await env.AUTH_DB.prepare(
            'SELECT id, avatar_url FROM users WHERE id = ? LIMIT 1'
          )
            .bind(nextAuthId)
            .first<{ id: string; avatar_url: string | null }>();
          if (!hubUser) {
            return jsonResponse({ error: 'Selected Dunhas Auth user does not exist' }, 404);
          }
          hubAvatarUrl = hubUser.avatar_url;
        }

        const conflict = await env.DB.prepare(
          'SELECT id FROM profiles WHERE auth_user_id = ? AND id != ? LIMIT 1'
        )
          .bind(nextAuthId, profileId)
          .first();

        if (conflict) {
          return jsonResponse(
            { error: 'This Google account is already linked to another roommate profile' },
            409
          );
        }

        await env.DB.prepare(
          `UPDATE profiles
           SET auth_user_id = ?,
               avatar_url = CASE
                 WHEN avatar_url IS NULL OR avatar_url LIKE '%unsplash.com%'
                 THEN COALESCE(?, avatar_url)
                 ELSE avatar_url
               END,
               updated_at = datetime("now")
           WHERE id = ?`
        )
          .bind(nextAuthId, hubAvatarUrl, profileId)
          .run();
      }
    }

    if (typeof body.full_name === 'string' && body.full_name.trim()) {
      await env.DB.prepare(
        'UPDATE profiles SET full_name = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(body.full_name.trim(), profileId)
        .run();
    }

    if (body.is_active !== undefined) {
      await env.DB.prepare(
        'UPDATE profiles SET is_active = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(body.is_active ? 1 : 0, profileId)
        .run();
    }

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error updating profile';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestDelete: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, env } = context;
    const profileId = params.id as string;

    if (ctx.profile?.id === profileId) {
      return jsonResponse({ error: 'You cannot delete your own active profile' }, 400);
    }

    const target = await env.DB.prepare(
      'SELECT id, household_id, role, is_system_manager FROM profiles WHERE id = ?'
    )
      .bind(profileId)
      .first<TargetProfileRow>();

    if (!target) {
      return jsonResponse({ error: 'Profile not found' }, 404);
    }

    const isTargetSys = target.role === 'system_manager' || Boolean(target.is_system_manager);
    if (!ctx.isSystemManager) {
      if (isTargetSys || !target.household_id || !canAdminHousehold(ctx, target.household_id)) {
        return jsonResponse({ error: 'Admin privileges required to delete this profile' }, 403);
      }
    }

    await env.DB.prepare('DELETE FROM bill_splits WHERE profile_id = ?').bind(profileId).run();
    await env.DB.prepare('DELETE FROM category_split_rules WHERE profile_id = ?').bind(profileId).run();
    await env.DB.prepare('UPDATE bills SET created_by = NULL WHERE created_by = ?').bind(profileId).run();
    await env.DB.prepare('DELETE FROM profiles WHERE id = ?').bind(profileId).run();

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error deleting profile';
    return jsonResponse({ error: msg }, 500);
  }
};
