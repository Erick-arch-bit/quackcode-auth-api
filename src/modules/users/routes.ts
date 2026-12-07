/**
 * src/modules/users/routes.ts
 * Endpoints de perfil: GET /users/me y PATCH /users/me.
 * Contrato: docs/API_SPEC.md (Auth API)
 */

import { Elysia, t } from 'elysia'
import { db } from '../../db'
import { verifyAccessToken } from '../../security/jwt'
import { validateSession } from '../sessions/service'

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

export const usersRoutes = new Elysia({ prefix: '/users' })
  .get(
    '/me',
    async ({ headers, set }: any) => {
      const authHeader = headers['authorization']
      if (!authHeader?.startsWith('Bearer ')) {
        set.status = 401
        return errorResponse('INVALID_TOKEN', 'Token de acceso requerido', 401)
      }
      const token = authHeader.slice(7)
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
      const res = await client.query<{
        id: string; email: string; display_name: string; role: string; timezone: string
      }>('SELECT id, email, display_name, role, timezone FROM auth.users WHERE id = $1', [payload.sub])
      if (res.rows.length === 0) {
        set.status = 404
        return errorResponse('USER_NOT_FOUND', 'Usuario no encontrado', 404)
      }
      return userToPublic(res.rows[0])
    }
  )
  .patch(
    '/me',
    async ({ headers, body, set }: any) => {
      const authHeader = headers['authorization']
      if (!authHeader?.startsWith('Bearer ')) {
        set.status = 401
        return errorResponse('INVALID_TOKEN', 'Token de acceso requerido', 401)
      }
      const token = authHeader.slice(7)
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

      const { display_name, timezone } = body as {
        display_name?: string
        timezone?: string
      }
      const fields: Record<string, string> = {}
      if (display_name !== undefined && (display_name.length < 2 || display_name.length > 50)) {
        fields.display_name = 'El nombre debe tener entre 2 y 50 caracteres'
      }
      if (timezone !== undefined && !isValidTimezone(timezone)) {
        fields.timezone = 'La zona horaria debe ser un identificador IANA válido'
      }
      if (Object.keys(fields).length > 0) {
        set.status = 422
        return errorResponse('VALIDATION_ERROR', 'Datos inválidos', 422, fields)
      }

      const client = await db()
      const updateParts: string[] = []
      const values: (string | undefined)[] = []
      let idx = 1
      if (display_name !== undefined) {
        updateParts.push(`display_name = $${idx++}`)
        values.push(display_name)
      }
      if (timezone !== undefined) {
        updateParts.push(`timezone = $${idx++}`)
        values.push(timezone)
      }
      if (updateParts.length === 0) {
        set.status = 400
        return errorResponse('BAD_REQUEST', 'No hay campos para actualizar', 400)
      }
      updateParts.push(`updated_at = now()`)
      values.push(payload.sub)

      const res = await client.query<{
        id: string; email: string; display_name: string; role: string; timezone: string
      }>(
        `UPDATE auth.users SET ${updateParts.join(', ')} WHERE id = $${idx} RETURNING id, email, display_name, role, timezone`,
        values
      )
      return userToPublic(res.rows[0])
    },
    { body: t.Object({ display_name: t.Optional(t.String()), timezone: t.Optional(t.String()) }) }
  )
