import React, { useState, useEffect } from 'react';
import { useHousehold } from '../../context/HouseholdContext';
import { testDiscordWebhook } from '../../lib/webhooks';
import { PushAndWebhookSettingsSection } from './PushAndWebhookSettingsSection';
import { X, CreditCard } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  isPushNotificationSupported,
  getExistingPushSubscription,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
  sendTestPushNotification,
} from '../../lib/pushNotifications';

interface HouseholdSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HouseholdSettingsModal: React.FC<HouseholdSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { household, updateHousehold, activeProfile, isSystemManager } = useHousehold();
  const isAdmin = activeProfile.role === 'admin' || isSystemManager;

  const [houseName, setHouseName] = useState(household.name || '');
  const [currency, setCurrency] = useState(household.currency || 'EUR');
  const [iban, setIban] = useState(household.adminPaymentInfo?.iban || '');
  const [revolut, setRevolut] = useState(household.adminPaymentInfo?.revolut || '');
  const [bizum, setBizum] = useState(household.adminPaymentInfo?.bizum || '');
  const [notes, setNotes] = useState(household.adminPaymentInfo?.notes || '');

  const [discordUrl, setDiscordUrl] = useState(household.webhookSettings?.discordUrl || '');
  const [webhookTesting, setWebhookTesting] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<'success' | 'error' | null>(null);

  const [isPushSupported] = useState<boolean>(isPushNotificationSupported());
  const [isPushSubscribed, setIsPushSubscribed] = useState<boolean>(false);
  const [pushLoading, setPushLoading] = useState<boolean>(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHouseName(household.name || '');
    setCurrency(household.currency || 'EUR');
    setIban(household.adminPaymentInfo?.iban || '');
    setRevolut(household.adminPaymentInfo?.revolut || '');
    setBizum(household.adminPaymentInfo?.bizum || '');
    setNotes(household.adminPaymentInfo?.notes || '');
    setDiscordUrl(household.webhookSettings?.discordUrl || '');
    setWebhookStatus(null);
  }, [isOpen, household]);

  useEffect(() => {
    if (isOpen && isPushSupported) {
      getExistingPushSubscription().then((sub) => {
        setIsPushSubscribed(Boolean(sub));
      });
    }
  }, [isOpen, isPushSupported]);

  const handleTogglePush = async () => {
    setPushLoading(true);
    setPushStatusMsg(null);
    try {
      if (isPushSubscribed) {
        await unsubscribeFromPushNotifications();
        setIsPushSubscribed(false);
        setPushStatusMsg({ type: 'success', text: 'Push reminders disabled on this device.' });
      } else {
        await subscribeToPushNotifications();
        setIsPushSubscribed(true);
        setPushStatusMsg({
          type: 'success',
          text: 'Active! Reminders will be sent 5 days and 1 day before due dates.',
        });
        confetti({ particleCount: 35, spread: 60 });
      }
    } catch (err: any) {
      setPushStatusMsg({ type: 'error', text: err.message || 'Failed to toggle notifications.' });
    } finally {
      setPushLoading(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushLoading(true);
    setPushStatusMsg(null);
    try {
      await sendTestPushNotification();
      setPushStatusMsg({ type: 'success', text: 'Test notification sent to your device!' });
    } catch (err: any) {
      setPushStatusMsg({ type: 'error', text: err.message || 'Failed to send test notification.' });
    } finally {
      setPushLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleTestWebhook = async () => {
    if (!discordUrl || !isAdmin) return;
    setWebhookTesting(true);
    setWebhookStatus(null);
    const ok = await testDiscordWebhook(household.id, discordUrl);
    setWebhookTesting(false);
    setWebhookStatus(ok ? 'success' : 'error');
  };

  const handleSaveAll = () => {
    if (!isAdmin) {
      onClose();
      return;
    }
    updateHousehold({
      name: houseName,
      currency,
      adminPaymentInfo: { iban, revolut, bizum, notes },
      webhookSettings: { ...household.webhookSettings, discordUrl },
    });

    confetti({ particleCount: 30, spread: 60, origin: { y: 0.7 } });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 overflow-hidden my-8 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <h3 className="text-lg font-bold text-white">
            {isAdmin ? 'House & Notification Settings' : 'Notification Settings'}
          </h3>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isAdmin && (
          <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800 space-y-3">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <CreditCard className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                Admin Payer Bank &amp; Transfer Details
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Roommates will see these transfer details when reimbursing you for paid bills.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">IBAN / Account Number</label>
                <input
                  type="text"
                  value={iban}
                  onChange={(e) => setIban(e.target.value)}
                  placeholder="PT50 0033..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono text-zinc-200 focus:outline-none focus:border-brand-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Revolut Username / Tag</label>
                  <input
                    type="text"
                    value={revolut}
                    onChange={(e) => setRevolut(e.target.value)}
                    placeholder="@your_tag"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Bizum / Mobile Number</label>
                  <input
                    type="text"
                    value={bizum}
                    onChange={(e) => setBizum(e.target.value)}
                    placeholder="+351 912..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Payment Instructions Note</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Include your name and bill month in description"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>
          </div>
        )}

        <PushAndWebhookSettingsSection
          isAdmin={isAdmin}
          isPushSupported={isPushSupported}
          isPushSubscribed={isPushSubscribed}
          pushLoading={pushLoading}
          pushStatusMsg={pushStatusMsg}
          onTogglePush={handleTogglePush}
          onSendTestPush={handleSendTestPush}
          discordUrl={discordUrl}
          onDiscordUrlChange={setDiscordUrl}
          webhookTesting={webhookTesting}
          webhookStatus={webhookStatus}
          onTestWebhook={handleTestWebhook}
        />

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-zinc-400 hover:text-white text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAll}
                className="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-black font-bold text-xs shadow-glow transition-all"
              >
                Save All Settings
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs transition-colors"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
