# Modelo PostgreSQL
Usar UUID generados por PostgreSQL, timestamptz UTC, FK dentro de cada esquema, NOT NULL por defecto salvo indicación. Migraciones SQL numeradas, transaccionales, ejecutadas una vez por rol migrator; no crear tablas al arrancar APIs.
## Esquema auth
- users: id UUID PK, email text UNIQUE (minúsculas), password_hash text, display_name text, role text CHECK student/admin, timezone text default America/Mexico_City, created_at, updated_at.
- sessions: id UUID PK, user_id FK users, refresh_hash text UNIQUE, expires_at, revoked_at nullable, created_at, rotated_from UUID nullable FK sessions (cadena de rotación; mantener id de familia en family_id UUID), family_id UUID. Índice user_id, family_id.
## Esquema learning
- user_stats: user_id UUID PK, xp int >=0 default 0, lives int 0..5 default 5, lives_updated_at, streak int >=0, last_study_date date nullable, coins int >=0 default 0.
- courses: id UUID PK, slug text, version int >0, title, description, language, status draft/published/archived, UNIQUE(slug,version).
- units: id PK, course_id FK, position int >0, title, UNIQUE(course_id,position).
- lessons: id PK, unit_id FK, position int >0, title, theory text, UNIQUE(unit_id,position).
- questions: id PK, lesson_id FK, position int >0, type text, prompt text, code text nullable, payload jsonb, answer_key jsonb, explanation text, UNIQUE(lesson_id,position).
- enrollments: user_id UUID, course_id FK, created_at, PK(user_id,course_id).
- lesson_progress: user_id UUID, lesson_id FK, best_score int 0..100, passed_at nullable, updated_at, PK(user_id,lesson_id).
- attempts: id UUID PK, user_id UUID, lesson_id FK, mode lesson/review, status active/passed/failed/abandoned, started_at, finished_at nullable, score int nullable, xp_awarded int default 0, question_ids jsonb (orden congelado). Índice único parcial (user_id) WHERE status='active' para evitar vidas simultáneas.
- user_answers: attempt_id FK, question_id FK, response jsonb, correct bool, created_at, PK(attempt_id,question_id).
- review_items: user_id UUID, question_id FK, missed_at, resolved_at nullable, PK(user_id,question_id).
- concepts: id PK, course_id FK, title, definition, example nullable.
- notes: id PK, user_id UUID, title, body, created_at, updated_at; índice (user_id,updated_at).
- achievements: id PK, code UNIQUE, title, description.
- user_achievements: user_id UUID, achievement_id FK, earned_at, PK(user_id,achievement_id).
## Consistencia
Bloquear user_stats con SELECT FOR UPDATE antes de modificar vidas o XP; después bloquear intento. Responder y registrar error/vida en misma transacción. Finalizar y actualizar progreso, XP, racha y logros en una transacción. PK de respuestas impide duplicados; repetir misma respuesta devuelve resultado persistido, diferente devuelve 409. Finalizar repetido devuelve resultado ya guardado. Índices en FK y user_id de consultas frecuentes. Evitar SQL concatenado, usar parámetros Bun SQL. No usar FK entre esquemas; no borrar usuarios físicamente en MVP. Respaldos y restauración probada antes de producción.
## Roles
migrator DDL ambos esquemas; auth_runtime CRUD auth; learning_runtime CRUD learning; sin superusuario ni acceso a esquema ajeno. Revocar acceso público de esquemas y tablas. Semillas educativas separadas de migraciones; administrador creado con comando seguro de Auth, nunca contraseña fija.
