import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { AREA_LABELS, DAY_PART_LABELS, type DayPart, type Habit, type HealthMetric, type LifeArea } from '@/types/personal'
import { ColorPicker, Field } from './PersonalUI'

export const controlClass = 'flex min-h-11 w-full rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

const DURATION_PRESETS = [7, 14, 21, 30, 60, 90, 100, 365]

export function HabitDialog({ initial, onClose }: { initial: Habit | null; onClose: (habit: Habit | null) => void }) {
  const { habits, goals, setSettings } = usePersonal()
  const initialDuration = initial?.durationDays ?? 7
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? '#a78bfa')
  const [kind, setKind] = useState<'build' | 'quit'>(initial?.kind ?? 'build')
  const [target, setTarget] = useState(String(initial?.target ?? 1))
  const [unit, setUnit] = useState(initial?.unit ?? 'раз')
  const [goalDays, setGoalDays] = useState(String(initial?.goalDays ?? 7))
  const [durationPreset, setDurationPreset] = useState(DURATION_PRESETS.includes(initialDuration) ? String(initialDuration) : 'custom')
  const [durationDays, setDurationDays] = useState(String(initialDuration))
  const [area, setArea] = useState<LifeArea>(initial?.area ?? 'personal')
  const [dayPart, setDayPart] = useState<DayPart>(initial?.dayPart ?? 'morning')
  const [goalId, setGoalId] = useState(initial?.goalId ?? '')
  const [timerEnabled, setTimerEnabled] = useState(initial?.timer?.enabled ?? false)
  const [timerMode, setTimerMode] = useState<'stopwatch' | 'pomodoro'>(initial?.timer?.mode ?? 'pomodoro')
  const [focusMinutes, setFocusMinutes] = useState(String(initial?.timer?.focusMinutes ?? 25))
  const [breakMinutes, setBreakMinutes] = useState(String(initial?.timer?.breakMinutes ?? 5))
  const [healthMetric, setHealthMetric] = useState<HealthMetric>(initial?.health?.metric ?? 'steps')
  const [healthThreshold, setHealthThreshold] = useState(String(initial?.health?.threshold ?? 10000))
  const [healthEnabled, setHealthEnabled] = useState(Boolean(initial?.health))
  const [reminderEnabled, setReminderEnabled] = useState(initial?.reminder?.enabled ?? false)
  const [reminderTime, setReminderTime] = useState(initial?.reminder?.time ?? '')
  const [afterHabitId, setAfterHabitId] = useState(initial?.reminder?.afterHabitId ?? '')
  const [onlyIncomplete, setOnlyIncomplete] = useState(initial?.reminder?.onlyIfIncomplete ?? true)
  const [location, setLocation] = useState(initial?.reminder?.location)
  const [error, setError] = useState('')
  const numericDuration = Number(durationDays)
  const durationValid = Number.isInteger(numericDuration) && numericDuration >= 1 && numericDuration <= 3650

  const save = () => {
    const numericTarget = Number(target)
    if (!name.trim()) return setError('Введите название привычки')
    if (!durationValid) return setError('Введите целое число от 1 до 3650.')
    if (!Number.isFinite(numericTarget) || numericTarget < 0) return setError('Цель должна быть неотрицательным числом')
    if (timerEnabled && (Number(focusMinutes) < 1 || Number(breakMinutes) < 0)) return setError('Проверьте длительность таймера')
    onClose({
      id: initial?.id ?? genId('habit'), name: name.trim(), color, goalDays: Number(goalDays), durationDays: numericDuration,
      createdAt: initial?.createdAt ?? new Date().toISOString(), kind, target: numericTarget,
      unit: unit.trim() || 'раз', area, dayPart, goalId: goalId || undefined, paused: initial?.paused,
      timer: timerEnabled ? { enabled: true, mode: timerMode, focusMinutes: Number(focusMinutes), breakMinutes: Number(breakMinutes) } : undefined,
      health: healthEnabled ? { metric: healthMetric, threshold: Number(healthThreshold) || 1 } : undefined,
      reminder: reminderEnabled ? { enabled: true, time: reminderTime || undefined, afterHabitId: afterHabitId || undefined, onlyIfIncomplete: onlyIncomplete, location } : undefined,
    })
  }

  const locate = () => {
    if (!navigator.geolocation) return setError('Геолокация не поддерживается браузером')
    navigator.geolocation.getCurrentPosition((position) => {
      setLocation({ label: 'Текущее место', lat: position.coords.latitude, lng: position.coords.longitude, radiusMeters: 250 })
      setSettings((current) => ({ ...current, locationEnabled: true }))
    }, () => setError('Не удалось получить геопозицию. Разрешите доступ в браузере.'), { timeout: 8000 })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose(null)}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{initial ? 'Настроить привычку' : 'Новая привычка'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4 py-2">
          <div className="sm:col-span-2"><Field label="Название"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Например, 10 000 шагов" /></Field></div>
          <div className="sm:col-span-2"><Field label="Цвет"><ColorPicker value={color} onChange={setColor} /></Field></div>
          <Field label="Тип"><select className={controlClass} value={kind} onChange={(e) => setKind(e.target.value as 'build' | 'quit')}><option value="build">Развить полезную</option><option value="quit">Ограничить вредную</option></select></Field>
          <Field label="Дней в неделю"><select className={controlClass} value={goalDays} onChange={(e) => setGoalDays(e.target.value)}>{[1,2,3,4,5,6,7].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>
          <div className="space-y-3">
            <Field label="Срок привычки"><select className={controlClass} value={durationPreset} onChange={(e) => { setDurationPreset(e.target.value); if (e.target.value !== 'custom') setDurationDays(e.target.value) }}>{DURATION_PRESETS.map((days) => <option key={days} value={days}>{days} дней</option>)}<option value="custom">Свой срок</option></select></Field>
            {durationPreset === 'custom' && <Field label="Свой срок, дней" hint="Целое число от 1 до 3650"><Input id="h-duration-custom" type="number" min="1" max="3650" step="1" inputMode="numeric" value={durationDays} onChange={(e) => setDurationDays(e.target.value)} aria-invalid={!durationValid} /></Field>}
          </div>
          <Field label={kind === 'quit' ? 'Дневной лимит (0 — полный отказ)' : 'Цель на день'}><Input type="number" min="0" step="any" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Единица"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="шагов, минут, страниц" /></Field>
          <Field label="Сфера жизни"><select className={controlClass} value={area} onChange={(e) => setArea(e.target.value as LifeArea)}>{Object.entries(AREA_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
          <Field label="Часть дня"><select className={controlClass} value={dayPart} onChange={(e) => setDayPart(e.target.value as DayPart)}>{Object.entries(DAY_PART_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label="Связанная годовая цель"><select className={controlClass} value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Без связи</option>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></Field></div>

          <section className="sm:col-span-2 rounded-xl border border-border p-4 space-y-4">
            <label className="flex items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={timerEnabled} onChange={(e) => setTimerEnabled(e.target.checked)} /><span><b className="text-sm">Таймер и Pomodoro</b><span className="block text-xs text-muted-foreground">Фактическое время попадёт в дневник и статистику</span></span></label>
            {timerEnabled && <div className="grid sm:grid-cols-3 gap-3"><Field label="Режим"><select className={controlClass} value={timerMode} onChange={(e) => setTimerMode(e.target.value as 'stopwatch' | 'pomodoro')}><option value="pomodoro">Pomodoro</option><option value="stopwatch">Секундомер</option></select></Field><Field label="Фокус, мин"><Input type="number" min="1" value={focusMinutes} onChange={(e) => setFocusMinutes(e.target.value)} /></Field><Field label="Перерыв, мин"><Input type="number" min="0" value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} /></Field></div>}
          </section>

          <section className="sm:col-span-2 rounded-xl border border-border p-4 space-y-4">
            <label className="flex items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={healthEnabled} onChange={(e) => setHealthEnabled(e.target.checked)} /><span><b className="text-sm">Автоотметка из Health/CSV</b><span className="block text-xs text-muted-foreground">Без прямого подключения к медицинским сервисам</span></span></label>
            {healthEnabled && <div className="grid sm:grid-cols-2 gap-3"><Field label="Показатель"><select className={controlClass} value={healthMetric} onChange={(e) => setHealthMetric(e.target.value as HealthMetric)}><option value="steps">Шаги</option><option value="sleep">Сон, часы</option><option value="water">Вода, литры</option><option value="workout">Тренировка, минуты</option></select></Field><Field label="Порог для выполнения"><Input type="number" min="0" value={healthThreshold} onChange={(e) => setHealthThreshold(e.target.value)} /></Field></div>}
          </section>

          <section className="sm:col-span-2 rounded-xl border border-border p-4 space-y-4">
            <label className="flex items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={reminderEnabled} onChange={(e) => setReminderEnabled(e.target.checked)} /><span><b className="text-sm">Умное напоминание</b><span className="block text-xs text-muted-foreground">Пока сайт открыт: по времени, цепочке или месту</span></span></label>
            {reminderEnabled && <>
              <div className="grid sm:grid-cols-2 gap-3"><Field label="Время"><Input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} /></Field><Field label="После другой привычки"><select className={controlClass} value={afterHabitId} onChange={(e) => setAfterHabitId(e.target.value)}><option value="">Не выбрано</option>{habits.filter((habit) => habit.id !== initial?.id).map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select></Field></div>
              <label className="flex items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} /><span className="text-sm">Только если ещё не выполнено</span></label>
              <div className="flex items-center gap-3 flex-wrap"><Button type="button" variant="outline" onClick={locate}><MapPin className="w-4 h-4" /> {location ? 'Обновить место' : 'Использовать текущее место'}</Button>{location && <span className="text-xs text-muted-foreground">Радиус 250 м · координаты сохранены локально</span>}</div>
            </>}
          </section>
        </div>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {!durationValid && <p role="alert" className="text-sm text-red-300">Введите целое число от 1 до 3650.</p>}
        <DialogFooter><Button variant="outline" onClick={() => onClose(null)}>Отмена</Button><Button onClick={save} disabled={!name.trim() || !durationValid}>{initial ? 'Сохранить' : 'Создать привычку'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
