# Plan de pruebas
Ejecutar con bun test por API, flutter analyze y flutter test en mobile; integración contra PostgreSQL desechable y ambos servicios reales. No usar producción para pruebas destructivas.
| ID | Caso | Esperado |
|---|---|---|
| T01 | Registro inválido y email duplicado | ayuda Dart y rechazo API |
| T02 | Login, reinicio, refresh, logout | sesión restaurada, revocada al salir |
| T03 | Token alterado/expirado | 401 |
| T04 | Usuario consulta nota ajena | 404 sin filtrar datos |
| T05 | CRUD nota y reinicio | cambios persistidos |
| T06 | Tema claro/oscuro y reinicio | selección persistida |
| T07 | Comparadores ocho tipos | aciertos, errores y entradas inválidas |
| T08 | 4/5 y 3/5 | aprueba / falla; desbloqueo correcto |
| T09 | Doble respuesta/finalización | sin duplicar vidas ni XP |
| T10 | Cero vidas y recuperación 30 min | bloqueo y recuperación |
| T11 | Racha mismo día, consecutivo, salto | reglas correctas |
| T12 | Alumno invoca admin | 403 |
| T13 | Publicación incompleta y válida | rechazo / visible en catálogo |
| T14 | Caída de Auth o BD | 503, UI recuperable |
| T15 | Migración desde BD vacía y semillas repetidas | esquema válido sin duplicados |
| T16 | Refresh replay y solicitudes simultáneas | familia revocada, cliente serializa |
| T17 | Acceso directo lección bloqueada | 403 |
| T18 | Repaso incorrecto/correcto | pendiente/resuelto, sin XP ni vidas |
| T19 | API pública de preguntas | sin claves antes de contestar |
| T20 | Accesibilidad y pantalla pequeña | sin overflow, controles etiquetados |
| T21 | Dos APIs Railway y Flutter real | endpoints independientes y sesión válida |
| T22 | 10 usuarios concurrentes | medir p95, errores y consistencia |
Registrar fecha, commit, entorno, pasos, esperado, obtenido, evidencia y estado. Criterio de release: todos T01–T21 aprobados, sin vulnerabilidades críticas conocidas; T22 reportado y desviaciones justificadas. Pruebas aún no ejecutadas.
