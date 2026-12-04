import React, { useState } from 'react';
import { formatCurrency } from '../../lib/splitCalculator';
import { Copy, Check, CreditCard } from 'lucide-react';

interface BillPaymentDetailsBoxProps {
  paymentEntity?: string;
  paymentReference?: string;
  totalAmount: number;
  currency: string;
}

export const BillPaymentDetailsBox: React.FC<BillPaymentDetailsBoxProps> = ({
  paymentEntity,
  paymentReference,
  totalAmount,
  currency,
}) => {
  const [copiedKey, setCopiedKey] = useState<'entity' | 'ref' | 'amount' | 'all' | null>(null);

  const entityClean = (paymentEntity || '').trim();
  const refClean = (paymentReference || '').trim();
  if (!entityClean && !refClean) return null;

  const amountPlain = (Number(totalAmount) || 0).toFixed(2);
  const refDigits = refClean.replace(/\s+/g, '');

  const copyValue = (text: string, key: 'entity' | 'ref' | 'amount' | 'all') => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleCopyAll = () => {
    const parts: string[] = [];
    if (entityClean) parts.push(`Entidade: ${entityClean}`);
    if (refClean) parts.push(`Reference: ${refDigits}`);
    parts.push(`Amount: ${amountPlain} ${currency}`);
    copyValue(parts.join(' | '), 'all');
  };

  return (
    <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          <CreditCard className="w-3.5 h-3.5 text-brand-400" />
          <span>Provider Payment Details</span>
        </span>
        <button
          type="button"
          onClick={handleCopyAll}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold border border-zinc-700/80 transition-colors"
        >
          {copiedKey === 'all' ? (
            <Check className="w-3 h-3 text-emerald-400" />
          ) : (
            <Copy className="w-3 h-3 text-zinc-400" />
          )}
          <span>{copiedKey === 'all' ? 'Copied All' : 'Copy All'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {entityClean && (
          <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-zinc-950/80 border border-zinc-800/80">
            <div className="min-w-0">
              <span className="text-[10px] text-zinc-500 uppercase font-semibold block">Entidade</span>
              <span className="font-mono font-bold text-zinc-100 truncate block">{entityClean}</span>
            </div>
            <button
              type="button"
              onClick={() => copyValue(entityClean, 'entity')}
              aria-label="Copy Entidade"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors shrink-0"
              title="Copy Entidade"
            >
              {copiedKey === 'entity' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}

        {refClean && (
          <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-zinc-950/80 border border-zinc-800/80">
            <div className="min-w-0">
              <span className="text-[10px] text-zinc-500 uppercase font-semibold block">Reference</span>
              <span className="font-mono font-bold text-zinc-100 truncate block">{refClean}</span>
            </div>
            <button
              type="button"
              onClick={() => copyValue(refDigits, 'ref')}
              aria-label="Copy Reference"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors shrink-0"
              title="Copy Reference"
            >
              {copiedKey === 'ref' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-zinc-950/80 border border-zinc-800/80">
          <div className="min-w-0">
            <span className="text-[10px] text-zinc-500 uppercase font-semibold block">Amount</span>
            <span className="font-mono font-bold text-emerald-400 truncate block">
              {formatCurrency(totalAmount, currency)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copyValue(amountPlain, 'amount')}
            aria-label="Copy Amount"
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors shrink-0"
            title="Copy Amount"
          >
            {copiedKey === 'amount' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
