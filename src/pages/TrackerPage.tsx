import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Flame, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocalState } from '@/hooks/use-local-state'
import { addDays, dayISO, MONTHS_NOM, startOfWeek, weekdayShort } from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const HABIT_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
]

interface Habit {
  id: string
  name: string
  color: string
  goalDays: number
  createdAt: string
}

type HabitLog = Record<string, boolean> // ключ: `${habitId}|${yyyy-mm-dd}`

function logKey(habitId: string, iso: string) {
  return `${habitId}|${iso}`
}

/** Серия: сколько дней подряд до сегодняшнего отмечено (включая сегодня). */
function streakOf(log: HabitLog, habitId: string): number {
  let n = 0
  const today = new Date()
  for (let i = 0; i < 3650; i++) {
    const d = addDays(today, -i)
    if (d > today) continue
    if (log[logKey(habitId, dayISO(d))]) n++
    else if (i > 0 || dayISO(d) === dayISO(today)) break
    else break
  }
  return n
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
            <div className="flex gap-2.5">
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
  const [anchor, setAnchor] = useState(() => new Date())
  const [dialog, setDialog] = useState<Habit | null | 'new'>(null)

  const today = new Date()
  const weekStart = startOfWeek(anchor)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const isCurrentWeek = dayISO(weekStart) === dayISO(startOfWeek(today))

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

  const weekDone = habits.reduce((s, h) => s + weekDays.filter((d) => log[logKey(h.id, dayISO(d))]).length, 0)
  const weekTotal = habits.reduce((s, h) => s + Math.min(h.goalDays, 7), 0)

  return (
    <CabinetLayout>
      <PageHeader
        title="Персональный трекер"
        description="Отмечайте выполнение привычек по дням — серии и прогресс сохраняются автоматически"
        action={
          <Button onClick={() => setDialog('new')}>
            <Plus className="w-4 h-4" /> Новая привычка
          </Button>
        }
      />

      {/* Навигация по неделям */}
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Предыдущая неделя" onClick={() => setAnchor(addDays(weekStart, -7))}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="icon" aria-label="Следующая неделя" onClick={() => setAnchor(addDays(weekStart, 7))}>
            <ChevronRight className="w-4 h-4" />
          </Button>
          <div className="font-display font-bold text-lg ml-1 capitalize">
            {MONTHS_NOM[weekStart.getMonth()]} {weekStart.getFullYear()}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {weekTotal > 0 && (
            <span className="text-sm text-muted-foreground tabular-nums">
              Неделя: <span className="text-foreground font-semibold">{weekDone}</span>/{weekTotal}
            </span>
          )}
          {!isCurrentWeek && (
            <Button variant="outline" size="sm" onClick={() => setAnchor(new Date())}>К сегодняшней неделе</Button>
          )}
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
        <div className="bf-card overflow-x-auto">
          <div
            className="min-w-[640px] grid items-center"
            style={{ gridTemplateColumns: 'minmax(190px, 2fr) repeat(7, minmax(46px, 1fr)) 70px' }}
          >
            {/* Шапка дней */}
            <div />
            {weekDays.map((d) => {
              const isToday = dayISO(d) === dayISO(today)
              return (
                <div key={dayISO(d)} className="text-center pb-3 pt-4">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{weekdayShort(d)}</div>
                  <div
                    className={cn(
                      'w-8 h-8 mx-auto mt-1 flex items-center justify-center text-sm font-semibold rounded-full',
                      isToday && 'bg-gradient-to-br from-[hsl(262,95%,76%)] to-[hsl(290,85%,58%)] text-white shadow-[0_0_16px_-2px_hsl(272,90%,60%/0.7)]',
                    )}
                  >
                    {d.getDate()}
                  </div>
                </div>
              )
            })}
            <div className="text-center text-[10px] uppercase tracking-wider text-muted-foreground pb-3 pt-4">Цель</div>

            {/* Строки привычек */}
            {habits.map((h) => {
              const done = weekDays.filter((d) => log[logKey(h.id, dayISO(d))]).length
              const streak = streakOf(log, h.id)
              const reached = done >= h.goalDays
              return (
                <div key={h.id} className="contents">
                  <div className="flex items-center gap-2.5 px-4 py-3 border-t border-border/60">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: h.color, boxShadow: `0 0 8px ${h.color}66` }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{h.name}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                        {streak > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-400">
                            <Flame className="w-3 h-3" /> {streak}
                          </span>
                        )}
                        {streak > 0 && '·'} {done}/{h.goalDays} в неделю
                      </div>
                    </div>
                    <button type="button" aria-label="Редактировать привычку" onClick={() => setDialog(h)} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" aria-label="Удалить привычку" onClick={() => removeHabit(h.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {weekDays.map((d) => {
                    const on = !!log[logKey(h.id, dayISO(d))]
                    const isFuture = dayISO(d) > dayISO(today)
                    return (
                      <div key={dayISO(d)} className="flex items-center justify-center py-3 border-t border-border/60">
                        <button
                          type="button"
                          disabled={isFuture}
                          aria-label={on ? `Снять отметку: ${h.name}, ${dayISO(d)}` : `Отметить: ${h.name}, ${dayISO(d)}`}
                          onClick={() => toggle(h.id, dayISO(d))}
                          className={cn(
                            'w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer',
                            on ? 'border-transparent' : 'border-border hover:border-muted-foreground/50',
                            isFuture && 'opacity-30 cursor-not-allowed',
                          )}
                          style={on ? { background: h.color, boxShadow: `0 0 12px ${h.color}55` } : undefined}
                        >
                          {on && <Check className="w-4 h-4 text-[#0b0614]" strokeWidth={3} />}
                        </button>
                      </div>
                    )
                  })}
                  <div className="flex items-center justify-center py-3 border-t border-border/60">
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                        reached ? 'text-primary border-primary/40 bg-primary/10' : 'text-muted-foreground border-border',
                      )}
                    >
                      {done >= h.goalDays ? '✓' : `${done}/${h.goalDays}`}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {dialog !== null && <HabitDialog initial={dialog === 'new' ? null : dialog} onClose={saveHabit} />}
    </CabinetLayout>
  )
}
