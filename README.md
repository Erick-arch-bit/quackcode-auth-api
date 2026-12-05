# quackcode-auth-api

Servicio independiente de autenticación para QuackCode v1, implementado con Bun, Elysia y PostgreSQL.

## Funciones

- Registro y login con hash de contraseñas.
- Access JWT y refresh tokens rotatorios, logout y revocación de familia.
- Introspección interna protegida por secreto de servicio.
- Consulta y actualización del perfil.
- `/health` y `/ready` para monitorización.

Las rutas funcionales usan el prefijo `/v1`; por ejemplo, `POST /v1/auth/login`. Health y ready permanecen en `/health` y `/ready`.

## Desarrollo

Configura `DATABASE_URL`, `JWT_ACCESS_SECRET` y `SERVICE_SECRET` en el entorno local. Ambos secretos deben tener al menos 32 caracteres. Aplica primero las migraciones con `quackcode-database`, luego ejecuta:

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
bun run start
```

Las pruebas requieren una base de datos desechable con las migraciones aplicadas. No apuntes `bun test` a producción: los casos limpian datos de `auth.users` y `auth.sessions`.

## Railway

El repositorio incluye `Dockerfile` y `railway.toml`; Railway construye la imagen y verifica `/ready`. Configura `DATABASE_URL` con el rol runtime de Auth, `JWT_ACCESS_SECRET` y `SERVICE_SECRET` como variables privadas. Configura en Learning API el mismo `SERVICE_SECRET` y `AUTH_INTERNAL_URL` con la URL interna de este servicio, sin `/v1`.
