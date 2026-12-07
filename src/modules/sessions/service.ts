/**
 * src/modules/sessions/service.ts
 * Operaciones de sesión: crear, rotar, revocar, validar familia.
 * Rotación transaccional: bloquear sesión, revocar anterior y crear siguiente.
 * Reutilización de refresh revoca familia completa.
 */

import { db } from '../../db'
import { generateRefreshToken, hashRefreshToken } from '../../security/refresh'
import { safeCompare } from '../../security/constant-time'

export interface SessionData {
  id: string
  userId: string
  familyId: string
  refreshHash: string
  expiresAt: Date
  revokedAt: Date | null
  rotatedFrom: string | null
}

type RotateOk = { kind: 'ok'; session: SessionData; refreshToken: string }
type RotateRevoked = { kind: 'revoked' }
type RotateResult = RotateOk | RotateRevoked

function mapSession(row: {
  id: string
  user_id: string
  family_id: string
  refresh_hash: string
  expires_at: Date
  revoked_at: Date | null
  rotated_from: string | null
}): SessionData {
  return {
    id: row.id,
    userId: row.user_id,
    familyId: row.family_id,
    refreshHash: row.refresh_hash,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    rotatedFrom: row.rotated_from,
  }
}

/**
 * Crear una nueva sesión para un usuario (nueva familia de rotación).
 */
export async function createSession({
  userId,
  expiresAt,
}: {
  userId: string
  expiresAt: Date
}): Promise<{ session: SessionData; refreshToken: string }> {
  const client = await db()
  const familyId = crypto.randomUUID()
  const refreshToken = generateRefreshToken()
  const refreshHash = await hashRefreshToken(refreshToken)

  const res = await client.query<{
    id: string
    user_id: string
    family_id: string
    refresh_hash: string
    expires_at: Date
    revoked_at: Date | null
    rotated_from: string | null
  }>(
    `INSERT INTO auth.sessions (user_id, family_id, refresh_hash, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, family_id, refresh_hash, expires_at, revoked_at, rotated_from`,
    [userId, familyId, refreshHash, expiresAt]
  )
  return { session: mapSession(res.rows[0]), refreshToken }
}

/**
 * Rotar una sesión: revocar la anterior y crear la siguiente.
 * Transacción: bloquear sesión, validar refresh, revocar anterior, crear siguiente.
 */
export async function rotateSession({
  sessionId,
  refreshToken,
  newExpiresAt,
}: {
  sessionId: string
  refreshToken: string
  newExpiresAt: Date
}): Promise<RotateResult> {
  const client = await db()
  await client.query('BEGIN')
  try {
    // Bloquear la sesión para rotación (SELECT FOR UPDATE)
    const res = await client.query<{
      id: string
      user_id: string
      family_id: string
      refresh_hash: string
      expires_at: Date
      revoked_at: Date | null
      rotated_from: string | null
    }>(
      `SELECT id, user_id, family_id, refresh_hash, expires_at, revoked_at, rotated_from
       FROM auth.sessions
       WHERE id = $1
       FOR UPDATE`,
      [sessionId]
    )
    const current = res.rows[0]
    if (!current) {
      await client.query('ROLLBACK')
      return { kind: 'revoked' }
    }

    const session = mapSession(current)

    // Si ya fue revocada, revocar familia completa
    if (session.revokedAt) {
      await client.query(
        `UPDATE auth.sessions SET revoked_at = $1 WHERE family_id = $2 AND revoked_at IS NULL`,
        [new Date(), session.familyId]
      )
      await client.query('COMMIT')
      return { kind: 'revoked' }
    }

    // La expiración es absoluta por familia: nunca se renueva más allá del
    // vencimiento de la sesión inicial, aunque se rote el refresh varias veces.
    const rootRes = await client.query<{ expires_at: Date }>(
      `SELECT expires_at FROM auth.sessions
       WHERE family_id = $1 AND rotated_from IS NULL
       FOR UPDATE`,
      [session.familyId]
    )
    const absoluteExpiry = rootRes.rows[0]?.expires_at
    if (!absoluteExpiry || absoluteExpiry <= new Date()) {
      await client.query(
        `UPDATE auth.sessions SET revoked_at = COALESCE(revoked_at, $1) WHERE family_id = $2`,
        [new Date(), session.familyId]
      )
      await client.query('COMMIT')
      return { kind: 'revoked' }
    }

    // Validar refresh token contra el hash almacenado
    const incomingHash = await hashRefreshToken(refreshToken)
    if (!(await safeCompare(session.refreshHash, incomingHash))) {
      // Reutilización detectada: revocar familia completa
      await client.query(
        `UPDATE auth.sessions SET revoked_at = $1 WHERE family_id = $2 AND revoked_at IS NULL`,
        [new Date(), session.familyId]
      )
      await client.query('COMMIT')
      return { kind: 'revoked' }
    }

    // Revocar sesión anterior
    await client.query(
      `UPDATE auth.sessions SET revoked_at = $1 WHERE id = $2`,
      [new Date(), sessionId]
    )

    // Crear nueva sesión en la misma familia
    const newRefreshToken = generateRefreshToken()
    const newRefreshHash = await hashRefreshToken(newRefreshToken)
    const newRes = await client.query<{
      id: string
      user_id: string
      family_id: string
      refresh_hash: string
      expires_at: Date
      revoked_at: Date | null
      rotated_from: string | null
    }>(
      `INSERT INTO auth.sessions (user_id, family_id, refresh_hash, expires_at, rotated_from)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, family_id, refresh_hash, expires_at, revoked_at, rotated_from`,
      [session.userId, session.familyId, newRefreshHash,
        newExpiresAt < absoluteExpiry ? newExpiresAt : absoluteExpiry, sessionId]
    )

    await client.query('COMMIT')
    return { kind: 'ok', session: mapSession(newRes.rows[0]), refreshToken: newRefreshToken }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  }
}

