/**
 * src/config/index.ts
 * Configuración de quackcode-auth-api.
 * Valida que las variables de entorno críticas estén definidas antes de arrancar.
 */

export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? '',
  serviceSecret: process.env.SERVICE_SECRET ?? '',
  jwtIssuer: process.env.JWT_ISSUER ?? 'quackcode',
  jwtAudience: process.env.JWT_AUDIENCE ?? 'quackcode-mobile',
  accessTokenTtlMinutes: 15,
  refreshTokenTtlDays: 7,
  rateLimitWindowMs: 60 * 1000,
  rateLimitLoginMax: 5,
  rateLimitRegisterMax: 5,
} as const

export function validateConfig(): void {
  const missing: string[] = []
  if (!config.databaseUrl) missing.push('DATABASE_URL')
  if (!config.jwtAccessSecret || config.jwtAccessSecret.length < 32) {
    missing.push('JWT_ACCESS_SECRET (>= 32 bytes)')
  }
  if (!config.serviceSecret || config.serviceSecret.length < 32) {
    missing.push('SERVICE_SECRET (>= 32 bytes)')
  }
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`)
  }
}
