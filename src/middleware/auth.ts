/**
 * src/middleware/auth.ts
 * Middleware de autenticación JWT para rutas protegidas.
 * Extrae el access token del header Authorization: Bearer <token>,
 * verifica firma, expiración, claims y que la sesión no esté revocada.
 */

import { verifyAccessToken } from '../security/jwt'
import { validateSession } from '../modules/sessions/service'

export interface AuthContext {
  userId: string
  sessionId: string
  role: string
}

export async function authenticate({ headers }: { headers: Record<string, string | undefined> }): Promise<{ ok: true; auth: AuthContext } | { ok: false; status: number; body: unknown }> {
  const authHeader = headers['authorization']
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, body: { error: { code: 'INVALID_TOKEN', message: 'Token de acceso requerido' }, request_id: crypto.randomUUID() } }
  }
  const token = authHeader.slice(7)
  const payload = await verifyAccessToken(token)
  if (!payload) {
    return { ok: false, status: 401, body: { error: { code: 'INVALID_TOKEN', message: 'Token inválido o expirado' }, request_id: crypto.randomUUID() } }
  }
  const session = await validateSession(payload.sid)
  if (!session) {
    return { ok: false, status: 401, body: { error: { code: 'SESSION_REVOKED', message: 'Sesión revocada o expirada' }, request_id: crypto.randomUUID() } }
  }
  return { ok: true, auth: { userId: payload.sub, sessionId: payload.sid, role: payload.role } }
}
