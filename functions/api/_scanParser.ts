export const SCAN_SYSTEM_PROMPT = `You are a financial document analyzer specialized in Portuguese and European utility bills, telecom invoices, rent receipts, and household bills.
Carefully inspect EVERY page of the provided document (image or PDF), including footers, tear-off payment slips, and bordered payment boxes at the bottom of page 1 or the last page.

Specifically look for sections titled "Dados de Pagamento", "Pagamento por Multibanco", "Referência Multibanco", or an "MB" box to extract:
- paymentEntity: The 5-digit numeric Multibanco "Entidade" code (e.g. "21159"). NEVER use NIPC/NIF/Contribuinte, Nº Cliente, Nº Conta, or postal code.
- paymentReference: The 9-digit numeric Multibanco "Referência" code (e.g. "472 161 217"). NEVER use alphanumeric invoice reference numbers like "A879629946" or "FT A/...".
- totalAmount: The final amount due ("Valor a Pagar", "Montante", or "Total a Pagar") as a plain number (e.g. 53.48).
- dueDate: The payment deadline ("Data Limite de Pagamento") formatted as YYYY-MM-DD.

Return strictly a single JSON object matching the response schema.`;

export const SCAN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    providerName: { type: 'STRING' },
    categorySuggestion: {
      type: 'STRING',
      enum: ['rent', 'electricity', 'water', 'internet', 'gas', 'other'],
    },
    invoiceNumber: { type: 'STRING', nullable: true },
    paymentEntity: { type: 'STRING', nullable: true },
    paymentReference: { type: 'STRING', nullable: true },
    totalAmount: { type: 'NUMBER' },
    currency: { type: 'STRING' },
    issueDate: { type: 'STRING', nullable: true },
    dueDate: { type: 'STRING' },
    periodStart: { type: 'STRING', nullable: true },
    periodEnd: { type: 'STRING', nullable: true },
    confidenceScore: { type: 'NUMBER', nullable: true },
    notes: { type: 'STRING', nullable: true },
  },
  required: [
    'providerName',
    'categorySuggestion',
    'invoiceNumber',
    'paymentEntity',
    'paymentReference',
    'totalAmount',
    'currency',
    'dueDate',
  ],
};

const PLACEHOLDER_VALUES = new Set(['', 'null', 'none', 'n/a', 'na', '-', 'undefined']);

function isPlaceholder(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  return PLACEHOLDER_VALUES.has(String(val).trim().toLowerCase());
}

export function cleanPaymentEntity(val: unknown): string | undefined {
  if (isPlaceholder(val)) return undefined;
  const trimmed = String(val).replace(/\s+/g, ' ').trim();
  const fiveDigits = trimmed.match(/\b(\d{5})\b/);
  if (fiveDigits) return fiveDigits[1];
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length === 5 && !/[a-zA-Z]/.test(trimmed)) return digitsOnly;
  if (/^\d{3,10}$/.test(trimmed)) return trimmed;
  return undefined;
}

export function cleanPaymentReference(val: unknown): string | undefined {
  if (isPlaceholder(val)) return undefined;
  const trimmed = String(val).trim();
  if (/[a-zA-Z]/.test(trimmed)) return undefined;
  const digits = trimmed.replace(/[\s.-]+/g, '');
  if (/^\d{9}$/.test(digits)) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)}`;
  }
  return undefined;
}

function parseAmount(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/[€$\s]/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function sanitizeCategory(cat: string, providerName = ''): string {
  const valid = ['rent', 'electricity', 'water', 'internet', 'gas', 'other'];
  const lower = (cat || '').toLowerCase().trim();
  if (valid.includes(lower) && lower !== 'other') return lower;

  const combined = `${lower} ${providerName.toLowerCase()}`;
  if (/\b(meo|nos|vodafone|digi|nowo)\b|net|wifi|fibra|telecom|comunicac/.test(combined)) {
    return 'internet';
  }
  if (/\b(epal|aquaservice|indacqua)\b|water|agua|água/.test(combined)) return 'water';
  if (/\b(edp|luzboa|iberdrola|endesa|goldenergy)\b|power|electric|eletric|energia|\bluz\b/.test(combined)) {
    return 'electricity';
  }
  if (/\b(galp|lisboagas|portgas|setgas)\b|\bgas\b|gás/.test(combined)) return 'gas';
  if (/rent|alug|renda|lease/.test(combined)) return 'rent';
  return valid.includes(lower) ? lower : 'other';
}

export function extractTextFromGeminiResponse(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    throw new Error('Gemini returned no response parts.');
  }
  const textPart = parts.find(
    (p: any) => p && p.thought !== true && typeof p.text === 'string' && p.text.trim().length > 0
  );
  if (!textPart?.text) {
    throw new Error('Gemini returned an empty non-thinking response.');
  }
  return textPart.text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export function normalizeScanResult(rawInput: unknown) {
  const obj: Record<string, any> = Array.isArray(rawInput)
    ? (rawInput[0] as Record<string, any>) || {}
    : (rawInput as Record<string, any>) || {};

  const providerName = !isPlaceholder(obj.providerName)
    ? String(obj.providerName).trim()
    : 'Utility Provider';

  const rawEntity =
    obj.paymentEntity ??
    obj.payment_entity ??
    obj.entidade ??
    obj.entity ??
    obj.multibancoEntity ??
    obj.multibanco?.entity ??
    obj.multibanco?.entidade ??
    obj.paymentDetails?.entity ??
    obj.paymentDetails?.entidade;

  const rawReference =
    obj.paymentReference ??
    obj.payment_reference ??
    obj.referencia ??
    obj.multibancoReference ??
    obj.multibanco?.reference ??
    obj.multibanco?.referencia ??
    obj.paymentDetails?.reference ??
    obj.paymentDetails?.referencia;

  const invoiceNumber = !isPlaceholder(obj.invoiceNumber)
    ? String(obj.invoiceNumber).trim()
    : undefined;

  return {
    providerName,
    categorySuggestion: sanitizeCategory(String(obj.categorySuggestion || ''), providerName),
    invoiceNumber,
    paymentEntity: cleanPaymentEntity(rawEntity),
    paymentReference: cleanPaymentReference(rawReference),
    totalAmount: parseAmount(obj.totalAmount),
    currency: !isPlaceholder(obj.currency) ? String(obj.currency).trim() : 'EUR',
    issueDate: !isPlaceholder(obj.issueDate) ? String(obj.issueDate).trim() : undefined,
    dueDate: !isPlaceholder(obj.dueDate)
      ? String(obj.dueDate).trim()
      : new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
    periodStart: !isPlaceholder(obj.periodStart) ? String(obj.periodStart).trim() : undefined,
    periodEnd: !isPlaceholder(obj.periodEnd) ? String(obj.periodEnd).trim() : undefined,
    confidenceScore: Number(obj.confidenceScore) || 0.9,
    notes: !isPlaceholder(obj.notes) ? String(obj.notes).trim() : undefined,
  };
}