/**
 * Revocar una sesión y su familia completa (logout).
 */
export async function revokeFamily({ sessionId }: { sessionId: string }): Promise<void> {
  const client = await db()
  await client.query('BEGIN')
  try {
    const res = await client.query<{ family_id: string }>(
      `SELECT family_id FROM auth.sessions WHERE id = $1`,
      [sessionId]
    )
    if (res.rows[0]) {
      await client.query(
        `UPDATE auth.sessions SET revoked_at = $1 WHERE family_id = $2 AND revoked_at IS NULL`,
        [new Date(), res.rows[0].family_id]
      )
    }
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  }
}

/**
 * Obtener una sesión por ID (para introspección/validación).
 */
export async function getSessionById(sessionId: string): Promise<SessionData | null> {
  const client = await db()
  const res = await client.query<{
    id: string
    user_id: string
    family_id: string
    refresh_hash: string
    expires_at: Date
    revoked_at: Date | null
    rotated_from: string | null
  }>(
    `SELECT id, user_id, family_id, refresh_hash, expires_at, revoked_at, rotated_from
     FROM auth.sessions
     WHERE id = $1`,
    [sessionId]
  )
  return res.rows[0] ? mapSession(res.rows[0]) : null
}

/**
 * Validar que una sesión exista, no esté revocada y no haya expirado.
 */
export async function validateSession(sessionId: string): Promise<SessionData | null> {
  const session = await getSessionById(sessionId)
  if (!session) return null
  const now = new Date()
  if (session.expiresAt <= now) return null
  if (session.revokedAt) {
    const client = await db()
    const family = await client.query<{ has_active_session: boolean; was_rotated: boolean }>(
      `SELECT
         EXISTS (SELECT 1 FROM auth.sessions active
                 WHERE active.family_id = $1 AND active.revoked_at IS NULL AND active.expires_at > now()) AS has_active_session,
         EXISTS (SELECT 1 FROM auth.sessions successor WHERE successor.rotated_from = $2) AS was_rotated`,
      [session.familyId, sessionId]
    )
    if (!family.rows[0]?.has_active_session || !family.rows[0]?.was_rotated) return null
  }
  return session
}

/**
 * Revocar familia completa por family_id (usado ante reutilización de refresh).
 */
export async function revokeFamilyById(familyId: string): Promise<void> {
  const client = await db()
  await client.query(
    `UPDATE auth.sessions SET revoked_at = $1 WHERE family_id = $2 AND revoked_at IS NULL`,
    [new Date(), familyId]
  )
}
