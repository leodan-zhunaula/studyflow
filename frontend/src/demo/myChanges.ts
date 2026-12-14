// DEMO: historial «Mis cambios» de una tarea importada (pantalla 26). Llegará con el hito 5
// (`GET /tasks/:id/changes`, `POST /tasks/:id/revert`, `Task.hasLocalChanges`).
export interface DemoChange {
  id: string
  when: string
  text: string
}

export const DEMO_MY_CHANGES: DemoChange[] = [
  { id: 'c1', when: 'Hoy 10:12', text: 'Cambiaste la fecha: Hoy 23:59 → Hoy 20:00 (para entregar antes).' },
  { id: 'c2', when: '12 dic 15:58', text: 'Moodle actualizó la descripción. Se aplicó su versión y se guardó la tuya aquí.' },
]
