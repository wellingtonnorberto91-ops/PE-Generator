export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
}

interface JwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  email?: string;
}

function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Validates `Authorization: Bearer <firebase_id_token>` server-side.
 * Checks JWT expiry/audience and authoritatively verifies the token against
 * Google's Firebase Identity Toolkit (`accounts:lookup`).
 */
export async function verifyFirebaseBearerToken(
  request: Request
): Promise<{ ok: true; user: VerifiedFirebaseUser } | { ok: false; response: Response }> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Unauthorized: missing Bearer token' }, 401),
    };
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Unauthorized: empty Bearer token' }, 401),
    };
  }

  const payload = decodeJwtPayload(idToken);
  if (!payload || !payload.sub || !payload.exp) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Unauthorized: malformed Firebase ID token' }, 401),
    };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Unauthorized: expired Firebase ID token' }, 401),
    };
  }

  const expectedProjectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
  if (expectedProjectId) {
    const expectedIss = `https://securetoken.google.com/${expectedProjectId}`;
    if (payload.aud !== expectedProjectId || payload.iss !== expectedIss) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Unauthorized: token project mismatch' }, 401),
      };
    }
  }

  const firebaseApiKey =
    process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '';
  if (!firebaseApiKey) {
    console.error('[api/ai/_auth] FIREBASE_API_KEY / VITE_FIREBASE_API_KEY is not configured');
    return {
      ok: false,
      response: jsonResponse({ error: 'Server auth configuration missing' }, 500),
    };
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Unauthorized: invalid Firebase ID token' }, 401),
      };
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
    };
    const account = lookupData.users?.[0];
    if (!account?.localId || account.disabled) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Unauthorized: account not active' }, 401),
      };
    }

    return {
      ok: true,
      user: {
        uid: account.localId,
        email: account.email || payload.email || '',
      },
    };
  } catch (err) {
    console.error('[api/ai/_auth] Error validating Firebase ID token:', err);
    return {
      ok: false,
      response: jsonResponse({ error: 'Authentication verification failed' }, 502),
    };
  }
}
