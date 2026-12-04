import { GeminiExtractionResult, BillCategoryCode } from '../types';
import { apiClient } from './apiClient';

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = (error) => reject(error);
  });
}

function inferScanMimeType(file: File): string {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType && rawType !== 'application/octet-stream') {
    return rawType;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function scanBillWithGemini(file: File): Promise<GeminiExtractionResult> {
  const base64Data = await fileToBase64(file);
  const mimeType = inferScanMimeType(file);

  try {
    return await apiClient.bills.scan(base64Data, mimeType);
  } catch (err: any) {
    if (err?.unconfigured || err?.status === 503) {
      return generateDemoExtraction(file.name);
    }
    throw err;
  }
}

export function generateDemoExtraction(filename: string): Promise<GeminiExtractionResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const lower = filename.toLowerCase();
      let category: BillCategoryCode = 'electricity';
      let provider = 'EDP Electricity';
      let amount = 114.5;

      if (lower.includes('water') || lower.includes('agua')) {
        category = 'water';
        provider = 'City Water Supply';
        amount = 48.2;
      } else if (lower.includes('net') || lower.includes('wifi') || lower.includes('vodafone')) {
        category = 'internet';
        provider = 'Vodafone Fiber 1Gbps';
        amount = 39.99;
      } else if (lower.includes('rent') || lower.includes('house')) {
        category = 'rent';
        provider = 'Landlord Monthly Rent';
        amount = 1450.0;
      }

      const today = new Date();
      const dueDate = new Date(today.getTime() + 12 * 86400000).toISOString().split('T')[0];
      const issueDate = today.toISOString().split('T')[0];

      resolve({
        providerName: provider,
        categorySuggestion: category,
        invoiceNumber: `INV-${Math.floor(100000 + Math.random() * 900000)}`,
        totalAmount: amount,
        currency: 'EUR',
        issueDate,
        dueDate,
        confidenceScore: 0.98,
        notes: 'Simulated AI scan (server Gemini key is not configured)',
      });
    }, 800);
  });
}
