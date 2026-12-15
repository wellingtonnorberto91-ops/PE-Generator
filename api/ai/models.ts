import { jsonResponse, verifyFirebaseBearerToken } from './_auth.ts';

export type ModelProfile = 'default' | 'reasoning';

interface RawGoogleModel {
  name?: string;
  displayName?: string;
  version?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

const LEGACY_GENERATION_PATTERN = /^gemini-(?:1(?:\.\d+)?|2(?:\.\d+)?)(?:-|$)/i;
const LEGACY_ALIAS_PATTERN = /^gemini-(?:flash|pro)-latest$/i;
const DEPRECATED_TEXT_PATTERN = /\b(?:deprecated|discontinued|sunset|legacy)\b/i;

const INCOMPATIBLE_FRAGMENTS = [
  'embedding',
  'imagen',
  'veo',
  'aqa',
  'tts',
  'audio',
  'live',
  'transcribe',
  'image',
  'robotics',
  'computer-use',
];

const DEFAULT_PROFILE_PRIORITY: Record<string, number> = {
  'gemini-4-hydrogen': 4950,
  'gemini-3.8-flash': 4850,
  'gemini-4-neon': 4750,
  'gemini-3.6-flash': 4650,
  'gemini-3.5-flash-lite': 4550,
  'gemini-4-carbon': 4450,
  'gemini-3.1-pro-preview': 4350,
};

const REASONING_PROFILE_PRIORITY: Record<string, number> = {
  'gemini-4-neon': 4950,
  'gemini-4-carbon': 4850,
  'gemini-3.1-pro-preview': 4750,
  'gemini-4-hydrogen': 4650,
  'gemini-3.8-flash': 4550,
  'gemini-3.6-flash': 4450,
  'gemini-3.5-flash-lite': 4350,
};

export function isLegacyOrDeprecatedModel(id: string, description = ''): boolean {
  const clean = id.replace(/^models\//, '').trim().toLowerCase();
  if (!clean) return true;
  if (LEGACY_GENERATION_PATTERN.test(clean) || LEGACY_ALIAS_PATTERN.test(clean)) {
    return true;
  }
  if (description && DEPRECATED_TEXT_PATTERN.test(description)) {
    return true;
  }
  return false;
}

export function scoreEvergreenModelId(
  id: string,
  profile: ModelProfile = 'default',
  description = ''
): number {
  const clean = id.replace(/^models\//, '').trim().toLowerCase();
  if (!clean.startsWith('gemini-')) return -1000;
  if (isLegacyOrDeprecatedModel(clean, description)) return -1000;
  if (INCOMPATIBLE_FRAGMENTS.some((frag) => clean.includes(frag))) {
    return -1000;
  }

  const priorityMap =
    profile === 'reasoning' ? REASONING_PROFILE_PRIORITY : DEFAULT_PROFILE_PRIORITY;
  if (clean in priorityMap) {
    return priorityMap[clean];
  }

  const verMatch = clean.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (!verMatch) return -1000;

  const major = parseInt(verMatch[1], 10);
  const minor = verMatch[2] ? parseInt(verMatch[2], 10) : 0;
  if (major < 3) return -1000;

  let score = major * 1000 + minor * 100;

  if (profile === 'reasoning') {
    if (clean.includes('neon') || clean.includes('carbon') || clean.includes('pro')) score += 60;
    else if (clean.includes('hydrogen') || clean.includes('flash')) score += 35;
  } else {
    if (clean.includes('hydrogen')) score += 70;
    else if (clean.includes('flash') && !clean.includes('lite')) score += 55;
    else if (clean.includes('lite')) score += 40;
    else if (clean.includes('neon') || clean.includes('carbon') || clean.includes('pro')) score += 30;
  }

  if (clean.includes('exp') || clean.includes('preview')) {
    score -= 10;
  }

  return score;
}

export async function GET(request: Request): Promise<Response> {
  const authResult = await verifyFirebaseBearerToken(request);
  if ('response' in authResult) return authResult.response;

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    console.error('[api/ai/models] GEMINI_API_KEY is not configured on the server');
    return jsonResponse({ error: 'GEMINI_API_KEY not configured on server', models: [] }, 503);
  }

  const url = new URL(request.url);
  const profile: ModelProfile =
    url.searchParams.get('profile') === 'reasoning' ? 'reasoning' : 'default';

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );

    if (!response.ok) {
      console.error('[api/ai/models] Google Models API error:', response.status);
      return jsonResponse({ error: 'Upstream Google Models API error', models: [] }, 502);
    }

    const data = (await response.json()) as { models?: RawGoogleModel[] };
    const rawModels = Array.isArray(data?.models) ? data.models : [];

    const compatible = rawModels
      .filter((m) => {
        const methods = Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods
          : [];
        const id = String(m.name || '').replace(/^models\//, '');
        const desc = String(m.description || '');
        return methods.includes('generateContent') && scoreEvergreenModelId(id, profile, desc) > 0;
      })
      .map((m) => {
        const id = String(m.name || '').replace(/^models\//, '');
        const description = String(m.description || '');
        return {
          id,
          displayName: String(m.displayName || id),
          version: String(m.version || 'evergreen'),
          description,
          _score: scoreEvergreenModelId(id, profile, description),
        };
      })
      .sort((a, b) => b._score - a._score)
      .map((item) => ({
        id: item.id,
        displayName: item.displayName,
        version: item.version,
        description: item.description,
      }));

    return jsonResponse({ models: compatible, profile }, 200);
  } catch (err) {
    console.error('[api/ai/models] Failed to discover models:', err);
    return jsonResponse({ error: 'Failed to query Gemini models catalog', models: [] }, 502);
  }
}
