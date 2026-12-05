/**
 * src/security/jwt.ts
 * Access Token JWT HS256 para quackcode-auth-api.
 * Claims: iss, aud, sub (user_id), sid (session_id), role, iat, exp (15 min).
 */

import { config } from '../config'

const encoder = new TextEncoder()

async function importKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function decodeBase64url(input: string): Uint8Array {
  let base64 = input.replace(/-/g, '+').replace(/_/g, '/')
  while (base64.length % 4) base64 += '='
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export interface AccessTokenPayload {
  sub: string
  sid: string
  role: string
  iss?: string
  aud?: string
  exp?: number
  iat?: number
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' }
  const now = Math.floor(Date.now() / 1000)
  const payloadObj = {
    ...payload,
    iss: config.jwtIssuer,
    aud: config.jwtAudience,
    iat: now,
    exp: now + config.accessTokenTtlMinutes * 60,
  }
  const headerB64 = base64url(encoder.encode(JSON.stringify(header)))
  const payloadB64 = base64url(encoder.encode(JSON.stringify(payloadObj)))
  const signingInput = `${headerB64}.${payloadB64}`
  const key = await importKey(config.jwtAccessSecret)
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput))
  return `${signingInput}.${base64url(new Uint8Array(signature))}`
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [headerB64, payloadB64, sigB64] = parts
    const signingInput = `${headerB64}.${payloadB64}`
    const key = await importKey(config.jwtAccessSecret)
    const signature = decodeBase64url(sigB64)
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      signature as unknown as ArrayBuffer,
      encoder.encode(signingInput)
    )
    if (!valid) return null
    const payload = JSON.parse(
      new TextDecoder().decode(decodeBase64url(payloadB64))
    ) as AccessTokenPayload
    const now = Math.floor(Date.now() / 1000)
    if (payload.exp && payload.exp <= now) return null
    if (payload.iss !== config.jwtIssuer) return null
    if (payload.aud !== config.jwtAudience) return null
    return payload
  } catch {
    return null
  }
}
