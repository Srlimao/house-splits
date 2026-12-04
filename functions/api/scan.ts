import { AppEnv, jsonResponse, requireAuth } from './_auth';
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL, getAiConfig } from './_aiSettings';
import { extractMultibancoFromPdf } from './_pdfMultibancoFallback';
import {
  extractTextFromGeminiResponse,
  normalizeScanResult,
  SCAN_RESPONSE_SCHEMA,
  SCAN_SYSTEM_PROMPT,
} from './_scanParser';

const ALLOWED_SCAN_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_BASE64_CHARS = 14 * 1024 * 1024;

interface GeminiCallConfig {
  responseMimeType: string;
  temperature: number;
  responseSchema?: typeof SCAN_RESPONSE_SCHEMA;
  mediaResolution?: 'MEDIA_RESOLUTION_HIGH';
}

class GeminiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function callGeminiGenerateContent(
  model: string,
  apiKey: string,
  mimeType: string,
  base64Data: string,
  generationConfig: GeminiCallConfig
) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inline_data: { mime_type: mimeType, data: base64Data } },
            { text: SCAN_SYSTEM_PROMPT },
          ],
        },
      ],
      generationConfig,
    }),
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new GeminiHttpError(
      errorData.error?.message || `HTTP ${response.status} from ${model}`,
      response.status
    );
  }

  const data = await response.json();
  const textOutput = extractTextFromGeminiResponse(data);
  return normalizeScanResult(JSON.parse(textOutput));
}

async function scanWithModelRetries(
  model: string,
  apiKey: string,
  mimeType: string,
  base64Data: string
) {
  const configs: GeminiCallConfig[] = [
    {
      responseMimeType: 'application/json',
      responseSchema: SCAN_RESPONSE_SCHEMA,
      mediaResolution: 'MEDIA_RESOLUTION_HIGH',
      temperature: 0.0,
    },
    {
      responseMimeType: 'application/json',
      responseSchema: SCAN_RESPONSE_SCHEMA,
      temperature: 0.0,
    },
    {
      responseMimeType: 'application/json',
      temperature: 0.0,
    },
  ];

  let lastErr: unknown;
  for (const cfg of configs) {
    try {
      return await callGeminiGenerateContent(model, apiKey, mimeType, base64Data, cfg);
    } catch (err) {
      lastErr = err;
      // Only retry degraded generationConfig on HTTP 400 (unsupported schema/mediaResolution field)
      if (!(err instanceof GeminiHttpError) || err.status !== 400) {
        throw err;
      }
    }
  }
  throw lastErr;
}

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    if (!ctx.isSystemManager && ctx.profile?.role !== 'admin') {
      return jsonResponse({ error: 'Admin privileges required to scan bills' }, 403);
    }

    const aiConfig = await getAiConfig(env);
    if (!aiConfig.hasApiKey) {
      return jsonResponse(
        { error: 'GEMINI_API_KEY is not configured on the server', unconfigured: true },
        503
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      base64Data?: string;
      mimeType?: string;
    };

    const base64Data = body.base64Data || '';
    const mimeType = (body.mimeType || '').toLowerCase();

    if (!base64Data || base64Data.length > MAX_BASE64_CHARS) {
      return jsonResponse({ error: 'Document payload is missing or exceeds size limit' }, 400);
    }

    if (!ALLOWED_SCAN_MIMES.has(mimeType)) {
      return jsonResponse(
        { error: 'Unsupported document type. Use PDF, JPEG, PNG, or WebP.' },
        415
      );
    }

    const models = Array.from(
      new Set([aiConfig.model, DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL])
    );
    let lastError = 'Unknown Gemini error';

    for (const model of models) {
      try {
        const result = await scanWithModelRetries(model, aiConfig.apiKey, mimeType, base64Data);

        if (mimeType === 'application/pdf' && (!result.paymentEntity || !result.paymentReference)) {
          const fallback = await extractMultibancoFromPdf(base64Data);
          if (!result.paymentEntity && fallback.paymentEntity) {
            result.paymentEntity = fallback.paymentEntity;
          }
          if (!result.paymentReference && fallback.paymentReference) {
            result.paymentReference = fallback.paymentReference;
          }
        }

        return jsonResponse(result, 200);
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : 'Scan attempt failed';
      }
    }

    return jsonResponse({ error: `Gemini Scan Failed: ${lastError}` }, 502);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error scanning bill';
    return jsonResponse({ error: msg }, 500);
  }
};
