/**
 * src/security/refresh.ts
 * Refresh token opaco aleatorio >= 32 bytes, hash SHA-256 almacenado en BD.
 */

import * as crypto from 'crypto'

export function generateRefreshToken(): string {
  // 32 bytes aleatorios = 64 caracteres hex (>= 32 bytes requeridos)
  return crypto.randomBytes(32).toString('hex')
}

export async function hashRefreshToken(token: string): Promise<string> {
  return crypto.createHash('sha256').update(token).digest('hex')
}
