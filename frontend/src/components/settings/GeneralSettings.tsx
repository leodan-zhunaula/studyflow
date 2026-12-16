import type { ApiResult } from '../../api/client'
import type { Settings } from '../../settings/types'
import type { Priority } from '../../types'
import { PRIORITY_CONFIG } from '../../utils/priorityStyles'
import { compactFieldClass } from '../ui'
import { Combo, type ComboOption } from '../Combo'
import { SettingRow, SettingsCard, SettingsGroup } from './SettingRow'
import { Toggle } from './Toggle'

// Configuración › General (pantalla 28 de Figma): valores por defecto al crear
// tareas y cómo se calculan.
interface GeneralSettingsProps {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
}


const PRIORITY_OPTIONS: Array<ComboOption<Priority>> = [
  { id: 'high', label: PRIORITY_CONFIG.high.label, description: 'Aparece primero en Hoy y Próximas', dotClass: PRIORITY_CONFIG.high.dotClass },
  { id: 'medium', label: PRIORITY_CONFIG.medium.label, description: 'La predeterminada', dotClass: PRIORITY_CONFIG.medium.dotClass },
  { id: 'low', label: PRIORITY_CONFIG.low.label, description: 'Para lo que puede esperar', dotClass: PRIORITY_CONFIG.low.dotClass },
]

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
        {/* Combo (y no un <select>): Figma 71 da una descripción a cada opción y el nativo no
            las admite. El resto de listas cortas sigue con <select> hasta que se migren. */}
        <Combo
          id="general-priority-combo"
          label="Prioridad por defecto"
          value={settings.defaultPriority}
          options={PRIORITY_OPTIONS}
          onChange={(priority) => void update({ defaultPriority: priority })}
          footer="Solo se usa si el cálculo automático está apagado."
          className="w-44"
        />
      </SettingRow>

      <SettingsGroup>Tareas nuevas</SettingsGroup>
      {/* La materia por defecto no es un ajuste: una tarea nueva siempre nace «Sin materia» (contrato § 2.4). */}
      <SettingRow id="general-subject" title="Materia por defecto" description="Solo el título es obligatorio; si no eliges materia, queda así.">
        <select aria-labelledby="general-subject-label" disabled value="" className={compactFieldClass}>
          <option value="">Sin materia</option>
        </select>
      </SettingRow>
      <SettingRow id="general-endofday" title="Tareas con fecha y sin hora" description="Vencen al final del día (23:59). Si les pones hora, vencen a esa hora." />
      <SettingRow id="general-time" title="Formato de hora">
        <select
          aria-labelledby="general-time-label"
          value={settings.timeFormat}
          onChange={(event) => void update({ timeFormat: event.target.value as Settings['timeFormat'] })}
          className={compactFieldClass}
        >
          <option value="24h">24 horas</option>
          <option value="12h">12 horas</option>
        </select>
      </SettingRow>
    </SettingsCard>
  )
}
