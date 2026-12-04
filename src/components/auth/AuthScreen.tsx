import React from 'react';
import {
  Key,
  AlertCircle,
  ShieldCheck,
  LogOut,
  ArrowRight,
  Loader2,
  Home,
} from 'lucide-react';
import { useAuthScreenForm } from './useAuthScreenForm';

export const AuthScreen: React.FC = () => {
  const {
    authUser,
    needsHouseholdJoin,
    urlInviteCode,
    inviteCode,
    setInviteCode,
    error,
    loading,
    handleGoogleLogin,
    handleJoinSubmit,
    logout,
  } = useAuthScreenForm();

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="text-center space-y-3 mb-8 relative z-10">
        <div className="inline-flex h-16 w-16 rounded-2xl bg-gradient-to-tr from-brand-600 via-brand-500 to-emerald-400 items-center justify-center shadow-glow text-black">
          <Home className="w-8 h-8 stroke-[2.25]" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            HouseSplits
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-sm mx-auto">
            {urlInviteCode
              ? 'Sign in with Google to join your household with your invite code.'
              : 'Private roommate bill splitting and utility ledger'}
          </p>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-md bg-zinc-900/90 border border-zinc-800 rounded-3xl shadow-2xl p-6 sm:p-8 backdrop-blur-xl space-y-6">
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {!authUser ? (
          <div className="space-y-5">
            <div className="text-center space-y-1">
              <h2 className="text-base font-bold text-white">Sign in to HouseSplits</h2>
              <p className="text-xs text-zinc-400">
                Authenticate securely with your Dunhas Google account.
              </p>
            </div>

            {urlInviteCode && (
              <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs text-brand-300 flex items-center justify-between">
                <span>Invite code detected:</span>
                <span className="font-mono font-bold text-brand-400">{urlInviteCode.toUpperCase()}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 font-bold text-sm shadow-lg flex items-center justify-center gap-3 transition-all hover:scale-[1.01] active:scale-[0.99]"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>
        ) : needsHouseholdJoin ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-950 border border-zinc-800">
              <div className="flex items-center gap-3 min-w-0">
                {authUser.avatarUrl ? (
                  <img
                    src={authUser.avatarUrl}
                    alt={authUser.displayName}
                    className="w-9 h-9 rounded-full object-cover ring-1 ring-zinc-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-brand-500/20 text-brand-400 flex items-center justify-center font-bold text-xs shrink-0">
                    {authUser.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{authUser.displayName}</p>
                  <p className="text-[11px] text-zinc-400 truncate">{authUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Household Invite Code
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="HOUSE-XXXXXXXX"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold text-brand-400 uppercase tracking-wider focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-400 disabled:opacity-50 text-black font-extrabold text-xs shadow-glow flex items-center justify-center gap-2 transition-all"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Joining Household...</span>
                  </>
                ) : (
                  <>
                    <span>Join Household</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <p className="text-[11px] text-zinc-400 leading-relaxed text-center">
              Already have a roommate profile in the house? Ask your house admin to link{' '}
              <span className="text-zinc-200 font-medium">{authUser.email}</span> to your profile
              in Roommates settings.
            </p>
          </div>
        ) : null}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 text-center pt-2 border-t border-zinc-800/60">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-400/80" />
          <span>Protected by Dunhas Auth SSO. Sign in to view household bills.</span>
        </div>
      </div>
    </div>
  );
};
