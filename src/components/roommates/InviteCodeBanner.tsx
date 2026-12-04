import React, { useState } from 'react';
import { Copy, Check, Share2, RefreshCw } from 'lucide-react';

interface InviteCodeBannerProps {
  householdName: string;
  inviteCode?: string;
  isAdmin: boolean;
  onRegenerate: () => void;
}

export const InviteCodeBanner: React.FC<InviteCodeBannerProps> = ({
  householdName,
  inviteCode,
  isAdmin,
  onRegenerate,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const inviteUrl = inviteCode ? `${window.location.origin}/?invite=${inviteCode}` : '';
  const shareText = inviteUrl
    ? `Hey! Join our household "${householdName}" on HouseSplits to track rent, utility bills, and payments: ${inviteUrl}`
    : '';

  const handleCopy = (text: string, setter: (val: boolean) => void) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  return (
    <div className="p-4 rounded-xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 border border-brand-500/20 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-1.5">
          <Share2 className="w-3.5 h-3.5" />
          <span>Roommate Invite Link &amp; Code</span>
        </span>
        {isAdmin && (
          <button
            onClick={onRegenerate}
            className="text-zinc-500 hover:text-zinc-300 text-xs flex items-center gap-1"
            title="Regenerate code"
          >
            <RefreshCw className="w-3 h-3" />
            <span>New Code</span>
          </button>
        )}
      </div>

      <p className="text-xs text-zinc-400">
        Share this invite link so housemates can sign in with Google and join your household.
      </p>

      <div className="flex items-center gap-2">
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono text-zinc-300 truncate">
          {inviteUrl || 'No invite code configured'}
        </div>
        <button
          onClick={() => handleCopy(inviteUrl, setCopiedLink)}
          disabled={!inviteUrl}
          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 text-xs font-semibold transition-colors"
        >
          {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedLink ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <button
        onClick={() => handleCopy(shareText, setCopiedMsg)}
        disabled={!shareText}
        className="w-full py-2 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 disabled:opacity-40 text-brand-400 border border-brand-500/30 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
      >
        {copiedMsg ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
        <span>{copiedMsg ? 'Message Copied!' : 'Copy Group Chat Invite Message'}</span>
      </button>
    </div>
  );
};
