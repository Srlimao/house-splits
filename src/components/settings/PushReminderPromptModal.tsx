import React, { useEffect, useState } from 'react';
import { BellRing, X, Check, AlertCircle, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  getExistingPushSubscription,
  isPushNotificationSupported,
  subscribeToPushNotifications,
} from '../../lib/pushNotifications';

interface PushReminderPromptModalProps {
  userId: string;
}

const PROMPT_KEY_PREFIX = 'housesplits_push_prompt_seen_';

function markPromptSeen(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // ignore storage errors
  }
}

export const PushReminderPromptModal: React.FC<PushReminderPromptModalProps> = ({ userId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storageKey = `${PROMPT_KEY_PREFIX}${userId}`;

  useEffect(() => {
    if (!userId || !isPushNotificationSupported()) return;
    if (Notification.permission === 'denied') return;

    try {
      if (localStorage.getItem(storageKey) === '1') return;
    } catch {
      return;
    }

    let cancelled = false;
    let timerId: number | undefined;

    getExistingPushSubscription().then((sub) => {
      if (cancelled) return;
      if (sub) {
        markPromptSeen(storageKey);
        return;
      }
      timerId = window.setTimeout(() => {
        if (!cancelled) setIsOpen(true);
      }, 800);
    });

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [userId, storageKey]);

  const handleDismiss = () => {
    markPromptSeen(storageKey);
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, storageKey]);

  const handleEnable = async () => {
    setLoading(true);
    setError(null);
    try {
      await subscribeToPushNotifications();
      markPromptSeen(storageKey);
      try {
        confetti({ particleCount: 35, spread: 60, origin: { y: 0.7 } });
      } catch {
        // ignore animation error
      }
      setIsOpen(false);
    } catch (err: unknown) {
      if (Notification.permission === 'denied') {
        markPromptSeen(storageKey);
      }
      setError(err instanceof Error ? err.message : 'Could not enable push reminders.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-prompt-title"
    >
      <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20 shrink-0">
              <BellRing className="w-5 h-5" />
            </span>
            <div>
              <h3 id="push-prompt-title" className="text-base font-bold text-white">
                Turn On Bill Reminders?
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Never miss a household due date on this device.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close reminder prompt"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed bg-zinc-950/70 border border-zinc-800 rounded-xl p-3.5">
          HouseSplits can send push reminders <strong className="text-white">5 days</strong> and{' '}
          <strong className="text-white">1 day</strong> before any unpaid utility or rent split is
          due. You can change this anytime in Settings.
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white text-xs font-semibold"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleEnable}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 disabled:opacity-50 text-black font-bold text-xs shadow-glow transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{loading ? 'Enabling...' : 'Enable Reminders'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
