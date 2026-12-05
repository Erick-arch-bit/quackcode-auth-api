/**
 * src/index.ts
 * Punto de entrada de quackcode-auth-api.
 * Servidor Elysia con rutas de auth y users, health/ready, manejo de errores.
 */

import { Elysia } from 'elysia'
import { config, validateConfig } from './config'
import { authRoutes } from './modules/auth/routes'
import { usersRoutes } from './modules/users/routes'
import { closeDb } from './db'

validateConfig()

const app = new Elysia()
  // Health / Ready
  .get('/health', () => ({ status: 'ok' }))
  .get('/ready', async () => {
    try {
      const { db } = await import('./db')
      const client = await db()
      await client.query('SELECT 1')
      return { status: 'ready' }
    } catch {
      return new Response(JSON.stringify({ status: 'not ready' }), { status: 503 })
    }
  })
  // Endpoints funcionales versionados; health/ready quedan sin prefijo.
  .group('/v1', (api) => api
    .use(authRoutes)
    .use(usersRoutes))
  // Manejo global de errores
  .onError(({ code, error, set }) => {
    if (code === 'NOT_FOUND') {
      set.status = 404
      return { error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' }, request_id: crypto.randomUUID() }
    }
    console.error(error)
    set.status = 500
    return { error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' }, request_id: crypto.randomUUID() }
  })

app.listen({ port: config.port, hostname: '0.0.0.0' })

console.log(`quackcode-auth-api escuchando en http://0.0.0.0:${config.port}`)

process.on('SIGTERM', async () => {
  await closeDb()
  process.exit(0)
})
process.on('SIGINT', async () => {
  await closeDb()
  process.exit(0)
})
