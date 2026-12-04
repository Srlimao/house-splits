import React from 'react';
import { useHousehold } from '../../context/HouseholdContext';
import {
  Sparkles,
  Shield,
  ShieldAlert,
  User,
  Settings as SettingsIcon,
  Users,
  LogOut,
  Home,
} from 'lucide-react';

interface NavbarProps {
  onOpenSettings: () => void;
  onOpenScanner: () => void;
  onOpenRoommates: () => void;
  onOpenSystemPortal?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenSettings,
  onOpenScanner,
  onOpenRoommates,
  onOpenSystemPortal,
}) => {
  const {
    household,
    profiles,
    activeProfile,
    setActiveProfileId,
    currentUser,
    isSystemManager,
    logout,
  } = useHousehold();

  const isAdmin = activeProfile.role === 'admin' || isSystemManager;
  const canSwitchPerspective = currentUser?.role === 'admin' || isSystemManager;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-800/80 bg-[#09090b]/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-brand-600 to-emerald-400 flex items-center justify-center shadow-glow text-black shrink-0">
            <Home className="w-5 h-5 stroke-[2.25]" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-lg text-white tracking-tight truncate">HouseSplits</h1>
            <p className="text-xs text-zinc-400 font-medium truncate">{household.name}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isSystemManager && onOpenSystemPortal && (
            <button
              onClick={onOpenSystemPortal}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
              title="Open Global System Manager Portal"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>System Portal</span>
            </button>
          )}

          {isAdmin && (
            <button
              onClick={onOpenScanner}
              className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 text-black font-semibold text-xs transition-all shadow-glow hover:scale-[1.02] active:scale-[0.98]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Scan Bill</span>
            </button>
          )}

          <div className="flex items-center gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
            <div className="relative">
              {activeProfile.avatarUrl ? (
                <img
                  src={activeProfile.avatarUrl}
                  alt={activeProfile.fullName}
                  className="w-7 h-7 rounded-full object-cover ring-1 ring-zinc-700"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-300">
                  <User className="w-4 h-4" />
                </div>
              )}
              {isAdmin && (
                <span className="absolute -bottom-1 -right-1 bg-amber-500 text-black rounded-full p-0.5" title="House Admin">
                  <Shield className="w-2.5 h-2.5" />
                </span>
              )}
            </div>

            <div className="text-left">
              <span className="block text-[10px] text-zinc-400 uppercase font-semibold leading-none">
                {canSwitchPerspective ? 'Viewing as:' : 'Logged in as:'}
              </span>
              {canSwitchPerspective ? (
                <select
                  value={activeProfile.id}
                  onChange={(e) => setActiveProfileId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-zinc-200 focus:outline-none cursor-pointer pr-1 max-w-[140px]"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id} className="bg-zinc-900 text-zinc-200">
                      {p.fullName} {p.role === 'admin' ? '(Admin)' : '(Roommate)'}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-semibold text-zinc-200 block truncate max-w-[130px]">
                  {activeProfile.fullName}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={onOpenRoommates}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/60 border border-transparent hover:border-zinc-700/60 transition-colors relative"
            title="Manage Roommates & Invite Code"
            aria-label="Manage Roommates & Invite Code"
          >
            <Users className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 bg-brand-500 text-black text-[9px] font-black rounded-full w-4 h-4 flex items-center justify-center">
              {profiles.length}
            </span>
          </button>

          <button
            onClick={onOpenSettings}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/60 border border-transparent hover:border-zinc-700/60 transition-colors"
            title="Settings & Notifications"
            aria-label="Settings & Notifications"
          >
            <SettingsIcon className="w-5 h-5" />
          </button>

          <button
            onClick={() => logout()}
            className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-rose-950/30 border border-transparent hover:border-rose-500/30 transition-colors"
            title={currentUser?.email ? `Logged in as ${currentUser.email}. Click to log out.` : 'Log Out'}
            aria-label="Log Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
