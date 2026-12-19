import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLocalState } from '@/hooks/use-local-state'
import {
  addMonths, dayISO, formatDayLong, monthGrid, MONTHS_NOM, sameDay, weekdayShort, WEEKDAYS_SHORT,
} from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const EVENT_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
]

interface PlannedEvent {
  id: string
  title: string
  date: string // yyyy-mm-dd
  start: string | null // "HH:MM"
  end: string | null
  color: string
}

function timeLabel(e: PlannedEvent) {
  if (!e.start) return 'Весь день'
  return e.end ? `${e.start}–${e.end}` : e.start
}

export default function PlannerPage() {
  const [events, setEvents] = useLocalState<PlannedEvent[]>('bfa-events-v1', [])
  const [anchor, setAnchor] = useState(() => new Date())
  const [selected, setSelected] = useState(() => new Date())

  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [color, setColor] = useState(EVENT_COLORS[0].value)

  const today = new Date()
  const grid = useMemo(() => monthGrid(anchor), [anchor])
  const selectedISO = dayISO(selected)

  const eventsOfDay = (iso: string) =>
    events.filter((e) => e.date === iso).sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'))

  const addEvent = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    setEvents((prev) => [
      ...prev,
      { id: genId('evt'), title: trimmed, date: selectedISO, start: start || null, end: start ? end || null : null, color },
    ])
    setTitle('')
    setStart('')
    setEnd('')
  }

  const removeEvent = (id: string) => setEvents((prev) => prev.filter((e) => e.id !== id))

  const selEvents = eventsOfDay(selectedISO)

  return (
    <CabinetLayout>
      <PageHeader
        title="Персональный планер"
        description="Календарь событий: выберите день и добавьте планы с временем или на весь день"
      />

      {/* Переключение месяца */}
      <div className="flex items-center gap-2 mb-5">
        <Button variant="outline" size="icon" aria-label="Предыдущий месяц" onClick={() => setAnchor((a) => addMonths(a, -1))}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Следующий месяц" onClick={() => setAnchor((a) => addMonths(a, 1))}>
          <ChevronRight className="w-4 h-4" />
        </Button>
        <div className="font-display font-bold text-lg ml-1 capitalize">{MONTHS_NOM[anchor.getMonth()]} {anchor.getFullYear()}</div>
        {!sameDay(anchor, today) && (
          <Button variant="outline" size="sm" className="ml-2" onClick={() => { setAnchor(new Date()); setSelected(new Date()) }}>
            Сегодня
          </Button>
        )}
      </div>

      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
        {/* Сетка месяца */}
        <div className="bf-card p-4">
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS_SHORT.map((d) => (
              <div key={d} className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {grid.map((d) => {
              const iso = dayISO(d)
              const inMonth = d.getMonth() === anchor.getMonth()
              const isToday = sameDay(d, today)
              const isSelected = sameDay(d, selected)
              const dayEvents = eventsOfDay(iso)
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelected(d)}
                  className={cn(
                    'min-h-[74px] sm:min-h-[88px] border border-border/50 p-1.5 text-left transition-colors cursor-pointer flex flex-col',
                    inMonth ? 'hover:bg-accent/40' : 'opacity-35 hover:opacity-60',
                    isSelected && 'bg-accent/50',
                  )}
                >
                  <span
                    className={cn(
                      'w-7 h-7 flex items-center justify-center text-[13px] font-semibold rounded-full self-start',
                      isToday && 'bg-gradient-to-br from-[hsl(262,95%,76%)] to-[hsl(290,85%,58%)] text-white shadow-[0_0_14px_-2px_hsl(272,90%,60%/0.7)]',
                    )}
                  >
                    {d.getDate()}
                  </span>
                  <div className="mt-auto space-y-0.5 w-full">
                    {dayEvents.slice(0, 2).map((e) => (
                      <div
                        key={e.id}
                        className="truncate rounded px-1 py-px text-[10px] font-medium text-[#0b0614]"
                        style={{ background: e.color }}
                        title={e.title}
                      >
                        {e.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] text-muted-foreground pl-1">+{dayEvents.length - 2}</div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Панель дня */}
        <div className="space-y-5">
          <div className="bf-card p-5">
            <div className="flex items-center justify-between mb-1">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{weekdayShort(selected)}</div>
                <div className="font-display font-bold text-xl capitalize">{formatDayLong(selected)}</div>
              </div>
              <CalendarDays className="w-5 h-5 text-primary" />
            </div>

            <div className="mt-3 space-y-2">
              {selEvents.length === 0 && (
                <div className="text-sm text-muted-foreground py-2">Событий нет — добавьте план ниже.</div>
              )}
              {selEvents.map((e) => (
                <div key={e.id} className="flex items-center gap-2.5 rounded-lg border border-border bg-background/40 px-3 py-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: e.color, boxShadow: `0 0 8px ${e.color}66` }} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{e.title}</div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {timeLabel(e)}
                    </div>
                  </div>
                  <button type="button" aria-label="Удалить событие" onClick={() => removeEvent(e.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Форма добавления */}
          <div className="bf-card p-5 space-y-3.5">
            <div className="font-bold text-sm">Новое событие</div>
            <div className="space-y-1.5">
              <Label htmlFor="e-title">Название</Label>
              <Input id="e-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: созвон с командой" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="e-start">Начало</Label>
                <Input id="e-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="e-end">Конец</Label>
                <Input id="e-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} disabled={!start} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Цвет</Label>
              <div className="flex gap-2.5">
                {EVENT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.name}
                    aria-label={c.name}
                    onClick={() => setColor(c.value)}
                    className={cn(
                      'w-7 h-7 rounded-full border-2 transition-all cursor-pointer',
                      color === c.value ? 'scale-110 border-white/80' : 'border-transparent opacity-70 hover:opacity-100',
                    )}
                    style={{ background: c.value, boxShadow: color === c.value ? `0 0 14px ${c.value}88` : undefined }}
                  />
                ))}
              </div>
            </div>
            <Button className="w-full" onClick={addEvent} disabled={!title.trim()}>
              <Plus className="w-4 h-4" /> Добавить на {formatDayLong(selected)}
            </Button>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Без времени событие станет «на весь день». Пустое время окончания — только время начала.
            </p>
          </div>
        </div>
      </div>
    </CabinetLayout>
  )
}
