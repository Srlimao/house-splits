import { Bill, BillCategory } from '../../types';
import { formatCurrency } from '../../lib/splitCalculator';
import { apiFetch } from '../../lib/apiClient';

export function isSafeDocumentUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/api/files/') && !url.includes('..')) return true;
  if (/^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return true;
  }
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function downloadBillDocument(
  bill: Bill,
  fileName: string,
  documentUrl?: string,
  category?: BillCategory
): Promise<void> {
  if (documentUrl) {
    try {
      if (documentUrl.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = documentUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        const response = await apiFetch(documentUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}: Failed to fetch file`);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      }
    } catch (err) {
      console.warn('Direct blob download failed, falling back to link download:', err);
      const link = document.createElement('a');
      link.href = documentUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    return;
  }

  const content = `=====================================================
HOUSESPLITS - OFFICIAL BILL RECEIPT
=====================================================
Provider:       ${bill.providerName}
Category:       ${category?.name || 'Utility'}
Invoice Ref:    ${bill.invoiceNumber || 'N/A'}
Total Amount:   ${formatCurrency(bill.totalAmount, bill.currency)}
Due Date:       ${bill.dueDate}
Issue Date:     ${bill.issueDate || 'N/A'}
Paid by Admin:  ${bill.paidToProvider ? 'YES' : 'PENDING'}

ROOMMATE SPLITS:
${bill.splits.map((s) => `- ${s.profileId}: ${s.percentage}% (${formatCurrency(s.amountDue, bill.currency)}) - Status: ${s.status}`).join('\n')}
=====================================================`;

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName.replace(/\.[^/.]+$/, '')}_receipt.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
