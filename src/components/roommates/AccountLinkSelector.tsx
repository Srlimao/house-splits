import React, { useState } from 'react';
import { HubUserAccount } from '../../lib/apiClient';
import { Link2, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

interface AccountLinkSelectorProps {
  profileId: string;
  currentAuthUserId?: string | null;
  hubUsers: HubUserAccount[];
  onLink: (profileId: string, authUserId: string | null) => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}

export const AccountLinkSelector: React.FC<AccountLinkSelectorProps> = ({
  profileId,
  currentAuthUserId,
  hubUsers,
  onLink,
  disabled = false,
  compact = false,
}) => {
  const [saving, setSaving] = useState(false);

  const linkedAccount = currentAuthUserId
    ? hubUsers.find((u) => u.id === currentAuthUserId)
    : undefined;

  const handleChange = async (nextVal: string) => {
    const nextAuthId = nextVal === '' ? null : nextVal;
    if (nextAuthId === (currentAuthUserId || null)) return;
    setSaving(true);
    try {
      await onLink(profileId, nextAuthId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'mt-2 pt-2 border-t border-zinc-800/70'}`}>
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
          currentAuthUserId
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
        }`}
      >
        {currentAuthUserId ? (
          <>
            <CheckCircle2 className="w-3 h-3" />
            <span>{linkedAccount ? linkedAccount.email : 'Linked'}</span>
          </>
        ) : (
          <>
            <AlertCircle className="w-3 h-3" />
            <span>Unlinked</span>
          </>
        )}
      </span>

      <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
        <Link2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        <select
          value={currentAuthUserId || ''}
          disabled={disabled || saving}
          onChange={(e) => handleChange(e.target.value)}
          aria-label="Match Dunhas Auth account"
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-brand-500 cursor-pointer disabled:opacity-50"
        >
          <option value="">-- Not linked to Google account --</option>
          {hubUsers.map((u) => {
            const takenByOther = Boolean(
              u.linkedElsewhere || (u.linkedProfileId && u.linkedProfileId !== profileId)
            );
            const suffix = u.linkedElsewhere
              ? ' (Linked in another household)'
              : u.linkedProfileId && u.linkedProfileId !== profileId
              ? ` (Linked to ${u.linkedProfileName || 'another member'})`
              : '';

            return (
              <option key={u.id} value={u.id} disabled={takenByOther}>
                {u.displayName} ({u.email}){suffix}
              </option>
            );
          })}
        </select>
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400 shrink-0" />}
      </div>
    </div>
  );
};
