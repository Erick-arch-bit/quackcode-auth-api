# Agente de quackcode-auth-api
Trabajar solo en este repositorio. Leer README y contratos globales. Implementar registro, hash, JWT, rotación y revocación, introspección y perfil. Solo esquema auth. No importar Learning.
Estructura objetivo: src/modules/{auth,users,sessions}; src/{config,db,middleware,security}; tests/; scripts/create-admin.ts; Dockerfile; package.json
Verificar: bun test; bun run typecheck; bun run start. No declarar pruebas ejecutadas si no existen. Crear lockfile y configuración propios. No compartir imports con otros repositorios. Registrar cambios de contrato y probar integración por HTTP o SQL según corresponda.
