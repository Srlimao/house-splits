export interface DunhasHubSessionUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  role: string;
  status: string;
}

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'member' | 'system_manager';
  isSystemManager: boolean;
  householdId?: string | null;
  avatarUrl?: string;
  authUserId?: string | null;
}

export interface AuthSessionResponse {
  authUser: DunhasHubSessionUser | null;
  user: UserSession | null;
  needsHouseholdJoin: boolean;
}

export interface HubUserAccount {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  role: string;
  status: string;
  linkedProfileId: string | null;
  linkedProfileName: string | null;
  linkedHouseholdId: string | null;
  linkedElsewhere: boolean;
}

export interface UploadFileResult {
  url: string;
  key: string;
  fileName: string;
  fileType: string;
}

export interface AiSettingsState {
  model: string;
  hasApiKey: boolean;
  keySource: 'database' | 'env' | 'none';
}

export interface AvailableAiModel {
  id: string;
  displayName: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
}
