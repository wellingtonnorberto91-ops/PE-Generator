import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_FALLBACK_CHAIN,
  DEFAULT_PRIMARY_MODEL,
  filterAndRankGeminiModels,
  generateCriteriaWithMethodology,
  generateWithEvergreenAI,
  isLegacyGeminiModelId,
  migrateLegacyAISettings,
  scoreGeminiModelId,
  type DiscoveredGeminiModel,
} from './gemini';

const authMockState = {
  hasValidConfig: false,
  getIdToken: vi.fn<() => Promise<string>>(),
};

vi.mock('../../firebase/config', () => ({
  get auth() {
    return authMockState.hasValidConfig
      ? {
          currentUser: {
            uid: 'admin-uid',
            email: 'wellington.norberto91@gmail.com',
            getIdToken: authMockState.getIdToken,
          },
        }
      : { currentUser: null };
  },
  db: null,
  get hasValidConfig() {
    return authMockState.hasValidConfig;
  },
  isFirestoreReady: () => false,
  isSuperAdminEmail: (email?: string | null) =>
    (email || '').toLowerCase() === 'wellington.norberto91@gmail.com',
}));

describe('Sentry AI Evergreen Engine', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    authMockState.hasValidConfig = false;
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Evergreen Model Discovery & Ranking', () => {
    it('selects and ranks the newest Gemini 4 / 3.8 / 3.6 / 3.5 models for default high-speed profile', () => {
      const catalog: DiscoveredGeminiModel[] = [
        { id: 'gemini-3.5-flash-lite', displayName: '3.5 Lite', version: '3.5', description: '' },
        { id: 'gemini-3.8-flash', displayName: '3.8 Flash', version: '3.8', description: '' },
        { id: 'gemini-4-neon', displayName: '4 Neon', version: '4.0', description: '' },
        { id: 'gemini-3.6-flash', displayName: '3.6 Flash', version: '3.6', description: '' },
        { id: 'gemini-4-hydrogen', displayName: '4 Hydrogen', version: '4.0', description: '' },
      ];

      const ranked = filterAndRankGeminiModels(catalog, 'default');
      expect(ranked.map((m) => m.id)).toEqual([
        'gemini-4-hydrogen',
        'gemini-3.8-flash',
        'gemini-4-neon',
        'gemini-3.6-flash',
        'gemini-3.5-flash-lite',
      ]);
      expect(DEFAULT_PRIMARY_MODEL).toBe('gemini-4-hydrogen');
      expect(DEFAULT_FALLBACK_CHAIN).toEqual([
        'gemini-4-hydrogen',
        'gemini-3.8-flash',
        'gemini-4-neon',
        'gemini-3.6-flash',
        'gemini-3.5-flash-lite',
      ]);
    });

    it('ranks reasoning models first for complex pedagogical reasoning profile', () => {
      const catalog: DiscoveredGeminiModel[] = [
        { id: 'gemini-4-hydrogen', displayName: '4 Hydrogen', version: '4.0', description: '' },
        { id: 'gemini-3.1-pro-preview', displayName: '3.1 Pro', version: '3.1', description: '' },
        { id: 'gemini-4-carbon', displayName: '4 Carbon', version: '4.0', description: '' },
        { id: 'gemini-4-neon', displayName: '4 Neon', version: '4.0', description: '' },
      ];

      const ranked = filterAndRankGeminiModels(catalog, 'reasoning');
      expect(ranked.map((m) => m.id)).toEqual([
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-3.1-pro-preview',
        'gemini-4-hydrogen',
      ]);
    });

    it('discards deprecated legacy generations and incompatible live/tts/transcribe/image models', () => {
      const legacy25 = ['gemini', '2.5', 'flash'].join('-');
      const legacy20 = ['gemini', '2.0', 'flash'].join('-');
      const legacy15 = ['gemini', '1.5', 'pro'].join('-');

      const mixedCatalog: DiscoveredGeminiModel[] = [
        { id: legacy25, displayName: 'Legacy 2.5', version: '2.5', description: '' },
        { id: legacy20, displayName: 'Legacy 2.0', version: '2.0', description: '' },
        { id: legacy15, displayName: 'Legacy 1.5', version: '1.5', description: '' },
        { id: 'gemini-4-live', displayName: 'Live WS', version: '4.0', description: '' },
        { id: 'gemini-4-tts', displayName: 'TTS', version: '4.0', description: '' },
        { id: 'gemini-3.8-transcribe', displayName: 'Transcribe', version: '3.8', description: '' },
        { id: 'gemini-4-image', displayName: 'Image Gen', version: '4.0', description: '' },
        { id: 'gemini-3.8-flash-deprecated', displayName: 'Old', version: '3.8', description: 'Deprecated model' },
        { id: 'gemini-3.8-flash', displayName: '3.8 Flash', version: '3.8', description: 'Active model' },
      ];

      expect(isLegacyGeminiModelId(legacy25)).toBe(true);
      expect(isLegacyGeminiModelId(legacy20)).toBe(true);
      expect(scoreGeminiModelId('gemini-4-live')).toBeLessThan(0);
      expect(scoreGeminiModelId('gemini-4-tts')).toBeLessThan(0);

      const ranked = filterAndRankGeminiModels(mixedCatalog, 'default');
      expect(ranked.map((m) => m.id)).toEqual(['gemini-3.8-flash']);
    });
  });

  describe('Auto-Migration of Legacy Firestore Settings', () => {
    it('transparently migrates saved legacy model IDs to the newest Evergreen model', () => {
      const legacyId = ['gemini', '2.5', 'flash'].join('-');
      const legacyPro = ['gemini', '2.5', 'pro'].join('-');

      const { settings, migrated } = migrateLegacyAISettings(
        {
          selectionMode: 'auto_latest',
          preferredModel: legacyId,
          activeModel: legacyPro,
          discoveredModels: [legacyId, 'gemini-3.8-flash'],
        },
        'gemini-4-hydrogen'
      );

      expect(migrated).toBe(true);
      expect(settings.preferredModel).toBe('gemini-4-hydrogen');
      expect(settings.activeModel).toBe('gemini-4-hydrogen');
      expect(settings.discoveredModels).toEqual(['gemini-3.8-flash']);
    });
  });

  describe('Evergreen Fallback Chain on 404 / 429', () => {
    it('advances through the Evergreen chain when models return HTTP 404 or 429', async () => {
      authMockState.hasValidConfig = true;
      authMockState.getIdToken.mockResolvedValue('mock-firebase-token');

      const attemptedFirstModels: string[] = [];
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/ai/models')) {
          return new Response(
            JSON.stringify({
              models: DEFAULT_FALLBACK_CHAIN.map((id) => ({
                id,
                displayName: id,
                version: 'evergreen',
                description: '',
              })),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const payload = JSON.parse(String(init?.body || '{}')) as { models?: string[] };
        const primary = payload.models?.[0] || '';
        attemptedFirstModels.push(primary);

        if (primary === 'gemini-4-hydrogen') {
          return new Response(JSON.stringify({ error: 'Model not found' }), { status: 404 });
        }
        if (primary === 'gemini-3.8-flash') {
          return new Response(JSON.stringify({ error: 'Quota exceeded' }), { status: 429 });
        }

        return new Response(
          JSON.stringify({ text: 'Resposta Evergreen OK', modelUsed: primary }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      globalThis.fetch = fetchMock as typeof globalThis.fetch;

      const result = await generateWithEvergreenAI({
        contents: 'Teste de resiliência Evergreen',
        skipLiveContext: true,
      });

      expect(attemptedFirstModels).toEqual([
        'gemini-4-hydrogen',
        'gemini-3.8-flash',
        'gemini-4-neon',
      ]);
      expect(result).toEqual({
        text: 'Resposta Evergreen OK',
        modelUsed: 'gemini-4-neon',
      });
    });
  });

  describe('generateCriteriaWithMethodology', () => {
    it('returns generated criteria matching capabilities length', async () => {
      const capabilities = ['Capacidade A', 'Capacidade B'];

      const result = await generateCriteriaWithMethodology(null, capabilities);

      expect(result).toHaveLength(2);
      expect(result[0]).toContain('capacidade A');
    });

    it('handles null file gracefully and generates standard professional criteria', async () => {
      const capabilities = ['Capacidade X', 'Capacidade Y'];

      const result = await generateCriteriaWithMethodology(null, capabilities);
      expect(result).toHaveLength(2);
    });
  });
});
