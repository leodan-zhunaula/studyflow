import type { ApiResult } from '../../api/client'
import type { Settings } from '../../settings/types'
import type { Priority } from '../../types'
import { PRIORITY_CONFIG } from '../../utils/priorityStyles'
import { inputClass } from '../ui'
import { SettingRow, SettingsCard, SettingsGroup } from './SettingRow'
import { Toggle } from './Toggle'

// Configuración › General (pantalla 28 de Figma): valores por defecto al crear
// tareas y cómo se calculan.
interface GeneralSettingsProps {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
}

const PRIORITIES: Priority[] = ['high', 'medium', 'low']

export function GeneralSettings({ settings, update }: GeneralSettingsProps) {
  return (
    <SettingsCard id="general" title="General" description="Valores por defecto al crear tareas y cómo se calculan.">
      <SettingsGroup>Prioridad</SettingsGroup>
      <SettingRow
        id="general-auto"
        title="Calcular la prioridad por cercanía de la entrega"
        description="Alta si vence en 2 días o menos, Media hasta 7 días y Baja después. Puedes cambiarla a mano en cada tarea."
      >
        <Toggle checked={settings.autoPriority} onChange={(checked) => void update({ autoPriority: checked })} labelledBy="general-auto-label" describedBy="general-auto-desc" />
      </SettingRow>
      <SettingRow id="general-priority" title="Prioridad por defecto" description="Se usa si el cálculo automático está apagado.">
        <select
          aria-labelledby="general-priority-label"
          value={settings.defaultPriority}
          onChange={(event) => void update({ defaultPriority: event.target.value as Priority })}
          className={`${inputClass} w-auto`}
        >
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_CONFIG[priority].label}
            </option>
          ))}
        </select>
      </SettingRow>

      <SettingsGroup>Tareas nuevas</SettingsGroup>
      {/* La materia por defecto no es un ajuste: una tarea nueva siempre nace «Sin materia» (contrato § 2.4). */}
      <SettingRow id="general-subject" title="Materia por defecto" description="Solo el título es obligatorio; si no eliges materia, queda así.">
        <select aria-labelledby="general-subject-label" disabled value="" className={`${inputClass} w-auto`}>
          <option value="">Sin materia</option>
        </select>
      </SettingRow>
      <SettingRow id="general-endofday" title="Tareas con fecha y sin hora" description="Vencen al final del día (23:59). Si les pones hora, vencen a esa hora." />
      <SettingRow id="general-time" title="Formato de hora">
        <select
          aria-labelledby="general-time-label"
          value={settings.timeFormat}
          onChange={(event) => void update({ timeFormat: event.target.value as Settings['timeFormat'] })}
          className={`${inputClass} w-auto`}
        >
          <option value="24h">24 horas</option>
          <option value="12h">12 horas</option>
        </select>
      </SettingRow>
    </SettingsCard>
  )
}
