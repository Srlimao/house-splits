import { useState, useEffect, useCallback } from 'react';
import { Profile, UserRole } from '../types';
import { getAuthSession, signOutUser } from '../lib/authService';
import { captureAuthTokenFromHash } from '../lib/dunhasAuthClient';
import { DunhasHubSessionUser, UserSession } from '../lib/apiClient';
import { DEFAULT_AVATAR_URL } from './householdStorageAndNormalizers';

export interface AuthUser {
  id: string;
  email: string;
  role?: string;
  isSystemManager?: boolean;
  householdId?: string | null;
  fullName?: string;
  avatarUrl?: string;
  authUserId?: string | null;
}

function mapSessionUser(sessionUser: UserSession): AuthUser {
  const isSys = Boolean(sessionUser.isSystemManager || sessionUser.role === 'system_manager');
  return {
    id: sessionUser.id,
    email: sessionUser.email || '',
    role: sessionUser.role,
    isSystemManager: isSys,
    householdId: sessionUser.householdId ?? null,
    fullName: sessionUser.fullName,
    avatarUrl: sessionUser.avatarUrl,
    authUserId: sessionUser.authUserId ?? null,
  };
}

const EMPTY_MEMBER_PROFILE: Profile = {
  id: '',
  householdId: '',
  fullName: 'Roommate',
  email: '',
  role: 'member',
  isSystemManager: false,
  avatarUrl: DEFAULT_AVATAR_URL,
  isActive: true,
};

export function useAuthSessionState(profiles: Profile[], householdId: string) {
  const [activeProfileId, setActiveProfileId] = useState<string>('');
  const [authUser, setAuthUser] = useState<DunhasHubSessionUser | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [needsHouseholdJoin, setNeedsHouseholdJoin] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);

  const refreshSession = useCallback(async () => {
    try {
      const session = await getAuthSession();
      setAuthUser(session.authUser || null);
      setNeedsHouseholdJoin(Boolean(session.needsHouseholdJoin));
      if (session.user) {
        setCurrentUser(mapSessionUser(session.user));
      } else {
        setCurrentUser(null);
      }
    } catch {
      setAuthUser(null);
      setCurrentUser(null);
      setNeedsHouseholdJoin(false);
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    captureAuthTokenFromHash();
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (!currentUser) return;

    const match = profiles.find(
      (p) =>
        p.id === currentUser.id ||
        (currentUser.email && p.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    const isValidSelection = profiles.some((p) => p.id === activeProfileId);

    if (currentUser.role === 'admin' || currentUser.isSystemManager) {
      if (!isValidSelection && match) {
        setActiveProfileId(match.id);
      } else if (!isValidSelection && currentUser.id) {
        setActiveProfileId(currentUser.id);
      }
    } else if (match && activeProfileId !== match.id) {
      setActiveProfileId(match.id);
    } else if (!match && currentUser.id && activeProfileId !== currentUser.id) {
      setActiveProfileId(currentUser.id);
    }
  }, [currentUser, profiles, activeProfileId]);

  const isSystemManager = Boolean(currentUser?.isSystemManager);

  const managerProfile: Profile = {
    id: currentUser?.id || 'sys-manager',
    householdId: '',
    fullName: currentUser?.fullName || 'System Manager',
    email: currentUser?.email || '',
    role: 'system_manager',
    isSystemManager: true,
    avatarUrl: currentUser?.avatarUrl || DEFAULT_AVATAR_URL,
    isActive: true,
  };

  const currentUserFallbackProfile: Profile | null = currentUser
    ? {
        id: currentUser.id,
        householdId: currentUser.householdId || householdId,
        authUserId: currentUser.authUserId ?? null,
        fullName: currentUser.fullName || currentUser.email.split('@')[0],
        email: currentUser.email,
        role: (currentUser.role as UserRole) || 'member',
        isSystemManager,
        avatarUrl: currentUser.avatarUrl || DEFAULT_AVATAR_URL,
        isActive: true,
      }
    : null;

  const userMatchedProfile = currentUser
    ? profiles.find(
        (p) =>
          p.id === currentUser.id ||
          (currentUser.email && p.email.toLowerCase() === currentUser.email.toLowerCase())
      )
    : undefined;

  const selectedProfile = profiles.find((p) => p.id === activeProfileId);

  const activeProfile: Profile = isSystemManager
    ? selectedProfile || userMatchedProfile || currentUserFallbackProfile || managerProfile
    : currentUser?.role === 'admin'
    ? selectedProfile || userMatchedProfile || currentUserFallbackProfile || EMPTY_MEMBER_PROFILE
    : userMatchedProfile || currentUserFallbackProfile || EMPTY_MEMBER_PROFILE;

  const logout = async () => {
    await signOutUser();
    setAuthUser(null);
    setCurrentUser(null);
    setNeedsHouseholdJoin(false);
    setActiveProfileId('');
  };

  return {
    authUser,
    currentUser,
    needsHouseholdJoin,
    isAuthLoading,
    isSystemManager,
    activeProfile,
    setActiveProfileId,
    refreshSession,
    logout,
  };
}
