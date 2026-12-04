import { apiClient, AuthSessionResponse } from './apiClient';
import { loginWithDunhasGoogle, logoutFromDunhasHub } from './dunhasAuthClient';

export const startGoogleSignIn = (inviteCode?: string): void => {
  loginWithDunhasGoogle(inviteCode);
};

export const joinHouseholdWithCode = async (inviteCode: string) => {
  return apiClient.auth.joinHousehold(inviteCode);
};

export const getAuthSession = async (): Promise<AuthSessionResponse> => {
  return apiClient.auth.getSession();
};

export const signOutUser = async (): Promise<void> => {
  await Promise.all([apiClient.auth.logout(), logoutFromDunhasHub()]);
};
