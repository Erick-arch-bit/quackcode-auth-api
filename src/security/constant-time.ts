/**
 * src/security/constant-time.ts
 * Comparación en tiempo constante para evitar ataques de timing.
 */

export function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let result = 0
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return result === 0
}
