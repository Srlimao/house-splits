import { AppEnv, jsonResponse, requireAuth } from './_auth';
import { FALLBACK_GEMINI_MODEL, getAiConfig } from './_aiSettings';

const ALLOWED_SCAN_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_BASE64_CHARS = 14 * 1024 * 1024;

const SYSTEM_PROMPT = `You are a financial document analyzer specialized in residential utility bills, rent receipts, and household invoices.
Analyze the provided document (bill image or PDF) and extract the invoice details.

Strictly output a single JSON object with these keys:
{
  "providerName": "Name of the utility provider, landlord, or service (e.g. EDP Comercial, Vodafone, Iberdrola, Landlord)",
  "categorySuggestion": "One of: 'rent', 'electricity', 'water', 'internet', 'gas', 'other'",
  "invoiceNumber": "Invoice or reference number, or null if not found",
  "paymentEntity": "Provider payment entity code (e.g. Multibanco Entidade, 5 digits), or null if not found",
  "paymentReference": "Provider payment reference (e.g. Multibanco Referencia, 9 digits), or null if not found",
  "totalAmount": 0.00,
  "currency": "EUR",
  "issueDate": "YYYY-MM-DD" or null,
  "dueDate": "YYYY-MM-DD",
  "periodStart": "YYYY-MM-DD" or null,
  "periodEnd": "YYYY-MM-DD" or null,
  "confidenceScore": 0.95,
  "notes": "Short helpful note on meter reading or period summary"
}
Output valid JSON only. No markdown formatting, no backticks.`;

function sanitizeCategory(cat: string): string {
  const valid = ['rent', 'electricity', 'water', 'internet', 'gas', 'other'];
  const lower = (cat || '').toLowerCase().trim();
  if (valid.includes(lower)) return lower;
  if (lower.includes('power') || lower.includes('electric') || lower.includes('luz')) return 'electricity';
  if (lower.includes('water') || lower.includes('agua')) return 'water';
  if (lower.includes('net') || lower.includes('wifi') || lower.includes('telecom')) return 'internet';
  if (lower.includes('rent') || lower.includes('aluguel') || lower.includes('lease')) return 'rent';
  if (lower.includes('gas')) return 'gas';
  return 'other';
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

    const models =
      aiConfig.model !== FALLBACK_GEMINI_MODEL
        ? [aiConfig.model, FALLBACK_GEMINI_MODEL]
        : [aiConfig.model];
    let lastError = 'Unknown Gemini error';

    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': aiConfig.apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: SYSTEM_PROMPT },
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              response_mime_type: 'application/json',
              temperature: 0.1,
            },
          }),
        });

        if (!response.ok) {
          const errorData = (await response.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(errorData.error?.message || `HTTP ${response.status} from ${model}`);
        }

        const data = (await response.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const textOutput = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!textOutput) {
          throw new Error('Gemini returned an empty response.');
        }

        const parsed = JSON.parse(textOutput) as Record<string, any>;
        return jsonResponse(
          {
            providerName: String(parsed.providerName || 'Utility Provider'),
            categorySuggestion: sanitizeCategory(String(parsed.categorySuggestion || '')),
            invoiceNumber: parsed.invoiceNumber ? String(parsed.invoiceNumber) : undefined,
            paymentEntity: parsed.paymentEntity ? String(parsed.paymentEntity).trim() : undefined,
            paymentReference: parsed.paymentReference
              ? String(parsed.paymentReference).trim()
              : undefined,
            totalAmount: Number(parsed.totalAmount) || 0,
            currency: String(parsed.currency || 'EUR'),
            issueDate: parsed.issueDate ? String(parsed.issueDate) : undefined,
            dueDate:
              parsed.dueDate
                ? String(parsed.dueDate)
                : new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
            periodStart: parsed.periodStart ? String(parsed.periodStart) : undefined,
            periodEnd: parsed.periodEnd ? String(parsed.periodEnd) : undefined,
            confidenceScore: Number(parsed.confidenceScore) || 0.9,
            notes: parsed.notes ? String(parsed.notes) : undefined,
          },
          200
        );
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
