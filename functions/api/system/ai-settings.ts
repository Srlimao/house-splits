import { AppEnv, jsonResponse, requireAuth } from '../_auth';
import {
  deleteSystemSetting,
  ensureSystemSettingsTable,
  getAiConfig,
  isValidModelId,
  setSystemSetting,
} from '../_aiSettings';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    if (!auth.ctx.isSystemManager) {
      return jsonResponse({ error: 'System Manager privileges required' }, 403);
    }

    const cfg = await getAiConfig(context.env);
    return jsonResponse(
      {
        model: cfg.model,
        hasApiKey: cfg.hasApiKey,
        keySource: cfg.keySource,
      },
      200
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to load AI settings';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestPut: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    if (!auth.ctx.isSystemManager) {
      return jsonResponse({ error: 'System Manager privileges required' }, 403);
    }

    const { env, request } = context;
    await ensureSystemSettingsTable(env.DB);

    const body = (await request.json().catch(() => ({}))) as {
      model?: string;
      apiKey?: string;
      clearApiKeyOverride?: boolean;
    };

    if (body.model !== undefined) {
      if (!isValidModelId(body.model)) {
        return jsonResponse({ error: 'Invalid model ID format' }, 400);
      }
      await setSystemSetting(env.DB, 'gemini_model', body.model.trim());
    }

    if (body.clearApiKeyOverride === true) {
      await deleteSystemSetting(env.DB, 'gemini_api_key');
    } else if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      await setSystemSetting(env.DB, 'gemini_api_key', body.apiKey.trim());
    }

    const updated = await getAiConfig(env);
    return jsonResponse(
      {
        model: updated.model,
        hasApiKey: updated.hasApiKey,
        keySource: updated.keySource,
      },
      200
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update AI settings';
    return jsonResponse({ error: msg }, 500);
  }
};
