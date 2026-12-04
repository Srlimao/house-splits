import { AppEnv, jsonResponse, requireAuth } from './_auth';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!ctx.isSystemManager && ctx.profile?.role !== 'admin') {
      return jsonResponse({ error: 'Admin privileges required to upload documents' }, 403);
    }

    if (!env.BILLS_BUCKET) {
      return jsonResponse({ error: 'R2 bucket BILLS_BUCKET is not bound' }, 503);
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return jsonResponse({ error: 'No file provided in form-data' }, 400);
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: 'File exceeds the 10 MB upload limit' }, 413);
    }

    const mimeType = (file.type || '').toLowerCase();
    const safeExt = ALLOWED_MIME_EXTENSIONS[mimeType];
    if (!safeExt) {
      return jsonResponse(
        { error: 'Unsupported file type. Only PDF, JPEG, PNG, and WebP files are allowed.' },
        415
      );
    }

    const scopeFolder = ctx.profile?.household_id || 'global';
    const key = `bills/${scopeFolder}/${Date.now()}-${crypto.randomUUID()}.${safeExt}`;

    await env.BILLS_BUCKET.put(key, file.stream(), {
      httpMetadata: {
        contentType: mimeType,
      },
    });

    const publicUrl = `/api/files/${key}`;

    return jsonResponse(
      {
        url: publicUrl,
        key,
        fileName: file.name,
        fileType: mimeType,
      },
      201
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error uploading file to R2';
    return jsonResponse({ error: msg }, 500);
  }
};
