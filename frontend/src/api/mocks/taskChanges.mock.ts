import type { TaskChange } from '../taskChanges'

// Ejemplo con la forma EXACTA del contrato § 2.7, para construir y probar la pantalla 26
// mientras el backend no sirve `GET /tasks/:id/changes` (hito 5).
// Son las de Figma —una tuya y una que pisó Moodle—; la tuya trae dos campos en la misma versión.
export const MOCK_TASK_CHANGES: TaskChange[] = [
  {
    id: 'c1',
    versionId: 'v2',
    kind: 'mine',
    field: 'dueTime',
    moodleValue: '23:59',
    myValue: '20:00',
    changedAt: '2026-12-16T15:12:00.000Z',
  },
  {
    // Misma versión que la fila anterior (`v2`): editar fecha y hora a la vez es UN cambio con dos
    // renglones, no dos cambios (así lo agrupa la interfaz).
    id: 'c1b',
    versionId: 'v2',
    kind: 'mine',
    field: 'dueDate',
    moodleValue: '2026-12-20',
    myValue: '2026-12-18',
    changedAt: '2026-12-16T15:12:00.000Z',
  },
  {
    id: 'c2',
    versionId: 'v1',
    kind: 'moodleOverride',
    field: 'description',
    moodleValue: 'Sube el PDF. Nuevo plazo.',
    myValue: 'Sube el PDF al aula virtual con las capturas de Wireshark.',
    changedAt: '2026-12-12T20:58:00.000Z',
  },
]
