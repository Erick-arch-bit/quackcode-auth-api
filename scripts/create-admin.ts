/**
 * scripts/create-admin.ts
 * Crea un usuario administrador en la base de datos de auth.
 * Lee ADMIN_EMAIL y ADMIN_PASSWORD de variables de entorno.
 * Nunca usa contraseñas fijas en SQL versionado.
 *
 * Uso: ADMIN_EMAIL=admin@quackcode.test ADMIN_PASSWORD=CambieEstaPass123 bun run scripts/create-admin.ts
 */

import { db } from '../src/db'
import { hashPassword } from '../src/security/hash'

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL
  const adminPassword = process.env.ADMIN_PASSWORD

  if (!adminEmail || !adminPassword) {
    console.error('ERROR: Defina ADMIN_EMAIL y ADMIN_PASSWORD antes de ejecutar este script.')
    process.exit(1)
  }

  if (adminPassword.length < 8 || adminPassword.length > 128) {
    console.error('ERROR: ADMIN_PASSWORD debe tener entre 8 y 128 caracteres.')
    process.exit(1)
  }

  const normalizedEmail = adminEmail.trim().toLowerCase()
  const client = await db()

  const existing = await client.query('SELECT id FROM auth.users WHERE email = $1', [normalizedEmail])
  if (existing.rows.length > 0) {
    console.log(`El usuario ${normalizedEmail} ya existe.`)
    await client.end()
    return
  }

  const passwordHash = await hashPassword(adminPassword)
  const res = await client.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, display_name, role, timezone)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [normalizedEmail, passwordHash, 'Administrador', 'admin', 'America/Mexico_City']
  )

  console.log(`Administrador creado: id=${res.rows[0].id}, email=${normalizedEmail}`)
  await client.end()
}

main().catch((err) => {
  console.error('Error creando administrador:', err)
  process.exit(1)
})
