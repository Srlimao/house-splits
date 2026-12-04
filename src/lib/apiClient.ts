import { getAuthHeaders } from './dunhasAuthClient';
import { encodeFileToSafeDataUrl } from './fileEncodingHelpers';
import { GeminiExtractionResult } from '../types';
import type {
  AiSettingsState,
  AuthSessionResponse,
  AvailableAiModel,
  HubUserAccount,
  UploadFileResult,
  UserSession,
} from './apiTypes';

export type {
  AiSettingsState,
  AuthSessionResponse,
  AvailableAiModel,
  DunhasHubSessionUser,
  HubUserAccount,
  UploadFileResult,
  UserSession,
} from './apiTypes';

export function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const authHeaders = getAuthHeaders();
  Object.entries(authHeaders).forEach(([k, v]) => {
    if (!headers.has(k)) headers.set(k, v);
  });

  return fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

export const apiClient = {
  auth: {
    async getSession(): Promise<AuthSessionResponse> {
      try {
        const res = await apiFetch('/api/auth/session');
        if (!res.ok) return { authUser: null, user: null, needsHouseholdJoin: false };
        const data = (await res.json()) as Partial<AuthSessionResponse>;
        return {
          authUser: data.authUser || null,
          user: data.user || null,
          needsHouseholdJoin: Boolean(data.needsHouseholdJoin),
        };
      } catch {
        return { authUser: null, user: null, needsHouseholdJoin: false };
      }
    },

    async joinHousehold(inviteCode: string): Promise<{ user: UserSession; householdName: string }> {
      const res = await apiFetch('/api/auth/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to join household');
      return data;
    },

    async getHubUsers(): Promise<HubUserAccount[]> {
      const res = await apiFetch('/api/auth/hub-users');
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load Dunhas Auth accounts'));
      return res.json();
    },

    async logout(): Promise<void> {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
    },
  },

  households: {
    async getAll(): Promise<any[]> {
      const res = await apiFetch('/api/households');
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load households'));
      return res.json();
    },

    async create(data: { name: string; currency?: string; invite_code?: string }): Promise<any> {
      const res = await apiFetch('/api/households', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to create household');
      return resData;
    },

    async update(id: string, updates: any): Promise<void> {
      const res = await apiFetch(`/api/households/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to update household'));
    },

    async delete(id: string): Promise<void> {
      const res = await apiFetch(`/api/households/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to delete household'));
    },
  },

  categories: {
    async getAll(householdId?: string): Promise<any[]> {
      const url = householdId
        ? `/api/categories?household_id=${encodeURIComponent(householdId)}`
        : '/api/categories';
      const res = await apiFetch(url);
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load categories'));
      return res.json();
    },
  },

  profiles: {
    async getAll(householdId?: string): Promise<any[]> {
      const url = householdId
        ? `/api/profiles?household_id=${encodeURIComponent(householdId)}`
        : '/api/profiles';
      const res = await apiFetch(url);
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load profiles'));
      return res.json();
    },

    async create(data: any): Promise<any> {
      const res = await apiFetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create profile'));
      return res.json();
    },

    async update(id: string, updates: any): Promise<void> {
      const res = await apiFetch(`/api/profiles/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to update profile'));
    },

    async delete(id: string): Promise<void> {
      const res = await apiFetch(`/api/profiles/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to delete profile'));
    },
  },

  bills: {
    async getAll(householdId?: string): Promise<any[]> {
      const url = householdId
        ? `/api/bills?household_id=${encodeURIComponent(householdId)}`
        : '/api/bills';
      const res = await apiFetch(url);
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load bills'));
      return res.json();
    },

    async create(bill: any): Promise<any> {
      const res = await apiFetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bill),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create bill');
      return data;
    },

    async update(id: string, updates: any): Promise<void> {
      const res = await apiFetch(`/api/bills/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to update bill'));
    },

    async delete(id: string): Promise<void> {
      const res = await apiFetch(`/api/bills/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to delete bill'));
    },

    async scan(
      base64Data: string,
      mimeType: string
    ): Promise<GeminiExtractionResult & { unconfigured?: boolean }> {
      const res = await apiFetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64Data, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) {
        const err = new Error(data.error || 'Bill scan failed') as Error & {
          status?: number;
          unconfigured?: boolean;
        };
        err.status = res.status;
        err.unconfigured = Boolean(data.unconfigured);
        throw err;
      }
      return data;
    },
  },

  webhooks: {
    async test(householdId: string, discordUrl: string): Promise<void> {
      const res = await apiFetch('/api/webhooks/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ householdId, discordUrl }),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Webhook test failed'));
    },
  },

  system: {
    async getAiSettings(): Promise<AiSettingsState> {
      const res = await apiFetch('/api/system/ai-settings');
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load AI settings'));
      return res.json();
    },

    async updateAiSettings(payload: {
      model?: string;
      apiKey?: string;
      clearApiKeyOverride?: boolean;
    }): Promise<AiSettingsState> {
      const res = await apiFetch('/api/system/ai-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to save AI settings'));
      return res.json();
    },

    async listAiModels(): Promise<{ models: AvailableAiModel[]; currentModel: string }> {
      const res = await apiFetch('/api/system/ai-models');
      if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to load available models'));
      return res.json();
    },
  },

  async uploadFile(file: File): Promise<UploadFileResult> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch('/api/upload', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data.url) {
          return {
            url: data.url,
            key: data.key || file.name,
            fileName: data.fileName || file.name,
            fileType: data.fileType || file.type || 'application/octet-stream',
          };
        }
      }
    } catch {
      // Continue to D1 Data URL fallback
    }

    const encoded = await encodeFileToSafeDataUrl(file);
    return {
      url: encoded.url,
      key: file.name,
      fileName: file.name,
      fileType: encoded.fileType,
    };
  },
};
