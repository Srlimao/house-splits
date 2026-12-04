import React, { useState, useEffect } from 'react';
import { useHousehold } from '../../context/HouseholdContext';
import { joinHouseholdWithCode, startGoogleSignIn } from '../../lib/authService';
import confetti from 'canvas-confetti';

export function useAuthScreenForm() {
  const { authUser, needsHouseholdJoin, refreshSession, logout } = useHousehold();

  const urlInviteCode = new URLSearchParams(window.location.search).get('invite') || '';
  const [inviteCode, setInviteCode] = useState(urlInviteCode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (urlInviteCode) {
      setInviteCode(urlInviteCode);
    }
  }, [urlInviteCode]);

  const handleGoogleLogin = () => {
    setError(null);
    startGoogleSignIn(urlInviteCode || undefined);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = inviteCode.trim().toUpperCase();
    if (!cleanCode) {
      setError('Please enter the invite code provided by your house admin.');
      return;
    }

    setLoading(true);
    try {
      await joinHouseholdWithCode(cleanCode);
      if (window.location.search.includes('invite=')) {
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
      }
      await refreshSession();
      try {
        confetti({ particleCount: 55, spread: 70, origin: { y: 0.6 } });
      } catch {
        // ignore animation error
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not join household';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return {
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
  };
}
