/**
 * src/modules/auth/routes.ts
 * Endpoints de autenticación: registro, login, refresh, logout, introspección.
 * Contrato: docs/API_SPEC.md (Auth API)
 */

import { Elysia, t } from 'elysia'
import { config } from '../../config'
import { db } from '../../db'
import { hashPassword, verifyPassword } from '../../security/hash'
import { signAccessToken, verifyAccessToken, type AccessTokenPayload } from '../../security/jwt'
import { generateRefreshToken, hashRefreshToken } from '../../security/refresh'
import { safeCompare } from '../../security/constant-time'
import {
  createSession,
  rotateSession,
  revokeFamily,
  validateSession,
  getSessionById,
} from '../sessions/service'

// --- Rate limiting en memoria (instancia única MVP) ---
interface RateEntry { count: number; first: number }
const loginAttempts = new Map<string, RateEntry>()
const registerAttempts = new Map<string, RateEntry>()

function rateLimit(map: Map<string, RateEntry>, key: string, limit: number): { ok: boolean; remaining: number } {
  const now = Date.now()
  const entry = map.get(key)
  if (!entry || now - entry.first > config.rateLimitWindowMs) {
    map.set(key, { count: 1, first: now })
    return { ok: true, remaining: limit - 1 }
  }
  if (entry.count >= limit) return { ok: false, remaining: 0 }
  entry.count++
  return { ok: true, remaining: limit - entry.count }
}

function clientIp({ request }: { request: Request }): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return 'unknown'
}

const registerSchema = t.Object({
  email: t.String({ minLength: 1 }),
  password: t.String({ minLength: 8, maxLength: 128 }),
  display_name: t.String({ minLength: 2, maxLength: 50 }),
  timezone: t.Optional(t.String({ default: 'America/Mexico_City' })),
})

const loginSchema = t.Object({
  email: t.String({ minLength: 1 }),
  password: t.String({ minLength: 1 }),
})

const refreshSchema = t.Object({
  refresh_token: t.String({ minLength: 1 }),
})

const logoutSchema = t.Object({
  refresh_token: t.String({ minLength: 1 }),
})

const introspectSchema = t.Object({
  token: t.String({ minLength: 1 }),
})

function errorResponse(code: string, message: string, status: number, fields?: Record<string, string>) {
  return new Response(
    JSON.stringify({
      error: { code, message, ...(fields ? { fields } : {}) },
      request_id: crypto.randomUUID(),
    }),
    { status, headers: { 'content-type': 'application/json; charset=utf-8' } }
  )
}

function userToPublic(user: { id: string; email: string; display_name: string; role: string; timezone: string }) {
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    role: user.role,
    timezone: user.timezone,
  }
}

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

// Los handlers se tipan como `any` para evitar conflictos con el contexto
// interno de Elysia; la validación de esquema ya viene de `body` en el registro de ruta.

