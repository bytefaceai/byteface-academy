import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import { AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Plus, Trash2, Wand2 } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLocalState } from '@/hooks/use-local-state'
import {
  addDays, addMonths, dayISO, formatDayLong, monthGrid, MONTHS_NOM, sameDay, startOfWeek, weekdayShort, WEEKDAYS_SHORT,
} from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const EVENT_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
  { name: 'Красный', value: '#f87171' },
  { name: 'Голубой', value: '#60a5fa' },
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

function toMin(t: string | null): number | null {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** Вид: месяц или неделя (лайнейка времени). */
type View = 'month' | 'week'

const DAY_START = 6 * 60 // 06:00
const DAY_END = 24 * 60 // 24:00
const HOUR_PX = 52
const TIMELINE_H = ((DAY_END - DAY_START) / 60) * HOUR_PX

/** "HH:MM" из минут суток. */
function minToHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

interface DragPreview {
  id: string
  start: number
  end: number
}

/** Шаблоны недельного плана: дни и время можно редактировать прямо в диалоге. */
const WEEK_TEMPLATES: Array<{
  id: string
  title: string
  desc: string
  color: string
  allDay?: boolean
  defDays: number[] // 0 = Пн … 6 = Вс
  defStart: string
  defEnd: string
}> = [
  { id: 'work', title: 'Рабочий график', desc: 'Пн–Пт · дневные или ночные смены', color: '#a78bfa', defDays: [0, 1, 2, 3, 4], defStart: '09:00', defEnd: '18:00' },
  { id: 'gym', title: 'Спортзал', desc: 'Пн, Ср, Пт · 19:00–20:30', color: '#22d3ee', defDays: [0, 2, 4], defStart: '19:00', defEnd: '20:30' },
  { id: 'shop', title: 'Поход в магазин', desc: 'Сб · 11:00–12:30', color: '#fbbf24', defDays: [5], defStart: '11:00', defEnd: '12:30' },
  { id: 'english', title: 'Английский', desc: 'Вт, Чт · 20:00–21:00', color: '#f472b6', defDays: [1, 3], defStart: '20:00', defEnd: '21:00' },
  { id: 'rest', title: 'Выходные', desc: 'Сб, Вс · весь день', color: '#34d399', allDay: true, defDays: [5, 6], defStart: '', defEnd: '' },
]

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

interface TemplateCfg {
  days: number[]
  start: string
  end: string
  mode?: 'day' | 'night'
  /** выбранные числа месяца (режим «на месяц») */
  monthDays?: number[]
}

/** Событие «через ночь»: конец раньше или равен началу — заканчивается следующим днём. */
function isOvernight(e: PlannedEvent): boolean {
  return !!e.start && !!e.end && toMin(e.end)! <= toMin(e.start)!
}

/** Линейка одного дня с событиями-блоками (стиль Apple Calendar). */
function DayTimeline({
  date,
  events,
  spill,
  compact,
  onPick,
  onUpdate,
  showAllDay = true,
}: {
  date: Date
  events: PlannedEvent[]
  /** События вчерашнего дня: ночные смены «дотягиваются» в это утро. */
  spill?: PlannedEvent[]
  compact?: boolean
  onPick?: (iso: string, start: string) => void
  onUpdate?: (id: string, patch: Partial<PlannedEvent>) => void
  showAllDay?: boolean
}) {
  const [drag, setDrag] = useState<DragPreview | null>(null)

  const startDrag = (ev: ReactPointerEvent, e: PlannedEvent, mode: 'move' | 'resize') => {
    if (!onUpdate || isOvernight(e)) return
    ev.preventDefault()
    ev.stopPropagation()
    const startY = ev.clientY
    const s0 = toMin(e.start)!
    const e0 = toMin(e.end) ?? s0 + 60
    const calc = (clientY: number) => Math.round(((clientY - startY) / HOUR_PX) * 60 / 15) * 15
    const move = (ev2: PointerEvent) => {
      const dMin = calc(ev2.clientY)
      if (mode === 'move') {
        const ns = Math.min(Math.max(s0 + dMin, DAY_START), DAY_END - 30)
        setDrag({ id: e.id, start: ns, end: e0 + (ns - s0) })
      } else {
        setDrag({ id: e.id, start: s0, end: Math.min(Math.max(e0 + dMin, s0 + 30), DAY_END) })
      }
    }
    const up = (ev2: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const dMin = calc(ev2.clientY)
      if (mode === 'move') {
        const ns = Math.min(Math.max(s0 + dMin, DAY_START), DAY_END - 30)
        onUpdate(e.id, { start: minToHHMM(ns), end: minToHHMM(e0 + (ns - s0)) })
      } else {
        const ne = Math.min(Math.max(e0 + dMin, s0 + 30), DAY_END)
        onUpdate(e.id, { end: minToHHMM(ne) })
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const now = new Date()
  const isToday = sameDay(date, now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const showNow = isToday && nowMin >= DAY_START && nowMin <= DAY_END

  const allDay = events.filter((e) => !e.start)
  const timed = [
    ...events.filter((e) => e.start).map((e) => ({ e, spillOver: false })),
    ...(spill ?? []).filter((e) => e.start && isOvernight(e)).map((e) => ({ e, spillOver: true })),
  ]
    .map(({ e, spillOver }) => {
      const s = toMin(e.start)!
      const en = toMin(e.end) ?? s + 60
      const overnight = isOvernight(e)
      const dv = drag && drag.id === e.id ? drag : null
      const from = spillOver ? DAY_START : Math.max(s, DAY_START)
      const to = dv ? dv.end : overnight ? (spillOver ? Math.min(en, DAY_END) : DAY_END) : Math.min(en, DAY_END)
      return { e, s: from, en: Math.max(to, from + 30), dragging: !!dv, overnight, spillOver }
    })
    .sort((a, b) => a.s - b.s)

  // раскладка пересекающихся: простая разбивка на колонки
  const placed: Array<{ e: PlannedEvent; s: number; en: number; col: number; cols: number; dragging: boolean; overnight: boolean; spillOver: boolean }> = []
  let cluster: typeof timed = []
  let clusterEnd = -1
  const flush = () => {
    if (!cluster.length) return
    // количество пересечений для каждого
    cluster.forEach((c) => {
      let col = 0
      const used = new Set<number>()
      cluster.forEach((o) => {
        if (o !== c && o.s < c.en && c.s < o.en) {
          const oc = placed.find((p) => p.e === o.e)?.col
          if (oc !== undefined) used.add(oc)
        }
      })
      while (used.has(col)) col++
      placed.push({ ...c, col, cols: 1 })
    })
    const n = Math.max(...cluster.map((c) => placed.find((p) => p.e === c.e)!.col)) + 1
    cluster.forEach((c) => {
      const p = placed.find((p2) => p2.e === c.e)!
      p.cols = n
    })
    cluster = []
  }
  for (const t of timed) {
    if (cluster.length && t.s >= clusterEnd) flush()
    cluster.push(t)
    clusterEnd = Math.max(clusterEnd, t.en)
  }
  flush()

  const hours = Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => DAY_START / 60 + i)

  return (
    <div className={cn('flex flex-col h-full', compact && 'min-w-[110px]')}>
      {/* События на весь день */}
      {showAllDay && allDay.length > 0 && (
        <div className="space-y-0.5 pb-1">
          {allDay.map((e) => (
            <div key={e.id} className="truncate rounded px-1 py-px text-[10px] font-medium" style={{ background: `${e.color}33`, color: e.color, borderLeft: `2px solid ${e.color}` }} title={`${e.title} · весь день`}>
              {e.title}
            </div>
          ))}
        </div>
      )}
      {/* Линейка часов */}
      <div className="relative flex-1" style={{ minHeight: compact ? TIMELINE_H : undefined }}>
        {hours.map((h) => (
          <div key={h} className="absolute left-0 right-0 border-t border-border/40" style={{ top: (h - DAY_START / 60) * HOUR_PX }}>
            {!compact && h % 2 === 0 && (
              <span className="absolute -top-2 -left-1 -translate-x-full pr-2 text-[10px] tabular-nums text-muted-foreground">
                {String(h).padStart(2, '0')}:00
              </span>
            )}
          </div>
        ))}
        {/* Клик по пустому месту — быстрое создание */}
        {onPick && (
          <button
            type="button"
            aria-label={`Добавить событие ${dayISO(date)}`}
            className="absolute inset-0 w-full cursor-cell"
            style={{ height: TIMELINE_H }}
            onClick={(ev) => {
              const rect = (ev.currentTarget as HTMLButtonElement).getBoundingClientRect()
              const y = ev.clientY - rect.top
              const min = Math.round((DAY_START + (y / HOUR_PX) * 60) / 30) * 30
              const clamped = Math.min(Math.max(min, DAY_START), DAY_END - 30)
              const hh = String(Math.floor(clamped / 60)).padStart(2, '0')
              const mm = String(clamped % 60).padStart(2, '0')
              onPick(dayISO(date), `${hh}:${mm}`)
            }}
          />
        )}
        {/* Блоки событий */}
        {placed.map(({ e, s, en, col, cols, dragging, overnight, spillOver }) => {
          const top = ((s - DAY_START) / 60) * HOUR_PX
          const hPx = Math.max(((en - s) / 60) * HOUR_PX, 20)
          return (
            <div
              key={e.id}
              title={`${e.title} · ${overnight ? `${e.start} → ${e.end} (следующий день)` : timeLabel(e)}${onUpdate && !overnight ? ' · перетащите, чтобы изменить' : ''}`}
              onPointerDown={(ev) => startDrag(ev, e, 'move')}
              className={cn(
                'absolute rounded-md px-1.5 py-0.5 overflow-hidden border-l-[3px] text-[#0b0614] bg-opacity-95 select-none',
                onUpdate && !overnight && 'cursor-grab active:cursor-grabbing',
                overnight && !dragging && 'bg-opacity-80',
                spillOver && 'border-dashed',
              )}
              style={{
                top,
                height: hPx,
                left: `calc(${(col / cols) * 100}% + 2px)`,
                width: `calc(${100 / cols}% - 4px)`,
                background: e.color,
                borderColor: e.color,
                boxShadow: dragging ? `0 8px 24px ${e.color}88` : `0 2px 10px ${e.color}44`,
                zIndex: dragging ? 5 : 2,
                touchAction: 'none',
              }}
            >
              <div className={cn('font-semibold leading-tight truncate', hPx < 34 ? 'text-[10px]' : 'text-[11px]')}>{e.title}</div>
              {hPx >= 42 && (
                <div className="text-[10px] leading-tight opacity-80 tabular-nums">
                  {overnight ? (spillOver ? `→ ${e.end}` : `${e.start} →`) : timeLabel(e)}
                </div>
              )}
              {/* Ручка растягивания */}
              {onUpdate && !overnight && hPx >= 24 && (
                <div
                  onPointerDown={(ev) => startDrag(ev, e, 'resize')}
                  className="absolute bottom-0 left-1 right-1 h-2 cursor-ns-resize rounded-full hover:bg-black/25 transition-colors"
                />
              )}
            </div>
          )
        })}
        {/* Линия «сейчас» */}
        {showNow && (
          <div className="absolute left-0 right-0 z-10 pointer-events-none" style={{ top: ((nowMin - DAY_START) / 60) * HOUR_PX }}>
            <div className="h-[2px] bg-red-400 shadow-[0_0_8px_#f87171]" />
            <div className="w-2 h-2 rounded-full bg-red-400 -mt-[5px] -ml-1 shadow-[0_0_8px_#f87171]" />
          </div>
        )}
      </div>
    </div>
  )
}

export default function PlannerPage() {
  const [events, setEvents] = useLocalState<PlannedEvent[]>('bfa-events-v1', [])
  const [anchor, setAnchor] = useState(() => new Date())
  const [selected, setSelected] = useState(() => new Date())
  const [view, setView] = useState<View>('month')

  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [color, setColor] = useState(EVENT_COLORS[0].value)
  const [planOpen, setPlanOpen] = useState(false)
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [picked, setPicked] = useState<string[]>([])
  const [cfg, setCfg] = useState<Record<string, TemplateCfg>>({})

  const today = new Date()
  const grid = useMemo(() => monthGrid(anchor), [anchor])
  const selectedISO = dayISO(selected)
  const weekStart = startOfWeek(selected)

  const eventsOfDay = (iso: string) =>
    events.filter((e) => e.date === iso).sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'))

  const addEvent = (dateISO?: string, startAt?: string) => {
    const trimmed = title.trim()
    if (!trimmed) return
    setEvents((prev) => [
      ...prev,
      { id: genId('evt'), title: trimmed, date: dateISO ?? selectedISO, start: startAt ? startAt : start || null, end: startAt ? end || null : start ? end || null : null, color },
    ])
    setTitle('')
    if (!startAt) {
      setStart('')
      setEnd('')
    }
  }

  const quickAdd = (iso: string, startAt: string) => {
    setSelected(new Date(iso + 'T00:00:00'))
    setStart(startAt)
    setAnchor(new Date(iso + 'T00:00:00'))
    setView('week')
    document.getElementById('e-title')?.focus()
  }

  const removeEvent = (id: string) => setEvents((prev) => prev.filter((e) => e.id !== id))
  const updateEvent = (id: string, patch: Partial<PlannedEvent>) =>
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))

  // «План на неделю»: собирает шаблоны на предстоящую неделю (с учётом правок дней/времени)
  const nextWeekStart = addDays(startOfWeek(today), 7)
  // «План на месяц»: те же шаблоны на каждую неделю следующего месяца
  const nextMonthFirst = new Date(today.getFullYear(), today.getMonth() + 1, 1)
  const monthCells = monthGrid(nextMonthFirst)
  const inMonthDates = monthCells.filter((d) => d.getMonth() === nextMonthFirst.getMonth())
  const togglePick = (id: string) => {
    const on = picked.includes(id)
    setPicked((prev) => (on ? prev.filter((x) => x !== id) : [...prev, id]))
    if (!on) {
      const t = WEEK_TEMPLATES.find((x) => x.id === id)!
      setCfg((prev) =>
        prev[id]
          ? prev
          : {
              ...prev,
              [id]: {
                days: [...t.defDays],
                start: t.defStart,
                end: t.defEnd,
                // в месячном режиме предвыбираем числа, попадающие на дни недели шаблона
                monthDays: inMonthDates
                  .filter((d) => t.defDays.includes((d.getDay() + 6) % 7))
                  .map((d) => d.getDate()),
              },
            },
      )
    }
  }
  const patchCfg = (id: string, part: Partial<TemplateCfg>) =>
    setCfg((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { days: [], start: '', end: '' }), ...part } }))

  const applyPlan = () => {
    const fresh: PlannedEvent[] = []
    const addEv = (ev: PlannedEvent) => {
      if (!events.some((x) => x.title === ev.title && x.date === ev.date && x.start === ev.start)) fresh.push(ev)
    }
    for (const t of WEEK_TEMPLATES.filter((x) => picked.includes(x.id))) {
      const c = cfg[t.id] ?? { days: t.defDays, start: t.defStart, end: t.defEnd }
      const night = t.id === 'work' && c.mode === 'night'
      const title = t.id === 'work' ? (night ? 'Ночная смена' : 'Работа') : t.title
      const mk = (iso: string): PlannedEvent => ({
        id: genId('evt'),
        title,
        date: iso,
        start: t.allDay ? null : night ? '21:00' : c.start || null,
        end: t.allDay ? null : night ? '09:00' : c.end || null,
        color: t.color,
      })
      if (period === 'week') {
        for (const ws of [nextWeekStart]) {
          const d = (i: number) => dayISO(addDays(ws, i))
          for (const i of [...c.days].sort((a, b) => a - b)) addEv(mk(d(i)))
        }
      } else {
        for (const day of [...(c.monthDays ?? [])].sort((a, b) => a - b)) {
          addEv(mk(dayISO(new Date(nextMonthFirst.getFullYear(), nextMonthFirst.getMonth(), day))))
        }
      }
    }
    if (fresh.length) setEvents((prev) => [...prev, ...fresh])
    setPlanOpen(false)
    setPicked([])
    setCfg({})
    const target = period === 'week' ? nextWeekStart : nextMonthFirst
    setAnchor(target)
    setSelected(target)
    setView(period === 'week' ? 'week' : 'month')
  }

  const selEvents = eventsOfDay(selectedISO)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const weekScrollRef = useRef<HTMLDivElement>(null)

  // в недельном виде прокручиваем ленту к текущему времени
  useEffect(() => {
    if (view !== 'week') return
    const now = new Date()
    const nowMin = now.getHours() * 60 + now.getMinutes()
    if (nowMin >= DAY_START) {
      const top = ((nowMin - DAY_START) / 60) * HOUR_PX - 140
      weekScrollRef.current?.scrollTo({ top: Math.max(top, 0) })
    }
  }, [view])

  // ближайшие события (сегодня и дальше, до 4 шт)
  const upcoming = useMemo(
    () =>
      events
        .filter((e) => e.date >= dayISO(today))
        .sort((a, b) => (a.date + (a.start ?? '99')).localeCompare(b.date + (b.start ?? '99')))
        .slice(0, 4),
    [events],
  )

  const navBack = () => {
    if (view === 'month') setAnchor((a) => addMonths(a, -1))
    else {
      const next = addDays(weekStart, -7)
      setSelected(next)
      setAnchor(next)
    }
  }
  const navFwd = () => {
    if (view === 'month') setAnchor((a) => addMonths(a, 1))
    else {
      const next = addDays(weekStart, 7)
      setSelected(next)
      setAnchor(next)
    }
  }
  const goToday = () => {
    setAnchor(new Date())
    setSelected(new Date())
  }

  const periodLabel =
    view === 'month'
      ? `${MONTHS_NOM[anchor.getMonth()]} ${anchor.getFullYear()}`
      : (() => {
          const end = addDays(weekStart, 6)
          return `${weekStart.getDate()} ${['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][weekStart.getMonth()]} — ${end.getDate()} ${['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][end.getMonth()]} ${end.getFullYear()}`
        })()

  return (
    <CabinetLayout>
      <PageHeader
        title="Персональный планер"
        description="Календарь в стиле Apple Calendar: месяц и неделя с лентой времени. Клик по пустому месту в неделе создаёт событие в это время"
        action={<div className="flex gap-2 flex-wrap"><Link to="/tasks"><Button variant="outline">Задачи и матрица</Button></Link><Link to="/planner-tools"><Button variant="outline">ICS и даты</Button></Link></div>}
      />

      {/* Панель управления */}
      <div className="flex items-center gap-2 mb-5 flex-wrap">
        <Button variant="outline" size="icon" aria-label="Назад" onClick={navBack}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Вперёд" onClick={navFwd}>
          <ChevronRight className="w-4 h-4" />
        </Button>
        <div className="font-display font-bold text-lg ml-1 capitalize">{periodLabel}</div>
        <Button variant="outline" size="sm" className="ml-1" onClick={goToday}>Сегодня</Button>
        <div className="flex gap-2 ml-1">
          <Button
            className="shadow-[0_0_22px_-6px_hsl(272,90%,60%/0.75)]"
            onClick={() => { setPeriod('week'); setPicked([]); setCfg({}); setPlanOpen(true) }}
          >
            <Wand2 className="w-4 h-4" /> План на неделю
          </Button>
          <Button
            className="shadow-[0_0_22px_-6px_hsl(272,90%,60%/0.75)]"
            onClick={() => { setPeriod('month'); setPicked([]); setCfg({}); setPlanOpen(true) }}
          >
            <CalendarDays className="w-4 h-4" /> План на месяц
          </Button>
        </div>

        <div className="ml-auto flex rounded-lg border border-border overflow-hidden">
          {([['month', 'Месяц'], ['week', 'Неделя']] as Array<[View, string]>).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                'px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer',
                view === v ? 'bg-primary/25 text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {view === 'month' ? (
        <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
          {/* Сетка месяца */}
          <div className="bf-card p-4">
            <div className="grid grid-cols-7 mb-1">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground py-2">{d}</div>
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
                    onClick={() => { setSelected(d); setView('week') }}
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
                          title={`${e.title} · ${timeLabel(e)}`}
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

          {/* Панель справа */}
          <div className="space-y-5">
            <UpcomingCard upcoming={upcoming} onGo={(iso) => { const d = new Date(iso + 'T00:00:00'); setSelected(d); setAnchor(d); setView('week') }} />
            <DayPanel
              selected={selected}
              selEvents={selEvents}
              removeEvent={removeEvent}
              title={title} setTitle={setTitle}
              start={start} setStart={setStart}
              end={end} setEnd={setEnd}
              color={color} setColor={setColor}
              onAdd={() => addEvent()}
            />
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[2.4fr_1fr] gap-6 items-start">
          {/* Неделя: 7 колонок с лентой времени */}
          <div className="bf-card overflow-x-auto">
            <div className="min-w-[760px]">
              {/* Шапка дней (с пустой ячейкой под колонку часов) */}
              <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b border-border/60 bg-card z-10">
                <div />
                {weekDays.map((d) => {
                  const isToday = sameDay(d, today)
                  const isSel = sameDay(d, selected)
                  return (
                    <button
                      key={dayISO(d)}
                      type="button"
                      onClick={() => { setSelected(d); setAnchor(d) }}
                      className={cn(
                        'py-2.5 text-center transition-colors cursor-pointer border-b-2',
                        isSel ? 'border-primary' : 'border-transparent',
                      )}
                    >
                      <div className={cn('text-[10px] uppercase tracking-wider', isToday ? 'text-primary font-bold' : 'text-muted-foreground')}>
                        {weekdayShort(d)}
                      </div>
                      <div
                        className={cn(
                          'w-8 h-8 mx-auto mt-0.5 flex items-center justify-center text-sm font-semibold rounded-full',
                          isToday && 'bg-gradient-to-br from-[hsl(262,95%,76%)] to-[hsl(290,85%,58%)] text-white shadow-[0_0_14px_-2px_hsl(272,90%,60%/0.7)]',
                        )}
                      >
                        {d.getDate()}
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* События «весь день» */}
              <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b border-border/60">
                <div className="flex items-end justify-center pb-1">
                  <span className="text-[8px] uppercase tracking-wide text-muted-foreground/70 leading-none [writing-mode:vertical-rl]">весь день</span>
                </div>
                {weekDays.map((d) => {
                  const ad = eventsOfDay(dayISO(d)).filter((e) => !e.start)
                  return (
                    <div key={dayISO(d)} className={cn('min-h-[24px] px-1 py-0.5 space-y-0.5 border-l border-border/40 first:border-l-0', sameDay(d, selected) && 'bg-primary/[0.045]')}>
                      {ad.map((e) => (
                        <div key={e.id} className="truncate rounded px-1 py-px text-[10px] font-medium" style={{ background: `${e.color}33`, color: e.color, borderLeft: `2px solid ${e.color}` }} title={`${e.title} · весь день`}>
                          {e.title}
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>

              {/* Лента времени с колонкой часов */}
              <div ref={weekScrollRef} style={{ height: 560 }} className="overflow-y-auto [scrollbar-gutter:stable]">
                <div className="flex pt-2">
                  {/* Колонка часов */}
                  <div className="w-12 shrink-0 relative border-r border-border/60 bg-card">
                    {Array.from({ length: (DAY_END - DAY_START) / 120 }, (_, i) => DAY_START / 60 + i * 2).map((h) => (
                      <span
                        key={h}
                        className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground"
                        style={{ top: (h - DAY_START / 60) * HOUR_PX }}
                      >
                        {String(h).padStart(2, '0')}:00
                      </span>
                    ))}
                    <span className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ top: TIMELINE_H }}>
                      24:00
                    </span>
                  </div>
                  {/* Дни */}
                  <div className="grid grid-cols-7 flex-1 relative">
                    {weekDays.map((d) => (
                      <div key={dayISO(d)} className={cn('border-l border-border/40 first:border-l-0', sameDay(d, selected) && 'bg-primary/[0.045]')}>
                        <div className="px-1">
                          <DayTimeline date={d} events={eventsOfDay(dayISO(d))} spill={eventsOfDay(dayISO(addDays(d, -1)))} compact onPick={quickAdd} onUpdate={updateEvent} showAllDay={false} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="border-t border-border/60 px-4 py-2 text-[11px] text-muted-foreground">
              Лента с {String(DAY_START / 60).padStart(2, '0')}:00 до 24:00 · клик по пустому месту — создать событие · перетаскивайте блок, нижний край — растянуть
            </div>
          </div>

          <div className="space-y-5">
            <UpcomingCard upcoming={upcoming} onGo={(iso) => { const d = new Date(iso + 'T00:00:00'); setSelected(d); setAnchor(d) }} />
            <DayPanel
              selected={selected}
              selEvents={selEvents}
              removeEvent={removeEvent}
              title={title} setTitle={setTitle}
              start={start} setStart={setStart}
              end={end} setEnd={setEnd}
              color={color} setColor={setColor}
              onAdd={() => addEvent()}
            />
          </div>
        </div>
      )}

      {/* Диалог «План на неделю» */}
      <Dialog open={planOpen} onOpenChange={(o) => !o && setPlanOpen(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Составить план по шаблонам</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <div className="text-xs text-muted-foreground space-y-0.5">
              {period === 'week' ? (
                <div>
                  Неделя: {weekdayShort(nextWeekStart)}, {nextWeekStart.getDate()} {
                    ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][nextWeekStart.getMonth()]
                  } — {(() => {
                    const end = addDays(nextWeekStart, 6)
                    return `${end.getDate()} ${['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][end.getMonth()]}`
                  })()}
                </div>
              ) : (
                <div>
                  Месяц: {MONTHS_NOM[nextMonthFirst.getMonth()]} {nextMonthFirst.getFullYear()} · выбор по числам месяца
                </div>
              )}
              <div className="text-muted-foreground/70">Выберите шаблоны — дни и время можно править ниже.</div>
            </div>
            <div className="flex rounded-lg border border-border overflow-hidden w-fit">
              {([['week', 'Неделя'], ['month', 'Месяц']] as Array<['week' | 'month', string]>).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={cn(
                    'px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                    period === p ? 'bg-primary/25 text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {WEEK_TEMPLATES.map((t) => {
              const on = picked.includes(t.id)
              const c = cfg[t.id] ?? { days: t.defDays, start: t.defStart, end: t.defEnd }
              return (
                <div
                  key={t.id}
                  className={cn(
                    'rounded-xl border transition-all',
                    on ? 'border-primary/50 bg-primary/10 shadow-[0_0_16px_-6px_hsl(272,90%,60%/0.6)]' : 'border-border bg-background/40',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => togglePick(t.id)}
                    className="w-full flex items-center gap-3 px-3.5 py-3 text-left cursor-pointer"
                  >
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}66` }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{t.title}</div>
                      <div className="text-[11px] text-muted-foreground">{t.desc}</div>
                    </div>
                    {on && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>

                  {/* Редактор дней и времени */}
                  {on && (
                    <div className="px-3.5 pb-3.5 space-y-3 border-t border-primary/20 pt-3">
                      {period === 'week' ? (
                        <div className="flex gap-1 flex-wrap">
                          {WD.map((w, i) => {
                            const dayOn = c.days.includes(i)
                            return (
                              <button
                                key={w}
                                type="button"
                                onClick={() =>
                                  patchCfg(t.id, { days: dayOn ? c.days.filter((x) => x !== i) : [...c.days, i] })
                                }
                                className={cn(
                                  'w-9 h-8 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                  dayOn
                                    ? 'border-transparent text-[#0b0614]'
                                    : 'border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground',
                                )}
                                style={dayOn ? { background: t.color, boxShadow: `0 0 10px ${t.color}66` } : undefined}
                              >
                                {w}
                              </button>
                            )
                          })}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-7 gap-0.5">
                            {WD.map((w) => (
                              <div key={w} className="text-center text-[9px] font-semibold uppercase text-muted-foreground/70 py-0.5">{w}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-7 gap-0.5">
                            {monthCells.map((d, idx) => {
                              const inMonth = d.getMonth() === nextMonthFirst.getMonth()
                              if (!inMonth) return <span key={idx} />
                              const day = d.getDate()
                              const dayOn = (c.monthDays ?? []).includes(day)
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    patchCfg(t.id, { monthDays: dayOn ? (c.monthDays ?? []).filter((x) => x !== day) : [...(c.monthDays ?? []), day] })
                                  }
                                  className={cn(
                                    'h-7 rounded-md border text-[11px] font-semibold tabular-nums transition-all cursor-pointer',
                                    dayOn
                                      ? 'border-transparent text-[#0b0614]'
                                      : 'border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground',
                                  )}
                                  style={dayOn ? { background: t.color, boxShadow: `0 0 8px ${t.color}55` } : undefined}
                                >
                                  {day}
                                </button>
                              )
                            })}
                          </div>
                          <div className="flex gap-1.5 pt-0.5">
                            {([
                              ['Будни', inMonthDates.filter((d) => d.getDay() >= 1 && d.getDay() <= 5).map((d) => d.getDate())],
                              ['Выходные', inMonthDates.filter((d) => d.getDay() === 0 || d.getDay() === 6).map((d) => d.getDate())],
                              ['Очистить', []],
                            ] as Array<[string, number[]]>).map(([label, days]) => (
                              <button
                                key={label}
                                type="button"
                                onClick={() => patchCfg(t.id, { monthDays: [...days] })}
                                className="rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground hover:border-muted-foreground/50 transition-all cursor-pointer"
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {t.id === 'work' && (
                        <div className="flex rounded-lg border border-border overflow-hidden w-fit">
                          {([['day', 'Дневные'], ['night', 'Ночные']] as Array<['day' | 'night', string]>).map(([m, label]) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                patchCfg(t.id, {
                                  mode: m,
                                  start: m === 'night' ? '21:00' : '09:00',
                                  end: m === 'night' ? '09:00' : '18:00',
                                })
                              }
                              className={cn(
                                'px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                                (c.mode ?? 'day') === m ? 'bg-primary/25 text-primary' : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      {t.id === 'work' && c.mode === 'night' && (
                        <div className="text-[11px] text-indigo-300/90">
                          Ночная смена: начало в 21:00, конец в 09:00 следующего дня.
                        </div>
                      )}
                      {t.allDay ? (
                        <div className="text-[11px] text-muted-foreground">Событие на весь день — время не нужно.</div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Начало</Label>
                            <Input type="time" value={c.start} onChange={(e) => patchCfg(t.id, { start: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Конец</Label>
                            <Input type="time" value={c.end} onChange={(e) => patchCfg(t.id, { end: e.target.value })} />
                          </div>
                        </div>
                      )}
                      <div className="text-[11px] text-muted-foreground">
                        {period === 'week'
                          ? t.allDay
                            ? `${c.days.length ? WD.filter((_, i) => c.days.includes(i)).join(', ') : 'дни не выбраны'} · весь день`
                            : `${c.days.length ? WD.filter((_, i) => c.days.includes(i)).join(', ') : 'дни не выбраны'} · ${c.start || '—'}–${c.end || '—'}${t.id === 'work' && c.mode === 'night' ? ' · ночь (до 09:00 следующего дня)' : ''}`
                          : t.allDay
                            ? `${(c.monthDays ?? []).length} дн. · весь день`
                            : `${(c.monthDays ?? []).length} дн. · ${c.start || '—'}–${c.end || '—'}${t.id === 'work' && c.mode === 'night' ? ' · ночь' : ''}`}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanOpen(false)}>Отмена</Button>
            <Button onClick={applyPlan} disabled={picked.length === 0}>
              <Wand2 className="w-4 h-4" /> Добавить в планер
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CabinetLayout>
  )
}

/** Карточка «Ближайшие события». */
function UpcomingCard({ upcoming, onGo }: { upcoming: PlannedEvent[]; onGo: (iso: string) => void }) {
  if (upcoming.length === 0) return null
  return (
    <div className="bf-card p-5">
      <div className="flex items-center gap-2 mb-3">
        <AlarmClock className="w-4 h-4 text-primary" />
        <div className="font-bold text-sm">Ближайшие события</div>
      </div>
      <div className="space-y-2">
        {upcoming.map((e) => {
          const d = new Date(e.date + 'T00:00:00')
          const today = new Date()
          const isToday = e.date === dayISO(today)
          const tomorrow = dayISO(addDays(today, 1))
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => onGo(e.date)}
              className="w-full flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2 hover:border-primary/40 transition-colors cursor-pointer text-left"
            >
              <div className="text-center shrink-0 w-11">
                <div className="font-display font-bold text-lg leading-none" style={{ color: e.color }}>{d.getDate()}</div>
                <div className="text-[9px] uppercase tracking-wide text-muted-foreground">
                  {isToday ? 'сегодня' : e.date === tomorrow ? 'завтра' : ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][d.getMonth()]}
                </div>
              </div>
              <span className="w-1 self-stretch rounded-full" style={{ background: e.color }} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{e.title}</div>
                <div className="text-[11px] text-muted-foreground">{timeLabel(e)}</div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Панель выбранного дня + форма добавления. */
function DayPanel(props: {
  selected: Date
  selEvents: PlannedEvent[]
  removeEvent: (id: string) => void
  title: string
  setTitle: (v: string) => void
  start: string
  setStart: (v: string) => void
  end: string
  setEnd: (v: string) => void
  color: string
  setColor: (v: string) => void
  onAdd: () => void
}) {
  const { selected, selEvents, removeEvent, title, setTitle, start, setStart, end, setEnd, color, setColor, onAdd } = props
  return (
    <>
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
          <div className="flex gap-2.5 flex-wrap">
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
        <Button className="w-full" onClick={onAdd} disabled={!title.trim()}>
          <Plus className="w-4 h-4" /> Добавить на {formatDayLong(selected)}
        </Button>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Без времени событие станет «на весь день». Пустое время окончания — только время начала.
        </p>
      </div>
    </>
  )
}
