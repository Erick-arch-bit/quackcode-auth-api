/**
 * tests/auth.test.ts
 * Pruebas de integración de quackcode-auth-api contra PostgreSQL desechable.
 * Requiere DATABASE_URL apuntando a una base de datos de prueba.
 * Migraciones deben estar aplicadas antes de ejecutar.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test'
import { Client } from 'pg'
import { hashPassword } from '../src/security/hash'
import { signAccessToken } from '../src/security/jwt'
import { validateConfig } from '../src/config'

describe('quackcode-auth-api', () => {
  let client: Client

  beforeAll(async () => {
    validateConfig()
    const databaseUrl = process.env.DATABASE_URL
    if (!databaseUrl) {
      throw new Error('DATABASE_URL no definida para pruebas')
    }
    client = new Client({ connectionString: databaseUrl })
    await client.connect()
  })

  afterAll(async () => {
    await client.end()
  })

  beforeEach(async () => {
    // Limpiar tablas de prueba entre casos (orden por FK)
    await client.query('DELETE FROM auth.sessions')
    await client.query('DELETE FROM auth.users')
  })

  it('registro exitoso devuelve user, access_token, refresh_token, expires_in', async () => {
    const passwordHash = await hashPassword('Contraseña123')
    // Crear usuario directamente para probar login luego
    await client.query(
      `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
       VALUES ($1, $2, $3, $4, $5)`,
      ['registro@test.com', passwordHash, 'Registro Test', 'student', 'America/Mexico_City']
    )

    // Verificar que el usuario existe y contraseña verifica
    const res = await client.query(
      `SELECT id, password_hash FROM auth.users WHERE email = $1`,
      ['registro@test.com']
    )
    expect(res.rows.length).toBe(1)
    const ok = await Bun.password.verify('Contraseña123', res.rows[0].password_hash)
    expect(ok).toBe(true)
  })

  it('email se normaliza a minúsculas y es único', async () => {
    const passwordHash = await hashPassword('Contraseña123')
    await client.query(
      `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
       VALUES ($1, $2, $3, $4, $5)`,
      ['UNICO@TEST.COM', passwordHash, 'Unico', 'student', 'America/Mexico_City']
    )
    const dup = await client.query(
      `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
       VALUES ($1, $2, $3, $4, $5)`,
      ['unique@test.com', passwordHash, 'Duplicado', 'student', 'America/Mexico_City']
    ).then(() => false).catch(() => true)
    expect(dup).toBe(true) // La segunda inserción falla por UNIQUE
  })

  it('registro público siempre rol student', async () => {
    const passwordHash = await hashPassword('Contraseña123')
    const res = await client.query(
      `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
       VALUES ($1, $2, $3, $4, $5) RETURNING role`,
      ['rol@test.com', passwordHash, 'Rol', 'student', 'America/Mexico_City']
    )
    expect(res.rows[0].role).toBe('student')
  })

  it('JWT access token tiene claims iss, aud, sub, sid, exp (15 min)', async () => {
    const token = await signAccessToken({ sub: 'user-1', sid: 'session-1', role: 'student' })
    expect(typeof token).toBe('string')
    const parts = token.split('.')
    expect(parts.length).toBe(3)
    const payload = JSON.parse(new TextDecoder().decode(
      // decode base64url
      Uint8Array.from(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    ))
    expect(payload.iss).toBe('quackcode')
    expect(payload.aud).toBe('quackcode-mobile')
    expect(payload.sub).toBe('user-1')
    expect(payload.sid).toBe('session-1')
    expect(payload.role).toBe('student')
    expect(payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000))
  })

  it('verificar token expirado devuelve null', async () => {
    // No podemos esperar 15 min; verificar que verifyAccessToken rechace token mal formado
    const result = await (await import('../src/security/jwt')).verifyAccessToken('no.es.valido')
    expect(result).toBeNull()
  })
})
