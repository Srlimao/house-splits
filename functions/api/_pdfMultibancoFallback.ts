import { cleanPaymentEntity, cleanPaymentReference } from './_scanParser';

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_STREAM_BLOCKS = 60;
const MAX_TOTAL_DECOMPRESSED_BYTES = 2 * 1024 * 1024;

function decodeBase64ToBytes(base64Data: string): Uint8Array {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToLatin1(bytes: Uint8Array): string {
  const CHUNK = 32768;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  }
  return parts.join('');
}

async function decompressFlate(
  data: Uint8Array,
  format: 'deflate' | 'deflate-raw'
): Promise<Uint8Array | null> {
  try {
    const stream = new Blob([data as unknown as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream(format));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        if (total + value.byteLength > MAX_TOTAL_DECOMPRESSED_BYTES) {
          await reader.cancel();
          break;
        }
        total += value.byteLength;
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  } catch {
    return null;
  }
}

function extractPdfStringLiterals(source: string): string {
  const tokens: string[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    if (source.charCodeAt(i) === 40) {
      let depth = 1;
      let buf = '';
      i++;
      while (i < len && depth > 0) {
        const ch = source.charCodeAt(i);
        if (ch === 92 && i + 1 < len) {
          const next = source[i + 1];
          if (/^[0-7]{3}$/.test(source.slice(i + 1, i + 4))) {
            buf += String.fromCharCode(parseInt(source.slice(i + 1, i + 4), 8));
            i += 4;
            continue;
          }
          if (next === 'n' || next === 'r' || next === 't') buf += ' ';
          else if (next === '(' || next === ')' || next === '\\') buf += next;
          i += 2;
          continue;
        }
        if (ch === 40) depth++;
        else if (ch === 41) {
          depth--;
          if (depth === 0) break;
        }
        buf += source[i];
        i++;
      }
      if (buf.trim()) tokens.push(buf);
    }
    i++;
  }
  return tokens.join(' ');
}

function extractMultibancoFromText(normalizedText: string): {
  paymentEntity?: string;
  paymentReference?: string;
} {
  let paymentEntity: string | undefined;
  let paymentReference: string | undefined;

  const directEnt = normalizedText.match(/\bEntidade\s*:?\s*(\d{5})\b/i);
  if (directEnt) paymentEntity = cleanPaymentEntity(directEnt[1]);

  const directRef = normalizedText.match(/\bRefer[eê]ncia\s*:?\s*(\d{3}[\s.-]?\d{3}[\s.-]?\d{3})\b/i);
  if (directRef) paymentReference = cleanPaymentReference(directRef[1]);

  if (paymentEntity && paymentReference) {
    return { paymentEntity, paymentReference };
  }

  const anchorPattern = /(?:Pagamento\s+por\s+Multibanco|Multibanco|\bEntidade\b)/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(normalizedText)) !== null) {
    const windowText = normalizedText.slice(match.index, match.index + 280);
    const sanitized = windowText.replace(
      /(?:Contribuinte|NIPC|NIF|Cliente|Conta|Telefone|CVP)\s*:?\s*[\d\s.-]+/gi,
      ' '
    );

    if (!paymentEntity) {
      const entMatch = sanitized.match(/(?<![\d-])(\d{5})(?![\d-])/);
      if (entMatch) paymentEntity = cleanPaymentEntity(entMatch[1]);
    }
    if (!paymentReference) {
      const spacedRef = sanitized.match(/(?<![\d-])(\d{3}\s+\d{3}\s+\d{3})(?![\d-])/);
      if (spacedRef) {
        paymentReference = cleanPaymentReference(spacedRef[1]);
      } else if (/Refer[eê]ncia/i.test(sanitized)) {
        const compactRef = sanitized.match(/(?<![\d-])(\d{9})(?![\d-])/);
        if (compactRef) paymentReference = cleanPaymentReference(compactRef[1]);
      }
    }
    if (paymentEntity && paymentReference) break;
  }

  return { paymentEntity, paymentReference };
}

function findNextPdfStream(rawLatin1: string, fromIndex: number) {
  let pos = fromIndex;
  while (pos < rawLatin1.length) {
    const startMarker = rawLatin1.indexOf('stream', pos);
    if (startMarker === -1) return null;

    const prevCh = startMarker > 0 ? rawLatin1[startMarker - 1] : '';
    const validPrev = !prevCh || /[\s>]/.test(prevCh);
    let dataStart = startMarker + 6;
    let validNext = false;
    if (rawLatin1.startsWith('\r\n', dataStart)) {
      dataStart += 2;
      validNext = true;
    } else if (rawLatin1[dataStart] === '\n') {
      dataStart += 1;
      validNext = true;
    }

    if (!validPrev || !validNext) {
      pos = startMarker + 6;
      continue;
    }

    const endMarker = rawLatin1.indexOf('endstream', dataStart);
    if (endMarker === -1) return null;

    let dataEnd = endMarker;
    if (dataEnd >= dataStart + 2 && rawLatin1.slice(dataEnd - 2, dataEnd) === '\r\n') {
      dataEnd -= 2;
    } else if (dataEnd > dataStart && (rawLatin1[dataEnd - 1] === '\n' || rawLatin1[dataEnd - 1] === '\r')) {
      dataEnd -= 1;
    }

    return { dataStart, dataEnd, endMarker, nextPos: endMarker + 9 };
  }
  return null;
}

export async function extractMultibancoFromPdf(
  base64Data: string
): Promise<{ paymentEntity?: string; paymentReference?: string }> {
  try {
    const pdfBytes = decodeBase64ToBytes(base64Data);
    if (pdfBytes.byteLength === 0 || pdfBytes.byteLength > MAX_PDF_BYTES) {
      return {};
    }

    const rawLatin1 = bytesToLatin1(pdfBytes);
    const textChunks: string[] = [extractPdfStringLiterals(rawLatin1)];

    let searchPos = 0;
    let streamCount = 0;
    let totalDecompressed = 0;

    while (streamCount < MAX_STREAM_BLOCKS && totalDecompressed < MAX_TOTAL_DECOMPRESSED_BYTES) {
      const span = findNextPdfStream(rawLatin1, searchPos);
      if (!span) break;

      streamCount++;
      searchPos = span.nextPos;

      const trimmedSlice = pdfBytes.subarray(span.dataStart, span.dataEnd);
      const rawSlice = pdfBytes.subarray(span.dataStart, span.endMarker);
      if (trimmedSlice.byteLength < 8) continue;

      let decompressed =
        (await decompressFlate(trimmedSlice, 'deflate')) ||
        (trimmedSlice.byteLength !== rawSlice.byteLength
          ? await decompressFlate(rawSlice, 'deflate')
          : null) ||
        (await decompressFlate(trimmedSlice, 'deflate-raw'));
      if (!decompressed || decompressed.byteLength === 0) continue;

      totalDecompressed += decompressed.byteLength;
      const content = bytesToLatin1(decompressed);
      const literals = extractPdfStringLiterals(content);
      if (literals) textChunks.push(literals);
    }

    const combinedText = textChunks.join(' ').replace(/\s+/g, ' ').trim();
    return extractMultibancoFromText(combinedText);
  } catch {
    return {};
  }
}
