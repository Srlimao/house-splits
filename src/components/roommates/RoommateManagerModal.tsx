import React, { useState, useEffect, useCallback } from 'react';
import { useHousehold } from '../../context/HouseholdContext';
import { apiClient, HubUserAccount } from '../../lib/apiClient';
import { AccountLinkSelector } from './AccountLinkSelector';
import { AddRoommateForm } from './AddRoommateForm';
import { InviteCodeBanner } from './InviteCodeBanner';
import { Users, X, Plus, Trash2, Shield, RefreshCw, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RoommateManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RoommateManagerModal: React.FC<RoommateManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    household,
    profiles,
    activeProfile,
    addProfile,
    linkProfileAccount,
    removeProfile,
    regenerateInviteCode,
    currentUser,
    isSystemManager,
  } = useHousehold();

  const [isAdding, setIsAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [hubUsers, setHubUsers] = useState<HubUserAccount[]>([]);
  const [linkError, setLinkError] = useState<string | null>(null);

  const isAdmin =
    isSystemManager ||
    activeProfile.role === 'admin' ||
    Boolean(
      currentUser &&
        profiles.some(
          (p) =>
            (p.email?.toLowerCase() === currentUser.email?.toLowerCase() ||
              p.id === currentUser.id) &&
            p.role === 'admin'
        )
    );

  const loadHubUsers = useCallback(async () => {
    if (!isAdmin || !isOpen) return;
    try {
      const list = await apiClient.auth.getHubUsers();
      setHubUsers(list);
      setLinkError(null);
    } catch (err: unknown) {
      setLinkError(err instanceof Error ? err.message : 'Unable to load Google accounts');
    }
  }, [isAdmin, isOpen]);

  useEffect(() => {
    loadHubUsers();
  }, [loadHubUsers]);

  if (!isOpen) return null;

  const handleAddRoommate = (name: string, email: string, role: 'member' | 'admin') => {
    const avatarSeeds = [
      '1534528741775-53994a69daeb',
      '1507003211169-0a1dd7228f2d',
      '1494790108377-be9c29b29330',
      '1500648767791-00dcc994a43e',
      '1438761681033-6461ffad8d80',
    ];
    const randomSeed = avatarSeeds[profiles.length % avatarSeeds.length];
    const avatarUrl = `https://images.unsplash.com/photo-${randomSeed}?w=128&auto=format&fit=crop&q=80`;

    addProfile({
      fullName: name,
      email: email || `${name.toLowerCase().replace(/\s+/g, '')}@example.com`,
      role,
      avatarUrl,
      isActive: true,
    });

    setIsAdding(false);
    confetti({ particleCount: 35, spread: 60, origin: { y: 0.7 } });
  };

  const handleLinkAccount = async (profileId: string, authUserId: string | null) => {
    setLinkError(null);
    try {
      await linkProfileAccount(profileId, authUserId);
      await loadHubUsers();
    } catch (err: unknown) {
      setLinkError(err instanceof Error ? err.message : 'Failed to match account');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 overflow-hidden my-8 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-white">Household Roommates</h3>
              <p className="text-xs text-zinc-400">
                Manage members of {household.name} ({profiles.length} people)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <InviteCodeBanner
          householdName={household.name}
          inviteCode={household.inviteCode}
          isAdmin={isAdmin}
          onRegenerate={regenerateInviteCode}
        />

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
              Active Housemates ({profiles.length})
            </span>
            {isAdmin && !isAdding && (
              <button
                onClick={() => setIsAdding(true)}
                className="flex items-center gap-1 text-xs font-bold text-brand-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Roommate</span>
              </button>
            )}
          </div>

          {linkError && (
            <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{linkError}</span>
            </div>
          )}

          {isAdding && (
            <AddRoommateForm onAdd={handleAddRoommate} onCancel={() => setIsAdding(false)} />
          )}

          <div className="space-y-2">
            {profiles.map((p) => {
              const isCurrent =
                p.id === activeProfile.id ||
                Boolean(
                  currentUser &&
                    (p.email?.toLowerCase() === currentUser.email?.toLowerCase() ||
                      p.id === currentUser.id)
                );

              return (
                <div key={p.id} className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img
                          src={p.avatarUrl}
                          alt={p.fullName}
                          className="w-8 h-8 rounded-full object-cover ring-1 ring-zinc-700"
                        />
                        {p.role === 'admin' && (
                          <span className="absolute -bottom-1 -right-1 bg-amber-500 text-black rounded-full p-0.5" title="Admin">
                            <Shield className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-100">{p.fullName}</span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-400 font-semibold text-[10px]">
                              You
                            </span>
                          )}
                        </div>
                        <span className="text-zinc-500 text-[11px] block">{p.email}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 font-medium text-[11px] capitalize">
                        {p.role}
                      </span>
                      {isAdmin && !isCurrent && (
                        <button
                          onClick={async () => {
                            if (window.confirm(`Remove ${p.fullName} from the household?`)) {
                              try {
                                setDeletingId(p.id);
                                await removeProfile(p.id);
                              } finally {
                                setDeletingId(null);
                              }
                            }
                          }}
                          disabled={deletingId === p.id}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
                          title={`Remove ${p.fullName}`}
                        >
                          {deletingId === p.id ? (
                            <RefreshCw className="w-4 h-4 animate-spin text-rose-400" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isAdmin && (
                    <AccountLinkSelector
                      profileId={p.id}
                      currentAuthUserId={p.authUserId}
                      hubUsers={hubUsers}
                      onLink={handleLinkAccount}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-zinc-800">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
