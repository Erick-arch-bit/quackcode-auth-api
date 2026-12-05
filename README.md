# quackcode-auth-api
Proyecto independiente por implementar.
## Stack
Bun / Elysia / TypeScript
## Estructura objetivo
src/modules/{auth,users,sessions}; src/{config,db,middleware,security}; tests/; scripts/create-admin.ts; Dockerfile; package.json
## Verificación
bun test; bun run typecheck; bun run start
## Responsabilidad
Implementar registro, hash, JWT, rotación y revocación, introspección y perfil. Solo esquema auth. No importar Learning.
Consultar contratos en ../docs durante planificación; copiarlos localmente al separar repositorios. Los comandos son objetivos posteriores a la implementación, no se han ejecutado.
