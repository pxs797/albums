import type { Env } from './env';

interface AccessPayload {
  aud?: string | string[];
  iss?: string;
  exp?: number;
  nbf?: number;
}

interface Jwks {
  keys: Array<JsonWebKey & { kid?: string }>;
}

let cachedKeys: { teamDomain: string; fetchedAt: number; keys: Jwks['keys'] } | null = null;

export async function hasAccessIdentity(request: Request, env: Env): Promise<boolean> {
  const url = new URL(request.url);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (localHost && env.LOCAL_ADMIN_BYPASS === 'true') return true;

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return false;

  try {
    const [encodedHeader, encodedPayload, encodedSignature] = token.split('.');
    if (!encodedHeader || !encodedPayload || !encodedSignature) return false;
    const header = JSON.parse(decodeBase64Url(encodedHeader)) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || !header.kid) return false;

    const teamDomain = env.ACCESS_TEAM_DOMAIN.replace(/\/+$/, '');
    const keys = await getKeys(teamDomain);
    const jwk = keys.find((key) => key.kid === header.kid);
    if (!jwk) return false;

    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const data = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
    const signature = decodeBase64UrlBytes(encodedSignature);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, data);
    if (!valid) return false;

    const payload = JSON.parse(decodeBase64Url(encodedPayload)) as AccessPayload;
    const now = Math.floor(Date.now() / 1000);
    const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    return (
      payload.iss === teamDomain &&
      audience.includes(env.ACCESS_AUDIENCE) &&
      typeof payload.exp === 'number' &&
      payload.exp > now &&
      (payload.nbf === undefined || payload.nbf <= now)
    );
  } catch {
    return false;
  }
}

async function getKeys(teamDomain: string): Promise<Jwks['keys']> {
  if (
    cachedKeys &&
    cachedKeys.teamDomain === teamDomain &&
    Date.now() - cachedKeys.fetchedAt < 5 * 60 * 1000
  ) {
    return cachedKeys.keys;
  }
  const response = await fetch(`${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error('Unable to fetch Access keys');
  const jwks = (await response.json()) as Jwks;
  cachedKeys = { teamDomain, fetchedAt: Date.now(), keys: jwks.keys };
  return jwks.keys;
}

function decodeBase64Url(value: string): string {
  return new TextDecoder().decode(decodeBase64UrlBytes(value));
}

function decodeBase64UrlBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
