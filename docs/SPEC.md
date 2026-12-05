# SPEC — Requerimientos funcionales
| ID | Función | Criterio verificable |
|---|---|---|
| F01 | Registro | Email único normalizado, nombre 2–50 caracteres, contraseña 8–128, confirmación local; mensajes por campo |
| F02 | Sesión | Login, refresh rotatorio, logout; reinicio restaura sesión válida |
| F03 | Catálogo | Listar cursos publicados, inscripción idempotente, ruta ordenada |
| F04 | Lección | Teoría breve, cinco preguntas, explicación al contestar |
| F05 | Intentos | Un intento activo global por estudiante; reanudar; finalizar solo tras responder todas o agotar vidas |
| F06 | Progreso | Aprobar con al menos 4/5; siguiente lección desbloqueada; nunca retroceder al repetir |
| F07 | Repaso | Preguntas falladas pendientes; resolver sin bloquear curso ni otorgar XP repetido |
| F08 | Apuntes | Crear, listar, leer, editar, eliminar propios; título 1–100 y cuerpo 1–5000 |
| F09 | Biblioteca | Buscar conceptos publicados por curso y palabra; estado vacío |
| F10 | Perfil | Editar nombre y zona horaria IANA; consultar estadísticas |
| F11 | Tema | Claro, oscuro, sistema; persistir selección local |
| F12 | Admin | CRUD borradores de cursos/unidades/lecciones/preguntas; publicar tras validar contenido |
| F13 | Seguridad | Rechazar token inválido, acceso ajeno y rol insuficiente |
| F14 | Logros | Desbloquear automáticamente y mostrar fecha |
## Reglas
No acceso a lecciones bloqueadas por URL directa. El servidor decide resultados, XP, vidas y progreso. No se envían claves correctas antes de contestar. Publicación exige cinco preguntas válidas por lección y contenido teórico. Contenido publicado es inmutable en v1; correcciones mediante nueva versión de curso, conservando intentos históricos. Borrado físico solo de borradores no referenciados; archivar cursos publicados. No eliminación de usuarios en v1: perfil y logout disponibles, solicitud de eliminación administrativa fuera del MVP. Errores de red permiten reintentar sin duplicar efectos. La app no funciona plenamente sin conexión; mostrar aviso y conservar selección local hasta confirmar.