export const authRoutes = new Elysia({ prefix: '/auth' })
  .post(
    '/register',
    async ({ body, set, request }: any) => {
      const ip = clientIp({ request })
      const rl = rateLimit(registerAttempts, ip, config.rateLimitRegisterMax)
      if (!rl.ok) {
        set.status = 429
        return errorResponse('RATE_LIMITED', 'Demasiados intentos de registro. Intente más tarde.', 429)
      }

      const { email, password, display_name, timezone } = body as {
        email: string
        password: string
        display_name: string
        timezone?: string
      }

      const fields: Record<string, string> = {}
      const normalizedEmail = email.trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        fields.email = 'Correo electrónico inválido'
      }
      if (password.length < 8 || password.length > 128) {
        fields.password = 'La contraseña debe tener entre 8 y 128 caracteres'
      }
      if (display_name.length < 2 || display_name.length > 50) {
        fields.display_name = 'El nombre debe tener entre 2 y 50 caracteres'
      }
      if (timezone !== undefined && !isValidTimezone(timezone)) {
        fields.timezone = 'La zona horaria debe ser un identificador IANA válido'
      }
      if (Object.keys(fields).length > 0) {
        set.status = 422
        return errorResponse('VALIDATION_ERROR', 'Datos de registro inválidos', 422, fields)
      }

      const client = await db()
      const existing = await client.query('SELECT id FROM auth.users WHERE email = $1', [normalizedEmail])
      if (existing.rows.length > 0) {
        set.status = 409
        return errorResponse('CONFLICT', 'El correo electrónico ya está registrado', 409, {
          email: 'Este correo ya está en uso',
        })
      }

      const passwordHash = await hashPassword(password)
      const role = 'student'

      const userRes = await client.query<{
        id: string; email: string; display_name: string; role: string; timezone: string
      }>(
        `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, display_name, role, timezone`,
        [normalizedEmail, passwordHash, display_name, role, timezone ?? 'America/Mexico_City']
      )
      const user = userRes.rows[0]

      const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000)
      const { session, refreshToken } = await createSession({
        userId: user.id,
        expiresAt,
      })

      const accessToken = await signAccessToken({
        sub: user.id,
        sid: session.id,
        role: user.role,
      })

      set.status = 201
      return {
        user: userToPublic(user),
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: config.accessTokenTtlMinutes * 60,
      }
    },
    { body: registerSchema }
  )
  .post(
    '/login',
    async ({ body, set, request }: any) => {
      const ip = clientIp({ request })
      const bodyParsed = body as { email: string; password: string }
      const emailKey = `email:${bodyParsed.email.trim().toLowerCase()}`

      const rlIp = rateLimit(loginAttempts, `ip:${ip}`, config.rateLimitLoginMax)
      const rlEmail = rateLimit(loginAttempts, emailKey, config.rateLimitLoginMax)
      if (!rlIp.ok || !rlEmail.ok) {
        set.status = 429
        return errorResponse('RATE_LIMITED', 'Demasiados intentos de inicio de sesión. Intente más tarde.', 429)
      }

      const { email, password } = bodyParsed
      const normalizedEmail = email.trim().toLowerCase()

      const client = await db()
      const userRes = await client.query<{
        id: string; email: string; password_hash: string; display_name: string; role: string; timezone: string
      }>('SELECT id, email, password_hash, display_name, role, timezone FROM auth.users WHERE email = $1', [
        normalizedEmail,
      ])
      const user = userRes.rows[0]

      let valid = false
      if (user) {
        valid = await verifyPassword(password, user.password_hash)
      }

      if (!valid) {
        set.status = 401
        return errorResponse('INVALID_CREDENTIALS', 'Correo o contraseña incorrectos', 401)
      }

      const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000)
      const { session, refreshToken } = await createSession({
        userId: user.id,
        expiresAt,
      })

      const accessToken = await signAccessToken({
        sub: user.id,
        sid: session.id,
        role: user.role,
      })

      return {
        user: userToPublic(user),
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: config.accessTokenTtlMinutes * 60,
      }
    },
    { body: loginSchema }
  )
  .post(
    '/refresh',
    async ({ body, set }: any) => {
      const { refresh_token: refreshToken } = body as { refresh_token: string }
      const client = await db()
      const incomingHash = await hashRefreshToken(refreshToken)

      const sessionRes = await client.query<{ id: string }>(
        `SELECT id FROM auth.sessions WHERE refresh_hash = $1`,
        [incomingHash]
      )
      const sessionRow = sessionRes.rows[0]

      if (!sessionRow) {
        set.status = 401
        return errorResponse('INVALID_REFRESH', 'Refresh token inválido o revocado', 401)
      }

      const rot = await rotateSession({
        sessionId: sessionRow.id,
        refreshToken,
        newExpiresAt: new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000),
      })

      if (rot.kind === 'revoked') {
        set.status = 401
        return errorResponse('FAMILY_REVOKED', 'Familia de sesión revocada por reutilización de refresh token', 401)
      }

      const userRes = await client.query<{
        id: string; email: string; display_name: string; role: string; timezone: string
      }>('SELECT id, email, display_name, role, timezone FROM auth.users WHERE id = $1', [
        rot.session.userId,
      ])
      const user = userRes.rows[0]

      const accessToken = await signAccessToken({
        sub: user.id,
        sid: rot.session.id,
        role: user.role,
      })

      return {
        user: userToPublic(user),
        access_token: accessToken,
        refresh_token: rot.refreshToken,
        expires_in: config.accessTokenTtlMinutes * 60,
      }
    },
    { body: refreshSchema }
  )
  .post(
    '/logout',
    async ({ body, set }: any) => {
      const { refresh_token: refreshToken } = body as { refresh_token: string }
      const client = await db()
      const incomingHash = await hashRefreshToken(refreshToken)
      const sessionRes = await client.query<{ id: string }>(
        `SELECT id FROM auth.sessions WHERE refresh_hash = $1`,
        [incomingHash]
      )
      if (sessionRes.rows[0]) {
        await revokeFamily({ sessionId: sessionRes.rows[0].id })
      }
      set.status = 204
      return ''
    },
    { body: logoutSchema }
  )
  .post(
    '/internal/introspect',
    async ({ headers, body, set }: any) => {
      const serviceSecret = headers['x-service-secret']
      if (!serviceSecret || !(await safeCompare(serviceSecret, config.serviceSecret))) {
        set.status = 401
        return errorResponse('INVALID_SECRET', 'Secreto de servicio inválido', 401)
      }

      const { token } = body as { token: string }
      const payload = await verifyAccessToken(token)
      if (!payload) {
        set.status = 401
        return errorResponse('INVALID_TOKEN', 'Token inválido o expirado', 401)
      }

      const session = await validateSession(payload.sid)
      if (!session) {
        set.status = 401
        return errorResponse('SESSION_REVOKED', 'Sesión revocada o expirada', 401)
      }

      const client = await db()
      const user = await client.query<{ timezone: string }>(
        'SELECT timezone FROM auth.users WHERE id = $1',
        [payload.sub]
      )
      if (user.rows.length === 0) {
        set.status = 401
        return errorResponse('INVALID_TOKEN', 'Usuario de sesión no encontrado', 401)
      }

      return {
        active: true,
        sub: payload.sub,
        role: payload.role,
        timezone: user.rows[0].timezone,
        sid: payload.sid,
      }
    },
    { body: introspectSchema }
  )
