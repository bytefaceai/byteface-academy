import { useMemo, useState } from 'react'
import { Check, ChevronDown, Flame, Pencil, Plus, Target, Trash2, TrendingUp, Trophy } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocalState } from '@/hooks/use-local-state'
import { addDays, dayISO, startOfWeek } from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const HABIT_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
  { name: 'Красный', value: '#f87171' },
  { name: 'Голубой', value: '#60a5fa' },
]

interface Habit {
  id: string
  name: string
  color: string
  goalDays: number
  createdAt: string
}

/** Готовые шаблоны — помогают начать без придумывания названий. */
const HABIT_TEMPLATES: Array<{ name: string; color: string; goalDays: number; hint: string }> = [
  { name: 'Год без алкоголя', color: '#22d3ee', goalDays: 7, hint: 'Отмечайте каждый чистый день' },
  { name: 'Бросаю никотин', color: '#f87171', goalDays: 7, hint: 'День без никотина — отметка' },
  { name: 'Спорт', color: '#a78bfa', goalDays: 3, hint: 'Тренировка любой интенсивности' },
  { name: '2 литра воды', color: '#60a5fa', goalDays: 7, hint: 'Норма воды за день' },
  { name: 'Приём БАДов', color: '#34d399', goalDays: 7, hint: 'Не пропустить витамины' },
  { name: 'Чтение 20 минут', color: '#fbbf24', goalDays: 5, hint: 'Книга вместо ленты' },
]

type HabitLog = Record<string, boolean> // ключ: `${habitId}|${yyyy-mm-dd}`

function logKey(habitId: string, iso: string) {
  return `${habitId}|${iso}`
}

/** Текущая серия: сколько дней подряд отмечено, считая сегодня (или со вчера, если сегодня ещё не отмечено). */
function streakOf(log: HabitLog, habitId: string): number {
  let n = 0
  const today = new Date()
  const todayIso = dayISO(today)
  const todayDone = !!log[logKey(habitId, todayIso)]
  for (let i = todayDone ? 0 : 1; i < 3650; i++) {
    if (log[logKey(habitId, dayISO(addDays(today, -i)))]) n++
    else break
  }
  return n
}

/** Лучшая серия за всю историю. */
function bestStreakOf(log: HabitLog, habitId: string): number {
  const days = Object.keys(log)
    .filter((k) => k.startsWith(`${habitId}|`) && log[k])
    .map((k) => k.split('|')[1])
    .sort()
  let best = 0
  let cur = 0
  let prev: string | null = null
  for (const iso of days) {
    cur = prev && dayISO(addDays(new Date(prev + 'T00:00:00'), 1)) === iso ? cur + 1 : 1
    if (cur > best) best = cur
    prev = iso
  }
  return best
}

/** Процент выполнения за последние N дней. */
function rateOf(log: HabitLog, habitId: string, n: number): number {
  const today = new Date()
  let done = 0
  for (let i = 0; i < n; i++) if (log[logKey(habitId, dayISO(addDays(today, -i)))]) done++
  return Math.round((done / n) * 100)
}

/** Сетка года: массив колонок (недель), каждая — до 7 дней. */
function yearGrid(year: number): Date[][] {
  const jan1 = new Date(year, 0, 1)
  const dec31 = new Date(year, 11, 31)
  const start = startOfWeek(jan1)
  const cols: Date[][] = []
  for (let d = start; d <= dec31; d = addDays(d, 7)) {
    cols.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)))
  }
  return cols
}

/** Кольцо прогресса недели (сегменты по дням). */
function WeekRing({ done, goal, color }: { done: number; goal: number; color: string }) {
  const R = 17
  const C = 2 * Math.PI * R
  const segs = 7
  const gap = 3
  const segLen = (C - gap * segs) / segs
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90 shrink-0">
      {Array.from({ length: segs }, (_, i) => {
        const on = i < Math.min(done, segs)
        return (
          <circle
            key={i}
            cx="26"
            cy="26"
            r={R}
            fill="none"
            stroke={on ? color : 'rgba(255,255,255,0.09)'}
            strokeWidth={on ? 5 : 4}
            strokeLinecap="round"
            strokeDasharray={`${segLen} ${C - segLen}`}
            strokeDashoffset={-(segLen + gap) * i}
            style={on ? { filter: `drop-shadow(0 0 3px ${color}88)` } : undefined}
          />
        )
      })}
      <text
        x="26"
        y="30"
        textAnchor="middle"
        className="rotate-90"
        style={{ transformOrigin: '26px 26px' }}
        fill="currentColor"
        fontSize="11"
        fontWeight="700"
      >
        {done}/{goal}
      </text>
    </svg>
  )
}

