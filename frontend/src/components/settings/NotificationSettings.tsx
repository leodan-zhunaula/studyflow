import { useState } from 'react'
import type { ApiResult } from '../../api/client'
import type { ReminderDelivery, Settings } from '../../settings/types'
import { validateSettings } from '../../utils/settingsRules'
import { Badge } from '../Badge'
import { fieldErrorTextClass, compactFieldClass, secondaryButtonClass } from '../ui'
import { CardIcon, RadioCard } from './RadioCard'
import { Combo } from '../Combo'
import { SettingRow, SettingsCard, SettingsGroup } from './SettingRow'
import { Toggle } from './Toggle'
import { OFFSET_PRESETS, TIME_OPTIONS, describeOffsets, findOffsetPreset } from './reminderOptions'

// =============================================================================
// NotificationSettings — Configuración › Notificaciones (pantalla 20 de Figma)
// =============================================================================
// Dónde recibir avisos (dentro de la app o también fuera), cuánto antes y a qué
// hora (hora específica o ventana horaria). Los avisos los genera el backend
// (hito 6); aquí solo se guardan las preferencias.
// -----------------------------------------------------------------------------

interface NotificationSettingsProps {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
}

// Opciones de una hora; si la guardada no está en la lista (p. ej. 20:15), se añade.
function TimeSelect({ value, onChange, label, disabled }: { value: string; onChange: (value: string) => void; label: string; disabled?: boolean }) {
  const options = TIME_OPTIONS.includes(value) ? TIME_OPTIONS : [...TIME_OPTIONS, value].sort()
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={compactFieldClass}>
      {options.map((time) => (
        <option key={time} value={time}>
          {time}
        </option>
      ))}
    </select>
  )
}

type BrowserPermission = NotificationPermission | 'unsupported'

