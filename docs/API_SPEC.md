# Contratos HTTP v1
Base URL independiente por API, prefijo /v1 salvo health/ready. JSON. Authorization: Bearer access_token. UUID como string. Timestamps ISO8601. Éxito 200, creación 201, borrado 204. Error {"error":{"code":"VALIDATION_ERROR","message":"Texto en español","fields":{"email":"Mensaje"}},"request_id":"uuid"}. 400 JSON inválido, 401 sesión inválida, 403 permiso/bloqueo, 404 recurso ausente o ajeno, 409 conflicto, 422 validación, 429 límite, 503 dependencia no disponible. Listas {items:[],next_cursor:null|string}, limit 1..50 default 20.
## Auth API
| Método y ruta | Entrada | Salida |
|---|---|---|
| POST /auth/register | email,password,display_name,timezone opcional | user,access_token,refresh_token,expires_in |
| POST /auth/login | email,password | igual que registro |
| POST /auth/refresh | refresh_token | nuevos tokens y user |
| POST /auth/logout | refresh_token (sin requerir access vigente) | 204, revoca familia |
| GET /users/me | bearer | id,email,display_name,role,timezone |
| PATCH /users/me | display_name y/o timezone | user actualizado |
| POST /internal/introspect | token + X-Service-Secret | active, sub, role, timezone, sid; 401 si secreto inválido |
## Learning API
| Método y ruta | Entrada | Salida |
|---|---|---|
| GET /courses | cursor,limit | cursos publicados |
| POST /courses/:id/enroll | ninguna | course_id,enrolled_at |
| GET /courses/:id/units | ninguna | unidades y lecciones con estado locked/available/passed |
| GET /lessons/:id | ninguna | id,title,theory,question_count; no respuestas |
| POST /attempts | lesson_id,mode=lesson | attempt_id,status,questions públicas,lives |
| GET /attempts/:id | ninguna | preguntas públicas, respuestas ya calificadas, estado |
| POST /attempts/:id/answers | question_id,response | correct,correct_response,explanation,lives,answered_count |
| POST /attempts/:id/finish | ninguna | status,score,xp_awarded,lives,unlocked_lesson_id nullable |
| POST /attempts/:id/abandon | ninguna | 204; no restaurar vidas |
| GET /progress | course_id opcional | cursos y progreso |
| GET /stats | ninguna | xp,lives,level,streak,coins,next_life_at |
| GET /review | cursor,limit | preguntas pendientes agrupadas por lección |
| GET /concepts | course_id opcional,q,cursor | conceptos |
| GET /achievements | ninguna | logros y earned_at nullable |
| GET /notes | cursor,limit | apuntes propios |
| POST /notes | title,body | apunte creado |
| GET /notes/:id | ninguna | apunte propio |
| PATCH /notes/:id | title y/o body | apunte actualizado |
| DELETE /notes/:id | ninguna | 204 |
## Administración
Para cada colección courses, units, lessons, questions, concepts: GET/POST /admin/{colección}, GET/PATCH/DELETE /admin/{colección}/:id. Campos según DATABASE; IDs padre obligatorios al crear; no permitir alterar IDs. GET acepta parent_id cuando aplique. POST /admin/courses/:id/publish valida árbol completo; POST /admin/courses/:id/archive oculta de catálogo. Al publicar, bloquear cambios en descendientes. Administrador también se autentica por Auth; no confiar rol enviado por app.
## Ejemplo de pregunta pública
```json
{"id":"uuid","type":"single_choice","prompt":"¿Qué imprime?","code":"print(2+3)","payload":{"options":[{"id":"a","text":"5"},{"id":"b","text":"23"}]}}
```
Respuesta enviada: {"question_id":"uuid","response":"a"}. Respuesta del servidor: {"correct":true,"correct_response":"a","explanation":"Suma dos enteros.","lives":5,"answered_count":1}. No se acepta XP ni user_id del cliente. Si se repite una solicitud de inicio mientras existe intento activo de la misma lección y modo, devolver ese intento; si es otro, 409 con id activo. Repaso inicia con mode=review y lesson_id, selecciona hasta cinco pendientes de esa lección. Si no hay pendientes, 409. En modo repaso no consumir vidas ni otorgar XP. Los recursos archivados siguen disponibles a inscritos para conservar progreso.
