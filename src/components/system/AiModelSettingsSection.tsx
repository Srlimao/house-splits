import React, { useState, useEffect, useCallback } from 'react';
import { apiClient, AiSettingsState, AvailableAiModel } from '../../lib/apiClient';
import { Sparkles, RefreshCw, Check, Key, AlertTriangle, Loader2, Search, Cpu } from 'lucide-react';

export const AiModelSettingsSection: React.FC = () => {
  const [settings, setSettings] = useState<AiSettingsState | null>(null);
  const [selectedModel, setSelectedModel] = useState('');
  const [models, setModels] = useState<AvailableAiModel[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');

  const [loadingSettings, setLoadingSettings] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const res = await apiClient.system.getAiSettings();
      setSettings(res);
      setSelectedModel(res.model);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load AI settings');
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setError(null);
    try {
      const res = await apiClient.system.listAiModels();
      setModels(res.models);
      if (res.currentModel) {
        setSelectedModel(res.currentModel);
      }
      showSuccess(`Loaded ${res.models.length} Gemini models from Google AI`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load available models');
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSaveModel = async () => {
    if (!selectedModel.trim()) return;
    setSavingModel(true);
    setError(null);
    try {
      const updated = await apiClient.system.updateAiSettings({ model: selectedModel.trim() });
      setSettings(updated);
      setSelectedModel(updated.model);
      showSuccess(`Active scanner model updated to ${updated.model}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save model');
    } finally {
      setSavingModel(false);
    }
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingKey(true);
    setError(null);
    try {
      const updated = await apiClient.system.updateAiSettings({ apiKey: apiKeyInput.trim() });
      setSettings(updated);
      setApiKeyInput('');
      showSuccess('Server-side Gemini API key saved');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save API key');
    } finally {
      setSavingKey(false);
    }
  };

  const handleClearKeyOverride = async () => {
    setSavingKey(true);
    setError(null);
    try {
      const updated = await apiClient.system.updateAiSettings({ clearApiKeyOverride: true });
      setSettings(updated);
      showSuccess('Reverted to Cloudflare Secret GEMINI_API_KEY');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to clear override');
    } finally {
      setSavingKey(false);
    }
  };

  const filteredModels = models.filter((m) => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return true;
    return m.id.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q);
  });

  const activeModelMeta = models.find((m) => m.id === selectedModel);

  const keySourceLabel =
    settings?.keySource === 'database'
      ? 'Portal Override (D1)'
      : settings?.keySource === 'env'
      ? 'Cloudflare Secret'
      : 'Not Configured';

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Gemini Bill Scanner Model</h3>
              <p className="text-xs text-zinc-400">
                Load models supported by your Gemini API key and choose the active OCR model.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLoadModels}
            disabled={loadingModels || loadingSettings || !settings?.hasApiKey}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-xs transition-colors"
          >
            {loadingModels ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{loadingModels ? 'Loading Models...' : 'Load Available Models'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
            <span className="text-[11px] text-zinc-500 uppercase font-semibold block">Active Model</span>
            <span className="font-mono font-bold text-amber-400 mt-0.5 block">
              {loadingSettings ? 'Loading...' : settings?.model || 'gemini-2.5-flash'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
            <span className="text-[11px] text-zinc-500 uppercase font-semibold block">API Key Source</span>
            <span className={`font-semibold mt-0.5 block ${settings?.hasApiKey ? 'text-emerald-400' : 'text-rose-400'}`}>
              {loadingSettings ? 'Checking...' : keySourceLabel}
            </span>
          </div>
        </div>

        {models.length > 0 ? (
          <div className="space-y-3 pt-1">
            {models.length > 8 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Filter loaded models..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                aria-label="Select Gemini model"
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-100 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {!models.some((m) => m.id === selectedModel) && selectedModel && (
                  <option value={selectedModel}>{selectedModel} (Current)</option>
                )}
                {filteredModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.id})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSaveModel}
                disabled={savingModel || !selectedModel || selectedModel === settings?.model}
                className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 disabled:opacity-40 text-black font-bold text-xs transition-colors"
              >
                {savingModel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Model</span>
              </button>
            </div>

            {activeModelMeta && (
              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800/80 text-xs space-y-1">
                <div className="flex items-center justify-between text-zinc-300 font-semibold">
                  <span>{activeModelMeta.displayName}</span>
                  {activeModelMeta.inputTokenLimit && (
                    <span className="text-[11px] font-mono text-zinc-500">
                      In: {activeModelMeta.inputTokenLimit.toLocaleString()} tokens
                    </span>
                  )}
                </div>
                {activeModelMeta.description && (
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {activeModelMeta.description}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            Click <strong className="text-zinc-300">Load Available Models</strong> to fetch the live list of Gemini models for your API key.
          </p>
        )}
      </div>

      <form onSubmit={handleSaveApiKey} className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-400" />
            <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">Server Gemini API Key Override</h4>
          </div>
          {settings?.keySource === 'database' && (
            <button type="button" onClick={handleClearKeyOverride} disabled={savingKey} className="text-[11px] text-amber-400 hover:underline font-semibold">
              Use Cloudflare Secret Instead
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-400">
          Optional write-only override stored server-side in D1. Keys are never sent back to the browser.
        </p>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Key className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Enter new Gemini API key..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs font-mono text-zinc-200 focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingKey || !apiKeyInput.trim()}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-100 text-xs font-semibold border border-zinc-700 transition-colors"
          >
            {savingKey ? 'Saving...' : 'Save Key'}
          </button>
        </div>
      </form>
    </div>
  );
};
