import { AppEnv, jsonResponse, requireAuth } from '../_auth';

const SAFE_INLINE_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!env.BILLS_BUCKET) {
      return jsonResponse({ error: 'R2 storage is not available' }, 503);
    }

    const url = new URL(request.url);
    const rawKey = url.pathname.replace(/^\/api\/files\//, '');
    let key = '';
    try {
      key = decodeURIComponent(rawKey);
    } catch {
      return jsonResponse({ error: 'Invalid file key' }, 400);
    }

    if (!key || key.startsWith('/') || key.includes('..') || key.includes('\\')) {
      return jsonResponse({ error: 'Invalid file key' }, 400);
    }

    let authorized = ctx.isSystemManager;
    if (!authorized && ctx.profile?.household_id) {
      if (key.startsWith(`bills/${ctx.profile.household_id}/`)) {
        authorized = true;
      } else {
        const billMatch = await env.DB.prepare(
          'SELECT id FROM bills WHERE household_id = ? AND file_path = ? LIMIT 1'
        )
          .bind(ctx.profile.household_id, `/api/files/${key}`)
          .first();
        if (billMatch) authorized = true;
      }
    }

    if (!authorized) {
      return jsonResponse({ error: 'Access denied for this file' }, 403);
    }

    const object = await env.BILLS_BUCKET.get(key);
    if (!object) {
      return new Response('File Not Found', { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    const storedType = (headers.get('Content-Type') || '').toLowerCase().split(';')[0].trim();

    if (!SAFE_INLINE_CONTENT_TYPES.has(storedType)) {
      headers.set('Content-Type', 'application/octet-stream');
      headers.set('Content-Disposition', 'attachment');
    }

    headers.set('etag', object.httpEtag);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
    headers.set('Cache-Control', 'private, max-age=3600');

    return new Response(object.body, { headers });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error retrieving file';
    return jsonResponse({ error: msg }, 500);
  }
};
