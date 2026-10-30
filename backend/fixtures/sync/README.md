# Calendarios de prueba para la sincronización con Moodle

Simulan tres sincronizaciones seguidas del mismo calendario. Todas las fechas son
de día completo (`VALUE=DATE`) para que el resultado no dependa de la zona
horaria. Los usa `src/moodle.sync-rules.test.ts`.

| UID | 1-inicial.ics | 2-siguiente.ics | 3-reaparece.ics | Caso |
|---|---|---|---|---|
| 2000 Lectura | 1 nov | — | — | **Desaparece fuera de la ventana**: no se archiva |
| 2001 Entrega 1 | 5 nov | 7 nov, título, descripción y materia nuevos | igual que en 2 | **Cambiada**: se actualiza |
| 2002 Foro 2 | 10 nov | — | 10 nov | **Desaparecida** (dentro de la ventana): se archiva; en 3 **reaparece** y sale del archivo |
| 2003 Cuestionario 3 | 15 nov | 15 nov | 15 nov | **Completada** a mano entre 1 y 2: no se recrea y sigue completada |
| 2004 Taller 4 | 20 nov | 20 nov | 20 nov | **Borrada** a mano entre 1 y 2: no se recrea |
| 2006 Proyecto final | — | 25 nov | 25 nov | **Nueva**: se crea |

Ventana de cada calendario (primera y última fecha): 1-inicial = 1–20 nov,
2-siguiente = 7–25 nov. Por eso en la segunda sincronización 2002 (10 nov) se
archiva y 2000 (1 nov) no.

`vacio.ics` es un calendario válido sin eventos: no debe archivar nada.

Para probarlos en local a mano, copia uno sobre `fixtures/moodle-sample.ics`
(el feed de ejemplo que sirve `/api/dev/moodle-sample.ics`), pulsa
«Sincronizar ahora» y repite con el siguiente. Al terminar, deja el ejemplo
como estaba con `git checkout fixtures/moodle-sample.ics`.
