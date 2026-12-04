import { AppEnv, jsonResponse, requireAuth } from '../_auth';
import { getAiConfig } from '../_aiSettings';

interface GoogleModelEntry {
  name?: string;
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    if (!auth.ctx.isSystemManager) {
      return jsonResponse({ error: 'System Manager privileges required' }, 403);
    }

    const { apiKey, model: currentModel } = await getAiConfig(context.env);
    if (!apiKey) {
      return jsonResponse({ error: 'No Gemini API key configured on the server.' }, 503);
    }

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
      headers: { 'x-goog-api-key': apiKey },
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return jsonResponse(
        { error: errBody.error?.message || `Gemini API returned HTTP ${res.status}` },
        502
      );
    }

    const data = (await res.json()) as { models?: GoogleModelEntry[] };
    const models = (data.models || [])
      .filter((m) => {
        const id = (m.name || '').replace(/^models\//, '');
        const methods = m.supportedGenerationMethods || [];
        return id.toLowerCase().includes('gemini') && methods.includes('generateContent');
      })
      .map((m) => {
        const id = (m.name || '').replace(/^models\//, '');
        return {
          id,
          displayName: m.displayName || id,
          description: m.description || '',
          inputTokenLimit: m.inputTokenLimit,
          outputTokenLimit: m.outputTokenLimit,
        };
      })
      .sort((a, b) => {
        const score = (id: string) => {
          if (id.startsWith('gemini-3')) return 3;
          if (id.startsWith('gemini-2.5')) return 2;
          if (id.startsWith('gemini-2')) return 1;
          return 0;
        };
        const diff = score(b.id) - score(a.id);
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });

    return jsonResponse({ models, currentModel }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to load available models';
    return jsonResponse({ error: msg }, 500);
  }
};
