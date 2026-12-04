import { AppEnv, jsonResponse, requireAuth } from '../_auth';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  const auth = await requireAuth(context.request, context.env);
  if ('response' in auth) return auth.response;

  const publicKey = context.env.VAPID_PUBLIC_KEY;
  if (!publicKey) {
    return jsonResponse({ error: 'Web Push VAPID key is not configured' }, 503);
  }

  return jsonResponse({ publicKey }, 200);
};
