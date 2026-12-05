# Arquitectura distribuida
```mermaid
flowchart TD
 M[Flutter] -->|HTTPS| A[Auth API Bun]
 M -->|HTTPS| L[Learning API Bun]
 A -->|rol auth| P[(PostgreSQL)]
 L -->|rol learning| P
 L -->|introspección privada HTTPS| A
 D[Migraciones independientes] --> P
```
Dos servicios desplegables y repositorios independientes, no monolito ni monorepo. Base compartida por decisión de simplicidad del MVP; no es aislamiento completo de microservicios. Esquemas auth y learning, privilegios mínimos; learning guarda UUID de usuario sin FK entre esquemas. No acceso directo a auth desde learning. Auth verifica tokens y sesión vía endpoint interno; learning valida cada solicitud mediante introspección con secreto de servicio, timeout de 3 s y fallo cerrado (503). JWT firmado por Auth; Learning no posee clave de firma. No Redis ni broker. Transacciones de progreso exclusivamente en Learning. Usuario autenticado sin perfil educativo: crearlo idempotentemente en primera petición. No llamadas circulares. HTTP JSON UTF-8, contratos v1, UTC en almacenamiento. Railway asigna PORT dinámico, escuchar 0.0.0.0. Cada API tiene /health y /ready. Logs estructurados con request_id sin datos sensibles. Objetivo de latencia p95 < 800 ms para operaciones normales bajo 10 usuarios concurrentes; verificar, no garantizar. Mobile: presentation/application/domain/data por feature, repositorios abstractos y clientes Dio separados, refresh coordinado con mutex. No acceso Flutter a PostgreSQL.
