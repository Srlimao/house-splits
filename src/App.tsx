import React, { useState, useEffect } from 'react';
import { HouseholdProvider, useHousehold } from './context/HouseholdContext';
import { Navbar } from './components/layout/Navbar';
import { MobileNav } from './components/layout/MobileNav';
import { BalanceOverview } from './components/dashboard/BalanceOverview';
import { DueSoonList } from './components/dashboard/DueSoonList';
import { BillList } from './components/bills/BillList';
import { SplitRulesManager } from './components/settings/SplitRulesManager';
import { BillScannerModal } from './components/scanner/BillScannerModal';
import { HouseholdSettingsModal } from './components/settings/HouseholdSettingsModal';
import { PushReminderPromptModal } from './components/settings/PushReminderPromptModal';
import { PaymentInfoModal } from './components/settlement/PaymentInfoModal';
import { RoommateManagerModal } from './components/roommates/RoommateManagerModal';
import { AuthScreen } from './components/auth/AuthScreen';
import { SystemManagerPortal } from './components/system/SystemManagerPortal';
import { SplitsTracker } from './components/settlement/SplitsTracker';
import { RoommateSettlementSummary } from './components/dashboard/RoommateSettlementSummary';
import { DashboardSidebar } from './components/dashboard/DashboardSidebar';
import { Sparkles, SlidersHorizontal, ArrowLeft, Wallet } from 'lucide-react';

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    isAuthLoading,
    isSystemManager,
    activeProfile,
    bills,
    profiles,
    household,
    inspectingHouseholdId,
    setInspectingHouseholdId,
  } = useHousehold();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'bills' | 'splits' | 'rules' | 'settings'>('dashboard');
  const [showSystemPortal, setShowSystemPortal] = useState(false);

  // Modals state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPaymentInfoOpen, setIsPaymentInfoOpen] = useState(false);
  const [isRoommatesOpen, setIsRoommatesOpen] = useState(false);

  useEffect(() => {
    if (!isSystemManager) {
      setShowSystemPortal(false);
    } else if (!currentUser?.householdId && !inspectingHouseholdId) {
      setShowSystemPortal(true);
    }
  }, [isSystemManager, currentUser?.householdId, inspectingHouseholdId]);

  // 1. Loading splash screen while session is being verified
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex flex-col items-center justify-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 via-brand-500 to-emerald-400 flex items-center justify-center text-3xl font-black text-black shadow-glow animate-pulse">
          🏠
        </div>
        <p className="text-xs font-bold text-zinc-500 tracking-widest uppercase">Loading HouseSplits...</p>
      </div>
    );
  }

  // 2. Unauthenticated Gate: Show ONLY the login / join screen
  if (!currentUser) {
    return <AuthScreen />;
  }

  // 3. System Manager Portal: Show system management if user is system manager and portal is open (or no home attached)
  if (isSystemManager && (showSystemPortal || (!currentUser.householdId && !inspectingHouseholdId))) {
    return (
      <SystemManagerPortal
        onInspectHousehold={(hId) => {
          setInspectingHouseholdId(hId);
          setShowSystemPortal(false);
        }}
        canExitPortal={Boolean(currentUser.householdId)}
        onExitPortal={() => {
          setInspectingHouseholdId(null);
          setShowSystemPortal(false);
        }}
      />
    );
  }

  const isAdmin = activeProfile.role === 'admin' || isSystemManager;

  let awaitingConfirmationCount = 0;
  bills.forEach((b) => {
    (b.splits || []).forEach((s) => {
      if (s.status === 'paid_to_admin') awaitingConfirmationCount++;
    });
  });

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col pb-24 sm:pb-12">
      {/* System Manager Inspection Banner */}
      {isSystemManager && inspectingHouseholdId && (
        <div className="bg-amber-950/80 border-b border-amber-500/40 px-4 py-2 flex items-center justify-between text-xs text-amber-200 sticky top-0 z-50 backdrop-blur-md">
          <span className="font-semibold flex items-center gap-1.5">
            <span>⚡ System Manager Preview: Viewing household "{household.name}"</span>
          </span>
          <button
            onClick={() => {
              setInspectingHouseholdId(null);
              setShowSystemPortal(true);
            }}
            className="flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to System Portal</span>
          </button>
        </div>
      )}

      {/* Top Navigation */}
      <Navbar
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenScanner={() => setIsScannerOpen(true)}
        onOpenRoommates={() => setIsRoommatesOpen(true)}
        onOpenSystemPortal={() => setShowSystemPortal(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
        {/* Desktop Tabs Header */}
        <div className="hidden sm:flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'dashboard'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('bills')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'bills'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>Bills & Ledger</span>
              <span className="px-1.5 py-0.5 rounded-full bg-zinc-700 text-[10px]">
                {bills.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('splits')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'splits'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Splits Tracker</span>
              {awaitingConfirmationCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold animate-pulse">
                  {awaitingConfirmationCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('rules')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'rules'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Split Rules</span>
            </button>
          </div>

          {/* Action button in header */}
          {isAdmin && (
            <button
              onClick={() => setIsScannerOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-emerald-500 hover:from-brand-500 hover:to-emerald-400 text-black font-bold text-xs shadow-glow transition-transform hover:scale-[1.02]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Scan Utility Bill</span>
            </button>
          )}
        </div>

        {/* Tab View Routing */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <BalanceOverview
              onOpenPaymentInfo={() => setIsPaymentInfoOpen(true)}
              onOpenScanner={() => setIsScannerOpen(true)}
            />

            <RoommateSettlementSummary
              onOpenSplitsTracker={() => setActiveTab('splits')}
              onOpenPaymentInfo={() => setIsPaymentInfoOpen(true)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <DueSoonList onSelectBill={() => setActiveTab('bills')} />
              </div>

              <DashboardSidebar
                profiles={profiles}
                onOpenRoommates={() => setIsRoommatesOpen(true)}
                onOpenRules={() => setActiveTab('rules')}
              />
            </div>
          </div>
        )}

        {activeTab === 'bills' && (
          <BillList onOpenPaymentInfo={() => setIsPaymentInfoOpen(true)} />
        )}

        {activeTab === 'splits' && (
          <SplitsTracker onOpenPaymentInfo={() => setIsPaymentInfoOpen(true)} />
        )}

        {activeTab === 'rules' && <SplitRulesManager />}

        {activeTab === 'settings' && (
          <div className="max-w-2xl mx-auto">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="w-full py-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 font-bold text-sm hover:border-zinc-700"
            >
              Open Household & API Settings Modal
            </button>
          </div>
        )}

      </main>

      {/* Mobile Bottom Navigation */}
      <MobileNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenScanner={() => setIsScannerOpen(true)}
      />

      {/* Modals */}
      <BillScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
      />

      <HouseholdSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <PaymentInfoModal
        isOpen={isPaymentInfoOpen}
        onClose={() => setIsPaymentInfoOpen(false)}
      />

      <RoommateManagerModal
        isOpen={isRoommatesOpen}
        onClose={() => setIsRoommatesOpen(false)}
      />

      {currentUser.id && <PushReminderPromptModal userId={currentUser.id} />}

    </div>
  );
};

export const App: React.FC = () => {
  return (
    <HouseholdProvider>
      <MainAppContent />
    </HouseholdProvider>
  );
};

export default App;
