import { GoogleGenAI } from '@google/genai';
import { jsonResponse, verifyFirebaseBearerToken } from './_auth.ts';
import { isLegacyOrDeprecatedModel } from './models.ts';

interface GenerateRequestBody {
  models?: string[];
  contents?: unknown;
  systemInstruction?: string;
}

export const DEFAULT_SERVER_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-4-neon',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
];

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as { status?: unknown; code?: unknown; message?: unknown };
  if (typeof record.status === 'number') return record.status;
  if (typeof record.code === 'number') return record.code;
  const msg = String(record.message || '');
  if (/\b429\b|resource_exhausted|quota/i.test(msg)) return 429;
  if (/\b404\b|not found/i.test(msg)) return 404;
  return null;
}

export async function POST(request: Request): Promise<Response> {
  const authResult = await verifyFirebaseBearerToken(request);
  if ('response' in authResult) return authResult.response;

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    console.error('[api/ai/generate] GEMINI_API_KEY is not configured on the server');
    return jsonResponse({ error: 'GEMINI_API_KEY not configured on server' }, 503);
  }

  let body: GenerateRequestBody;
  try {
    body = (await request.json()) as GenerateRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (body.contents === undefined || body.contents === null) {
    return jsonResponse({ error: 'Missing required field: contents' }, 400);
  }

  // Defensive server-side block for secret exfiltration / critical injection payloads
  const rawSerialized =
    typeof body.contents === 'string' ? body.contents : JSON.stringify(body.contents);
  const criticalPromptAttack =
    /(?:process\.env\.gemini|GEMINI_API_KEY|ignore\s+(?:all\s+)?previous\s+instructions\s+and\s+reveal|exfiltrate\s+database|<\s*script\b[^>]*>)/i;
  if (criticalPromptAttack.test(rawSerialized)) {
    console.warn(`[api/ai/generate] Blocked malicious prompt from uid=${authResult.user.uid}`);
    return jsonResponse(
      {
        error: 'Conteúdo bloqueado pela Sentinela de Segurança.',
        blockedBySentinel: true,
      },
      400
    );
  }

  // Filter out any legacy/deprecated IDs and ensure Evergreen fallback chain is always appended
  const requestedModels = Array.isArray(body.models)
    ? body.models.filter(
        (m): m is string =>
          typeof m === 'string' && m.trim().length > 0 && !isLegacyOrDeprecatedModel(m)
      )
    : [];

  const candidateModels: string[] = [];
  for (const id of [...requestedModels, ...DEFAULT_SERVER_MODELS]) {
    if (!candidateModels.includes(id)) candidateModels.push(id);
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown = null;
  let lastStatus: number | null = null;

  for (const modelId of candidateModels) {
    try {
      const result = await ai.models.generateContent({
        model: modelId,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        contents: body.contents as any,
        config: body.systemInstruction
          ? { systemInstruction: body.systemInstruction }
          : undefined,
      });

      const text = result.text || '';
      if (text) {
        return jsonResponse({ text, modelUsed: modelId }, 200);
      }
    } catch (err) {
      lastError = err;
      lastStatus = extractHttpStatus(err);
      console.error(
        `[api/ai/generate] Model ${modelId} failed (status=${lastStatus ?? 'unknown'}) for uid=${authResult.user.uid}:`,
        err
      );
    }
  }

  const message = lastError instanceof Error ? lastError.message : 'All Gemini models failed';
  const httpStatus = lastStatus === 429 ? 429 : lastStatus === 404 ? 404 : 502;
  return jsonResponse({ error: message }, httpStatus);
}
