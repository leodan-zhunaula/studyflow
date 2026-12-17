#!/bin/bash
# =============================================================================
# api-blackbox.sh — pruebas de caja negra contra la API real (auditoría de develop)
# =============================================================================
# Uso: docker compose up -d --build   y luego   bash docs/tecnica/auditoria/api-blackbox.sh
# (o B=http://localhost:3000/api para ir directo al backend sin nginx).
# CREA Y BORRA DATOS en la BD a la que apunta: úsalo solo con datos de prueba.
# Cada línea: OK/FAIL, código HTTP recibido y el caso. Detalle en AUDITORIA_DEVELOP.md.
# -----------------------------------------------------------------------------
B=${B:-http://localhost:8080/api}
TMP_BODY=$(mktemp)
r(){ local m=$1 p=$2 d=$3; if [ -n "$d" ]; then curl -s -o "$TMP_BODY" -w "%{http_code}" -X $m "$B$p" -H 'Content-Type: application/json' --data-raw "$d"; else curl -s -o "$TMP_BODY" -w "%{http_code}" -X $m "$B$p"; fi; }
t(){ local name=$1 exp=$2; shift 2; local code=$(r "$@"); local body=$(head -c 220 "$TMP_BODY"); if [ "$code" = "$exp" ]; then echo "OK   $code $name"; else echo "FAIL $code (esperado $exp) $name :: $body"; fi; }
t "health" 200 GET /health
t "lista materias" 200 GET /subjects
S1=$(curl -s -X POST $B/subjects -H 'Content-Type: application/json' -d '{"name":"Audit Redes","color":"rose"}' | sed -E 's/.*"id":"([^"]+)".*/\1/')
S2=$(curl -s -X POST $B/subjects -H 'Content-Type: application/json' -d '{"name":"Audit SO"}' | sed -E 's/.*"id":"([^"]+)".*/\1/')
echo "S1=$S1 S2=$S2"
t "materia duplicada (mayúsculas)" 409 POST /subjects '{"name":"audit redes"}'
t "materia nombre vacío" 400 POST /subjects '{"name":"   "}'
t "materia color inválido" 400 POST /subjects '{"name":"X1","color":"red"}'
t "materia name no string" 400 POST /subjects '{"name":123}'
t "materia id basura" 404 GET /subjects/no-es-uuid
t "materia uuid inexistente" 404 GET /subjects/99999999-9999-4999-8999-999999999999
t "PUT materia renombrar" 200 PUT /subjects/$S2 '{"name":"Audit Sistemas"}'
t "PUT materia a nombre repetido" 409 PUT /subjects/$S2 '{"name":"AUDIT REDES"}'
t "tarea solo título" 201 POST /tasks '{"title":"Solo titulo"}'
T0=$(sed -E 's/.*"id":"([^"]+)".*/\1/' "$TMP_BODY"); cat "$TMP_BODY"; echo
t "tarea completa con hora" 201 POST /tasks "{\"title\":\"Con hora\",\"subjectId\":\"$S1\",\"priority\":\"high\",\"dueDate\":\"2026-12-20\",\"dueTime\":\"08:30\"}"
T1=$(sed -E 's/.*"id":"([^"]+)".*/\1/' "$TMP_BODY")
t "tarea vacíos como null" 201 POST /tasks '{"title":"Vacios","subjectId":"","dueDate":"","dueTime":""}'
t "tarea título vacío" 400 POST /tasks '{"title":"  "}'
t "tarea sin cuerpo" 400 POST /tasks
t "tarea cuerpo array" 400 POST /tasks '[1]'
t "tarea JSON roto" 400 POST /tasks '{"title":'
t "tarea hora sin fecha" 400 POST /tasks '{"title":"x","dueTime":"10:00"}'
t "tarea hora 24:00" 400 POST /tasks '{"title":"x","dueDate":"2026-12-20","dueTime":"24:00"}'
t "tarea hora 8:30" 400 POST /tasks '{"title":"x","dueDate":"2026-12-20","dueTime":"8:30"}'
t "tarea 31 feb" 400 POST /tasks '{"title":"x","dueDate":"2026-02-31"}'
t "tarea 29 feb bisiesto 2028" 201 POST /tasks '{"title":"Bisiesto","dueDate":"2028-02-29"}'
t "tarea fecha número" 400 POST /tasks '{"title":"x","dueDate":20261220}'
t "tarea prioridad inválida" 400 POST /tasks '{"title":"x","priority":"urgent"}'
t "tarea materia inexistente" 400 POST /tasks '{"title":"x","subjectId":"99999999-9999-4999-8999-999999999999"}'
t "tarea materia id basura" 400 POST /tasks '{"title":"x","subjectId":"basura"}'
t "tarea title número" 400 POST /tasks '{"title":5}'
t "tarea completed string" 400 POST /tasks '{"title":"x","completed":"yes"}'
t "tarea título de 250 (borde)" 201 POST /tasks "{\"title\":\"$(head -c 250 /dev/zero | tr '\0' a)\"}"
t "tarea título de 251 (CP-005)" 400 POST /tasks "{\"title\":\"$(head -c 251 /dev/zero | tr '\0' a)\"}"
t "PUT título de 251 (CP-005)" 400 PUT /tasks/$T1 "{\"title\":\"$(head -c 251 /dev/zero | tr '\0' a)\"}"
t "GET tarea" 200 GET /tasks/$T1
t "GET tarea id basura" 404 GET /tasks/xyz
t "PUT quitar fecha quita hora" 200 PUT /tasks/$T1 '{"dueDate":null}'; grep -o '"dueTime":[^,]*' "$TMP_BODY"
t "PUT hora sin fecha" 400 PUT /tasks/$T1 '{"dueTime":"10:00"}'
t "PUT fecha+hora" 200 PUT /tasks/$T1 '{"dueDate":"2026-12-21","dueTime":"23:59"}'
t "PUT sin materia" 200 PUT /tasks/$T1 '{"subjectId":null}'
t "PUT título vacío" 400 PUT /tasks/$T1 '{"title":""}'
t "PUT id inexistente" 404 PUT /tasks/99999999-9999-4999-8999-999999999999 '{"title":"x"}'
t "PUT materia S1" 200 PUT /tasks/$T1 "{\"subjectId\":\"$S1\"}"
t "toggle" 200 PATCH /tasks/$T1/toggle; grep -o '"completed":[a-z]*' "$TMP_BODY"
t "toggle id basura" 404 PATCH /tasks/xx/toggle
t "filtro sin materia" 200 GET "/tasks?subjectId=none"; echo "   sin materia: $(grep -o '"subjectId":null' "$TMP_BODY" | wc -l) / $(grep -o '"id"' "$TMP_BODY" | wc -l)"
t "filtro subjectId basura" 200 GET "/tasks?subjectId=basura"
t "filtro completed=true" 200 GET "/tasks?completed=true"
t "filtro completed=foo" 400 GET "/tasks?completed=foo"
# CP-003 (2026-12-14): 400 ante valores o parámetros fuera de lo esperado
t "filtro completed=TRUE" 400 GET "/tasks?completed=TRUE"
t "filtro completed=false" 200 GET "/tasks?completed=false"
t "filtro completed repetido" 400 GET "/tasks?completed=true&completed=false"
t "parámetro con errata" 400 GET "/tasks?compelted=true"
t "subjectId con comillas" 400 GET "/tasks?subjectId=%27%20OR%201%3D1"
t "subjectId none" 200 GET "/tasks?subjectId=none"
t "priority como objeto" 400 GET "/tasks?priority%5B%24ne%5D=low"
t "query en ruta sin parámetros" 400 GET "/subjects?debug=1"
t "DELETE materia into sin merge" 400 DELETE "/subjects/99999999-9999-4999-8999-999999999999?into=x"
t "filtro priority mala" 400 GET "/tasks?priority=x"
t "borrar materia con tareas sin opción" 409 DELETE /subjects/$S1
t "borrar materia tasks=raro" 400 DELETE "/subjects/$S1?tasks=raro"
t "borrar materia merge sin into" 400 DELETE "/subjects/$S1?tasks=merge"
t "borrar materia merge en sí misma" 400 DELETE "/subjects/$S1?tasks=merge&into=$S1"
t "borrar materia merge into inexistente" 400 DELETE "/subjects/$S1?tasks=merge&into=99999999-9999-4999-8999-999999999999"
t "fusionar S1 en S2" 204 DELETE "/subjects/$S1?tasks=merge&into=$S2"
t "T1 ahora en S2" 200 GET /tasks/$T1; grep -o "\"subjectId\":\"$S2\"" "$TMP_BODY"
t "dejar S2 sin materia" 204 DELETE "/subjects/$S2?tasks=unassign"
t "T1 sin materia" 200 GET /tasks/$T1; grep -o '"subjectId":null' "$TMP_BODY"
t "reassign mismo" 400 PATCH /tasks/reassign-subject '{"fromSubjectId":"a","toSubjectId":"a"}'
t "reassign falta campo" 400 PATCH /tasks/reassign-subject '{}'
t "archivadas (retirado)" 404 GET /tasks/archived
t "confirm (retirado)" 404 POST /tasks/$T1/confirm
t "borrar tarea" 204 DELETE /tasks/$T0
t "borrar otra vez" 404 DELETE /tasks/$T0
t "settings GET" 200 GET /settings; cat "$TMP_BODY"; echo
t "settings autoDelete <3" 400 PUT /settings '{"missingTaskMode":"autoDelete","autoDeleteDays":2}'
t "settings autoDelete sin días" 400 PUT /settings '{"missingTaskMode":"autoDelete"}'
t "settings autoDelete 3" 200 PUT /settings '{"missingTaskMode":"autoDelete","autoDeleteDays":3}'
t "settings volver keep" 200 PUT /settings '{"missingTaskMode":"keep"}'; grep -o '"autoDeleteDays":[^,]*' "$TMP_BODY"
t "settings tz mala" 400 PUT /settings '{"timezone":"Marte/Base"}'
t "settings offsets vacíos" 400 PUT /settings '{"reminderOffsets":[]}'
t "settings offsets negativos" 400 PUT /settings '{"reminderOffsets":[-5]}'
t "settings ventana from>=to" 400 PUT /settings '{"reminderDelivery":{"mode":"window","from":"10:00","to":"09:00"}}'
t "settings hora mala" 400 PUT /settings '{"reminderDelivery":{"mode":"fixedTime","time":"25:00"}}'
t "settings campo desconocido" 200 PUT /settings '{"foo":1}'
t "settings timeFormat 12h" 200 PUT /settings '{"timeFormat":"12h"}'
t "settings cuerpo array" 400 PUT /settings '[]'
t "moodle status" 200 GET /moodle/status; cat "$TMP_BODY"; echo
t "no existe GET de la conexión (CP-002)" 404 GET /moodle/connection
# Primero lo que no depende de una URL guardada: cada intento cuenta para el
# límite de 10 por minuto.
t "moodle test sin config" 503 POST /moodle/connection/test
t "moodle sync sin config" 503 POST /moodle/sync
t "moodle PUT http" 400 PUT /moodle/connection '{"url":"http://evil.example.com/x.ics"}'
t "moodle PUT vacía" 400 PUT /moodle/connection '{"url":""}'
t "moodle PUT localhost https" 400 PUT /moodle/connection '{"url":"https://127.0.0.1/x.ics"}'
t "moodle PUT metadata IP" 400 PUT /moodle/connection '{"url":"https://169.254.169.254/latest"}'
# CP-004 (2026-12-14): el campo de la URL no sirve para visitar destinos internos
t "moodle PUT nombre del contenedor db" 400 PUT /moodle/connection '{"url":"https://db/calendar/export_execute.php?userid=1&authtoken=abc"}'
t "moodle PUT puerto 5432" 400 PUT /moodle/connection '{"url":"https://aulavirtual.ejemplo.edu:5432/calendar/export_execute.php?userid=1&authtoken=abc"}'
t "moodle PUT no es URL de calendario" 400 PUT /moodle/connection '{"url":"https://aulavirtual.ejemplo.edu/login/index.php"}'
# localtest.me es un dominio PÚBLICO que resuelve a 127.0.0.1: pasa las reglas
# de forma y lo para la comprobación de la IP real (en el log: «blocked»; en un
# entorno sin DNS externo, «network»). Mismo 400 y mismo mensaje en ambos casos.
t "moodle test dominio público -> 127.0.0.1" 400 POST /moodle/connection/test '{"url":"https://localtest.me/calendar/export_execute.php?userid=1&authtoken=abc"}'
t "moodle DELETE" 204 DELETE /moodle/connection
t "ruta inexistente" 404 GET /nada
# Límite de 10 descargas de Moodle por cuenta y minuto (protección de rutas).
# Las peticiones anteriores ya gastaron parte; insistimos hasta ver el 429.
for i in $(seq 1 12); do
  code=$(curl -s -o "$TMP_BODY" -w '%{http_code}' -X POST "$B/moodle/sync")
  [ "$code" = 429 ] && break
done
if [ "$code" = 429 ]; then echo "OK   429 límite de intentos de Moodle"; else echo "FAIL $code (esperado 429) límite de intentos de Moodle"; fi