/** Тепловая карта года (стиль GitHub). Ячейки кликабельны. */
function YearHeatmap({
  habit,
  log,
  toggle,
}: {
  habit: Habit
  log: HabitLog
  toggle: (iso: string) => void
}) {
  const today = new Date()
  const todayIso = dayISO(today)
  const cols = useMemo(() => yearGrid(today.getFullYear()), [today.getFullYear()])
  const total = Object.keys(log).filter((k) => k.startsWith(`${habit.id}|`) && log[k]).length

  return (
    <div className="mt-4 pt-4 border-t border-border/50">
      <div className="flex items-center justify-between mb-2 text-[11px] text-muted-foreground">
        <span className="uppercase tracking-wider">Год — {total} отметок</span>
        <span className="flex items-center gap-1">
          Меньше
          {[0.12, 0.3, 0.55, 0.8, 1].map((o) => (
            <span key={o} className="w-2.5 h-2.5 rounded-[3px]" style={{ background: habit.color, opacity: o }} />
          ))}
          Больше
        </span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]">
          {cols.map((week, ci) => (
            <div key={ci} className="flex flex-col gap-[3px]">
              {week.map((d) => {
                const iso = dayISO(d)
                const inYear = d.getFullYear() === today.getFullYear()
                const on = !!log[logKey(habit.id, iso)]
                const isFuture = iso > todayIso
                const isToday = iso === todayIso
                if (!inYear && d > today) return <span key={iso} className="w-3 h-3" />
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isFuture}
                    title={`${iso}${on ? ' — выполнено' : ''}`}
                    onClick={() => toggle(iso)}
                    className={cn(
                      'w-3 h-3 rounded-[3px] transition-all',
                      isFuture ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer hover:scale-125',
                      isToday && 'ring-1 ring-white/70',
                    )}
                    style={
                      on && inYear
                        ? { background: habit.color, boxShadow: `0 0 6px ${habit.color}55` }
                        : { background: 'rgba(255,255,255,0.07)' }
                    }
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function HabitDialog({ initial, onClose }: { initial: Habit | null; onClose: (h: Habit | null) => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? HABIT_COLORS[0].value)
  const [goalDays, setGoalDays] = useState(String(initial?.goalDays ?? 5))

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    onClose({
      id: initial?.id ?? genId('habit'),
      name: trimmed,
      color,
      goalDays: Number(goalDays),
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Редактировать привычку' : 'Новая привычка'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="h-name">Название</Label>
            <Input id="h-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Например: тренировка, чтение, 10 000 шагов" />
          </div>
          <div className="space-y-1.5">
            <Label>Цвет</Label>
            <div className="flex gap-2.5 flex-wrap">
              {HABIT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => setColor(c.value)}
                  className={cn(
                    'w-8 h-8 rounded-full border-2 transition-all cursor-pointer',
                    color === c.value ? 'scale-110 border-white/80' : 'border-transparent opacity-70 hover:opacity-100',
                  )}
                  style={{ background: c.value, boxShadow: color === c.value ? `0 0 16px ${c.value}88` : undefined }}
                />
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Цель, дней в неделю</Label>
            <Select value={goalDays} onValueChange={setGoalDays}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <SelectItem key={n} value={String(n)}>{n} {n === 1 ? 'день' : n < 5 ? 'дня' : 'дней'}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(null)}>Отмена</Button>
          <Button onClick={save}>{initial ? 'Сохранить' : 'Создать'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function TrackerPage() {
  const [habits, setHabits] = useLocalState<Habit[]>('bfa-habits-v1', [])
  const [log, setLog] = useLocalState<HabitLog>('bfa-habit-log-v1', {})
  const [dialog, setDialog] = useState<Habit | null | 'new'>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const today = new Date()
  const todayIso = dayISO(today)
  const weekStart = startOfWeek(today)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const toggle = (habitId: string, iso: string) => {
    const k = logKey(habitId, iso)
    setLog((prev) => {
      const next = { ...prev }
      if (next[k]) delete next[k]
      else next[k] = true
      return next
    })
  }

  const saveHabit = (h: Habit | null) => {
    if (h) setHabits((prev) => (prev.some((x) => x.id === h.id) ? prev.map((x) => (x.id === h.id ? h : x)) : [...prev, h]))
    setDialog(null)
  }

  const removeHabit = (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id))
    setLog((prev) => {
      const next: HabitLog = {}
      for (const [k, v] of Object.entries(prev)) if (!k.startsWith(`${id}|`)) next[k] = v
      return next
    })
  }

  const addFromTemplate = (t: (typeof HABIT_TEMPLATES)[number]) => {
    if (habits.some((h) => h.name.toLowerCase() === t.name.toLowerCase())) return
    setHabits((prev) => [...prev, { id: genId('habit'), name: t.name, color: t.color, goalDays: t.goalDays, createdAt: new Date().toISOString() }])
  }

  const todayDone = habits.filter((h) => log[logKey(h.id, todayIso)]).length
  const dateLabel = `${today.getDate()} ${['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'][today.getMonth()]}`

  return (
    <CabinetLayout>
      <PageHeader
        title="Персональный трекер"
        description="Отмечайте привычки одним нажатием — серии, кольцо недели и карта года сохраняются автоматически"
        action={
          <Button onClick={() => setDialog('new')}>
            <Plus className="w-4 h-4" /> Новая привычка
          </Button>
        }
      />

      {/* Шаблоны привычек */}
      <div className="bf-card p-4 mb-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">
          С чего начать — готовые шаблоны
        </div>
        <div className="flex gap-2 flex-wrap">
          {HABIT_TEMPLATES.map((t) => {
            const added = habits.some((h) => h.name.toLowerCase() === t.name.toLowerCase())
            return (
              <button
                key={t.name}
                type="button"
                onClick={() => addFromTemplate(t)}
                disabled={added}
                title={t.hint}
                className={cn(
                  'rounded-xl border px-3.5 py-2 text-sm font-medium transition-all cursor-pointer inline-flex items-center gap-2',
                  added
                    ? 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-300 opacity-70 cursor-default'
                    : 'border-border bg-background/40 hover:border-primary/50 hover:text-primary hover:shadow-[0_0_16px_-6px_hsl(272,90%,60%/0.6)]',
                )}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}66` }} />
                {t.name}
                {added && <Check className="w-3.5 h-3.5" />}
              </button>
            )
          })}
        </div>
      </div>

      {habits.length === 0 ? (
        <div className="bf-card p-12 text-center">
          <Target className="w-10 h-10 mx-auto text-primary mb-4" />
          <div className="font-bold text-lg mb-2">Привычек пока нет</div>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-5">
            Создайте первую привычку — тренировки, чтение, режим сна. Отмечайте выполнение каждый день и следите за сериями.
          </p>
          <Button onClick={() => setDialog('new')}><Plus className="w-4 h-4" /> Создать привычку</Button>
        </div>
      ) : (
        <>
          {/* Быстрая сводка дня */}
          <div className="bf-card px-5 py-4 mb-5 flex items-center gap-4 flex-wrap">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground capitalize">Сегодня · {dateLabel}</div>
              <div className="font-display font-bold text-2xl leading-tight">
                {todayDone}/{habits.length} <span className="text-sm font-medium text-muted-foreground">выполнено</span>
              </div>
            </div>
            <div className="flex-1 min-w-[120px] h-2.5 rounded-full bg-white/5 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#a78bfa] to-[#f472b6] transition-all duration-500"
                style={{ width: `${(todayDone / habits.length) * 100}%`, boxShadow: '0 0 12px #a78bfa88' }}
              />
            </div>
          </div>

          {/* Карточки привычек */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {habits.map((h) => {
              const doneToday = !!log[logKey(h.id, todayIso)]
              const weekDone = weekDays.filter((d) => log[logKey(h.id, dayISO(d))]).length
              const streak = streakOf(log, h.id)
              const best = bestStreakOf(log, h.id)
              const rate30 = rateOf(log, h.id, 30)
              const open = openId === h.id
              return (
                <div
                  key={h.id}
                  className={cn(
                    'bf-card p-5 transition-all',
                    open && 'md:col-span-2 xl:col-span-3',
                  )}
                >
                  <div className="flex items-center gap-4">
                    {/* Большая кнопка «сегодня» */}
                    <button
                      type="button"
                      aria-label={doneToday ? `Снять отметку: ${h.name}` : `Отметить выполнение: ${h.name}`}
                      onClick={() => toggle(h.id, todayIso)}
                      className={cn(
                        'w-16 h-16 rounded-2xl border-2 flex items-center justify-center transition-all duration-300 shrink-0 cursor-pointer',
                        doneToday ? 'border-transparent scale-[1.03]' : 'border-white/15 hover:border-white/40 active:scale-95',
                      )}
                      style={
                        doneToday
                          ? { background: `linear-gradient(135deg, ${h.color}, ${h.color}bb)`, boxShadow: `0 0 24px ${h.color}66` }
                          : undefined
                      }
                    >
                      <Check className={cn('w-7 h-7 transition-all', doneToday ? 'text-[#0b0614] scale-100' : 'text-white/25 scale-75')} strokeWidth={3} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: h.color, boxShadow: `0 0 8px ${h.color}66` }} />
                        <div className="font-semibold truncate">{h.name}</div>
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-[11px] text-muted-foreground flex-wrap">
                        <span className={cn('inline-flex items-center gap-1 font-bold', streak > 0 ? 'text-amber-400' : '')}>
                          <Flame className="w-3.5 h-3.5" /> серия {streak}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="w-3.5 h-3.5" /> рекорд {best}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5" /> {rate30}% за 30 дн.
                        </span>
                      </div>
                    </div>

                    <WeekRing done={weekDone} goal={h.goalDays} color={h.color} />

                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={open ? 'Скрыть карту года' : 'Показать карту года'}
                        onClick={() => setOpenId(open ? null : h.id)}
                        className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1"
                      >
                        <ChevronDown className={cn('w-4 h-4 transition-transform', open && 'rotate-180')} />
                      </button>
                      <button type="button" aria-label="Редактировать привычку" onClick={() => setDialog(h)} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" aria-label="Удалить привычку" onClick={() => removeHabit(h.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {open && (
                    <YearHeatmap habit={h} log={log} toggle={(iso) => toggle(h.id, iso)} />
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {dialog !== null && <HabitDialog initial={dialog === 'new' ? null : dialog} onClose={saveHabit} />}
    </CabinetLayout>
  )
}
