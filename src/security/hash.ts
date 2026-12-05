/**
 * src/security/hash.ts
 * Hash de contraseñas con Argon2id mediante Bun.password.
 * Nunca almacena texto plano.
 */

export async function hashPassword(password: string): Promise<string> {
  return await Bun.password.hash(password, {
    algorithm: 'argon2id',
    memoryCost: 19456, // ~19 MB
    timeCost: 3,
    parallelism: 4,
  })
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return await Bun.password.verify(password, hash)
}
