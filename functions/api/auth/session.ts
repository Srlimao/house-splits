import { AppEnv, clearLegacySessionCookieHeader, jsonResponse, resolveAuthContext } from '../_auth';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  const cookieHeader = { 'Set-Cookie': clearLegacySessionCookieHeader() };

  try {
    const { request, env } = context;
    if (!env.DB) {
      return jsonResponse({ authUser: null, user: null, needsHouseholdJoin: false }, 200, cookieHeader);
    }

    const ctx = await resolveAuthContext(request, env);
    if (!ctx) {
      return jsonResponse({ authUser: null, user: null, needsHouseholdJoin: false }, 200, cookieHeader);
    }

    if (ctx.deactivated) {
      return jsonResponse(
        {
          error: 'Account has been deactivated',
          authUser: null,
          user: null,
          needsHouseholdJoin: false,
        },
        403,
        cookieHeader
      );
    }

    const { authUser, profile, isSystemManager } = ctx;

    if (profile) {
      const needsHouseholdJoin = !isSystemManager && !profile.household_id;
      return jsonResponse(
        {
          authUser,
          needsHouseholdJoin,
          user: {
            id: profile.id,
            email: profile.email,
            fullName: profile.full_name,
            role: isSystemManager && profile.role === 'system_manager' ? 'system_manager' : profile.role,
            isSystemManager,
            householdId: profile.household_id,
            avatarUrl: profile.avatar_url || authUser.avatarUrl || undefined,
            authUserId: authUser.id,
          },
        },
        200,
        cookieHeader
      );
    }

    if (isSystemManager) {
      return jsonResponse(
        {
          authUser,
          needsHouseholdJoin: false,
          user: {
            id: authUser.id,
            email: authUser.email,
            fullName: authUser.displayName,
            role: 'system_manager',
            isSystemManager: true,
            householdId: null,
            avatarUrl: authUser.avatarUrl || undefined,
            authUserId: authUser.id,
          },
        },
        200,
        cookieHeader
      );
    }

    return jsonResponse(
      {
        authUser,
        user: null,
        needsHouseholdJoin: true,
      },
      200,
      cookieHeader
    );
  } catch {
    return jsonResponse({ authUser: null, user: null, needsHouseholdJoin: false }, 200, cookieHeader);
  }
};