export function NotificationSettings({ settings, update }: NotificationSettingsProps) {
  const external = settings.notificationChannel === 'inAndOut'
  const delivery = settings.reminderDelivery
  // Lo último elegido en cada modo, para no perderlo al alternar entre ellos.
  const [fixedTime, setFixedTime] = useState(delivery.mode === 'fixedTime' ? delivery.time : '20:00')
  const [windowRange, setWindowRange] = useState(delivery.mode === 'window' ? { from: delivery.from, to: delivery.to } : { from: '08:00', to: '21:00' })
  const [deliveryError, setDeliveryError] = useState('')
  const [permission, setPermission] = useState<BrowserPermission>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)

  function saveDelivery(next: ReminderDelivery) {
    const message = validateSettings({ reminderDelivery: next }, settings)
    if (message) {
      // No se envía: sería inválido. Decimos qué sigue vigente para que no haya dudas.
      const kept = settings.reminderDelivery.mode === 'window' ? ` Sigue guardada la ventana ${settings.reminderDelivery.from}–${settings.reminderDelivery.to}.` : ''
      return setDeliveryError(message + kept)
    }
    setDeliveryError('')
    void update({ reminderDelivery: next })
  }

  function changeWindow(patch: Partial<{ from: string; to: string }>) {
    const range = { ...windowRange, ...patch }
    setWindowRange(range)
    saveDelivery({ mode: 'window', ...range })
  }

  async function askBrowserPermission() {
    if (typeof Notification === 'undefined') return
    setPermission(await Notification.requestPermission())
  }

  const preset = findOffsetPreset(settings.reminderOffsets)
  // Id del valor «no es ninguno de los presets».
  const CUSTOM_OFFSETS = '__custom'

  return (
    <SettingsCard id="notifications" title="Notificaciones" description="Elige dónde y cuándo quieres que StudyFlow te recuerde tus entregas.">
      <SettingsGroup>Dónde recibir avisos</SettingsGroup>
      <div role="radiogroup" aria-label="Dónde recibir avisos" className="grid gap-3 sm:grid-cols-2">
        <RadioCard
          name="channel"
          checked={!external}
          onChange={() => void update({ notificationChannel: 'inApp' })}
          icon={<CardIcon path="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />}
          title="Solo dentro de StudyFlow"
          description="Avisos emergentes y lista de notificaciones mientras tienes la app abierta."
        />
        <RadioCard
          name="channel"
          checked={external}
          onChange={() => void update({ notificationChannel: 'inAndOut' })}
          icon={<CardIcon path="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />}
          title="Dentro y fuera de la app"
          description="Además, notificaciones del navegador aunque la pestaña esté cerrada. Más adelante: app móvil."
        />
      </div>

      <SettingsGroup>Canales externos · se activan al elegir «dentro y fuera de la app»</SettingsGroup>
      <SettingRow
        id="notif-browser"
        title="Notificaciones del navegador"
        description={
          permission === 'granted'
            ? 'Permitidas en este navegador.'
            : permission === 'denied'
              ? 'Bloqueadas en este navegador: cámbialo en la configuración del sitio.'
              : permission === 'unsupported'
                ? 'Este navegador no admite notificaciones.'
                : 'El navegador te pedirá permiso la primera vez.'
        }
      >
        <button type="button" disabled={!external || permission !== 'default'} onClick={askBrowserPermission} className={secondaryButtonClass}>
          {permission === 'granted' ? 'Permitidas' : 'Permitir'}
        </button>
      </SettingRow>
      <SettingRow id="notif-mail" title={<>Correo electrónico · <Badge tone="warning">Próximamente</Badge></>} description="Resumen diario de entregas. Requiere iniciar sesión (hito de autenticación)." />
      <SettingRow id="notif-mobile" title={<>App móvil · <Badge tone="warning">Próximamente</Badge></>} description="Notificaciones push en el teléfono cuando exista la app." />

      <SettingsGroup>Recordatorios</SettingsGroup>
      <SettingRow id="notif-offsets" title="Cuánto antes avisarme" description="Cada opción programa uno o varios avisos. En cada tarea puedes cambiarlo.">
        <Combo
          id="notif-offsets-combo"
          label="Cuánto antes avisarme"
          value={preset ? preset.label : CUSTOM_OFFSETS}
          options={[
            // Si lo guardado no es ninguno de los presets (editado por la API), se muestra tal cual
            // en vez de fingir que está elegido otro.
            ...(preset ? [] : [{ id: CUSTOM_OFFSETS, label: describeOffsets(settings.reminderOffsets), description: 'Valor personalizado' }]),
            ...OFFSET_PRESETS.map((p) => ({ id: p.label, label: p.label })),
          ]}
          onChange={(label) => {
            const chosen = OFFSET_PRESETS.find((p) => p.label === label)
            if (chosen) void update({ reminderOffsets: chosen.minutes })
          }}
          className="w-64"
        />
      </SettingRow>

      <div className="py-4">
        <p id="notif-time-label" className="text-label text-text-primary">
          A qué hora recibirlos
        </p>
        <p className="mt-0.5 text-body-small text-text-secondary">Los avisos de «1 hora antes» siempre llegan a su hora; esto aplica a los de días previos.</p>
        <div role="radiogroup" aria-labelledby="notif-time-label" className="mt-3 grid gap-x-3 gap-y-2 sm:grid-cols-2">
          <RadioCard
            name="delivery"
            checked={delivery.mode === 'fixedTime'}
            onChange={() => saveDelivery({ mode: 'fixedTime', time: fixedTime })}
            icon={<CardIcon path="M12 8v4l3 3M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
            title="Hora específica"
            description="Todos los recordatorios de días previos llegan a la misma hora."
          />
          <RadioCard
            name="delivery"
            checked={delivery.mode === 'window'}
            onChange={() => saveDelivery({ mode: 'window', ...windowRange })}
            icon={<CardIcon path="M12 6v6l4 2M12 3a9 9 0 100 18 9 9 0 000-18z" />}
            title="Ventana horaria"
            description="Solo entre estas horas. Si un aviso cae fuera, llega al empezar la ventana siguiente."
          />
          <div className="flex items-center gap-2 pl-1">
            <span className="text-body-small text-text-secondary">Hora</span>
            <TimeSelect
              label="Hora del recordatorio"
              value={fixedTime}
              disabled={delivery.mode !== 'fixedTime'}
              onChange={(time) => {
                setFixedTime(time)
                saveDelivery({ mode: 'fixedTime', time })
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-1">
            <span className="text-body-small text-text-secondary">Entre</span>
            <TimeSelect label="Inicio de la ventana" value={windowRange.from} disabled={delivery.mode !== 'window'} onChange={(from) => changeWindow({ from })} />
            <span className="text-body-small text-text-secondary">a</span>
            <TimeSelect label="Fin de la ventana" value={windowRange.to} disabled={delivery.mode !== 'window'} onChange={(to) => changeWindow({ to })} />
          </div>
        </div>
        {deliveryError && (
          <p role="alert" className={fieldErrorTextClass}>
            {deliveryError}
          </p>
        )}
      </div>

      <SettingRow id="notif-overdue" title="Avisar de tareas vencidas" description="Una vez al día, a las 8:00, mientras sigan sin completar.">
        <Toggle checked={settings.overdueDailyAlert} onChange={(checked) => void update({ overdueDailyAlert: checked })} labelledBy="notif-overdue-label" describedBy="notif-overdue-desc" />
      </SettingRow>
      <SettingRow id="notif-sync" title="Avisar cuando Moodle sincroniza o hay algo que revisar" description="Te dice qué cambió y qué quedó pendiente en Moodle › Revisión.">
        <Toggle checked={settings.syncAlerts} onChange={(checked) => void update({ syncAlerts: checked })} labelledBy="notif-sync-label" describedBy="notif-sync-desc" />
      </SettingRow>

      <SettingsGroup>Vista previa</SettingsGroup>
      <div className="max-w-sm rounded-md border border-border-subtle bg-bg-surface p-4 shadow-sm" role="img" aria-label="Vista previa de un aviso: Recordatorio en 1 hora, Informe de laboratorio de Redes, entrega hoy a las 23:59">
        <p className="text-overline uppercase text-accent-text">Recordatorio · en 1 hora</p>
        <p className="mt-1 text-card-title text-text-primary">Informe de laboratorio de Redes</p>
        <p className="text-body-small text-text-secondary">Entrega hoy a las 23:59</p>
      </div>
    </SettingsCard>
  )
}
