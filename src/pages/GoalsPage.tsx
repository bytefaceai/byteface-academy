import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDashed, Flag, Minus, Pencil, Plus, Trash2, Trophy } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { usePersonal } from '@/store/PersonalStore'
import { linkedGoalCurrent } from '@/lib/personal'
import type { Goal } from '@/types/personal'
import { formatDayLong } from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { controlClass } from '@/components/personal/HabitDialog'
import { Field } from '@/components/personal/PersonalUI'

import { cn } from '@/lib/utils'

const GOAL_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
]

const UNITS = ['₽', '%', 'кг', 'км', 'часов', 'раз', 'шт', '']

/** Шаблоны целей — подсказывают, с чего начать. */
const GOAL_TEMPLATES: Array<{ title: string; color: string; target: number | null; unit: string }> = [
  { title: 'Подушка безопасности', color: '#22d3ee', target: 100000, unit: '₽' },
  { title: 'Прочитать 12 книг', color: '#fbbf24', target: 12, unit: 'шт' },
  { title: 'Пробежать полумарафон', color: '#a78bfa', target: 21, unit: 'км' },
  { title: 'Сбросить 5 кг', color: '#f472b6', target: 5, unit: 'кг' },
  { title: 'Сходить в 10 походов', color: '#34d399', target: 10, unit: 'раз' },
  { title: 'Выучить английский до уровня B2', color: '#60a5fa', target: null, unit: '' },
]

type Status = 'active' | 'done' | 'overdue'

function percent(g: Goal) {
  if (!g.target || g.target <= 0) return g.current > 0 ? 100 : 0
  return Math.min(100, Math.round((g.current / g.target) * 100))
}

function statusOf(g: Goal, todayIso: string): Status {
  if (percent(g) >= 100) return 'done'
  if (g.deadline && g.deadline < todayIso) return 'overdue'
  return 'active'
}

/** Сколько дней до дедлайна (отрицательное — просрочка). */
function daysTo(deadline: string | null, todayIso: string): number | null {
  if (!deadline) return null
  const [ty, tm, td] = todayIso.split('-').map(Number)
  const [dy, dm, dd] = deadline.split('-').map(Number)
  return Math.round((new Date(dy, dm - 1, dd).getTime() - new Date(ty, tm - 1, td).getTime()) / 86400000)
}

function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Кольцевой индикатор прогресса. */
function ProgressRing({ p, color, size = 56 }: { p: number; color: string; size?: number }) {
  const R = 22
  const C = 2 * Math.PI * R
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" className="-rotate-90 shrink-0">
      <circle cx="28" cy="28" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
      <circle
        cx="28"
        cy="28"
        r={R}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(p / 100) * C} ${C}`}
        style={{ filter: `drop-shadow(0 0 5px ${color}88)`, transition: 'stroke-dasharray 0.5s' }}
      />
      <text x="28" y="32" textAnchor="middle" className="rotate-90" style={{ transformOrigin: '28px 28px' }} fill="currentColor" fontSize="13" fontWeight="800">
        {p}%
      </text>
    </svg>
  )
}

const STATUS_BADGE: Record<Status, { label: string; cls: string }> = {
  active: { label: 'В работе', cls: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300' },
  done: { label: 'Выполнена', cls: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' },
  overdue: { label: 'Просрочена', cls: 'border-red-400/40 bg-red-400/10 text-red-300' },
}

function GoalDialog({ initial, onClose }: { initial: Goal | null; onClose: (g: Goal | null) => void }) {
  const { habits, tasks, events, financialGoals } = usePersonal()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [color, setColor] = useState(initial?.color ?? GOAL_COLORS[0].value)
  const [deadline, setDeadline] = useState(initial?.deadline ?? '')
  const [target, setTarget] = useState(initial?.target != null ? String(initial.target) : '')
  const [unit, setUnit] = useState(initial?.unit ? initial.unit : 'none')
  const [linkedHabitIds, setLinkedHabitIds] = useState(initial?.linkedHabitIds ?? [])
  const [linkedTaskIds, setLinkedTaskIds] = useState(initial?.linkedTaskIds ?? [])
  const [linkedEventIds, setLinkedEventIds] = useState(initial?.linkedEventIds ?? [])
  const [linkedFinanceGoalId, setLinkedFinanceGoalId] = useState(initial?.linkedFinanceGoalId ?? '')
  const [autoFromLinks, setAutoFromLinks] = useState(initial?.autoFromLinks ?? false)

  const save = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    const t = Number(target)
    onClose({
      id: initial?.id ?? genId('goal'),
      title: trimmed,
      color,
      deadline: deadline || null,
      target: target !== '' && !Number.isNaN(t) && t > 0 ? t : null,
      unit: unit === 'none' ? '' : unit,
      current: initial?.current ?? 0,
      linkedHabitIds, linkedTaskIds, linkedEventIds,
      linkedFinanceGoalId: linkedFinanceGoalId || undefined,
      autoFromLinks,
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)}>
      <DialogContent className="sm:max-w-md max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? 'Редактировать цель' : 'Новая цель на год'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="g-title">Название</Label>
            <Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: накопить на ноутбук, пробежать марафон" />
          </div>
          <div className="space-y-1.5">
            <Label>Цвет</Label>
            <div className="flex gap-2.5">
              {GOAL_COLORS.map((c) => (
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
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5 col-span-1">
              <Label htmlFor="g-target">Цель (число)</Label>
              <Input id="g-target" type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="100" />
            </div>
            <div className="space-y-1.5 col-span-1">
              <Label>Единица</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">без единицы</SelectItem>
                  {UNITS.filter(Boolean).map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-1">
              <Label htmlFor="g-deadline">Дедлайн</Label>
              <Input id="g-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>
          <section className="rounded-xl border border-border p-4 space-y-3">
            <h3 className="text-sm font-semibold">Связи и автопрогресс</h3>
            <label className="min-h-11 flex items-center gap-3 text-sm cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={autoFromLinks} onChange={(e) => setAutoFromLinks(e.target.checked)} />Считать прогресс из связанных данных</label>
            <Field label="Привычки — сумма их пополнений" hint="Для выбора нескольких удерживайте Ctrl / Cmd"><select multiple className={controlClass} value={linkedHabitIds} onChange={(e) => setLinkedHabitIds(Array.from(e.target.selectedOptions).map((option) => option.value))}>{habits.map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select></Field>
            <Field label="Задачи — число выполненных"><select multiple className={controlClass} value={linkedTaskIds} onChange={(e) => setLinkedTaskIds(Array.from(e.target.selectedOptions).map((option) => option.value))}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></Field>
            <Field label="События — сколько уже наступило"><select multiple className={controlClass} value={linkedEventIds} onChange={(e) => setLinkedEventIds(Array.from(e.target.selectedOptions).map((option) => option.value))}>{events.map((event) => <option key={event.id} value={event.id}>{event.date} · {event.title}</option>)}</select></Field>
            <Field label="Финансовая цель — приоритетный источник"><select className={controlClass} value={linkedFinanceGoalId} onChange={(e) => setLinkedFinanceGoalId(e.target.value)}><option value="">Не связана</option>{financialGoals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></Field>
          </section>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Без числовой цели цель станет галочкой «выполнено / не выполнено». Дедлайн подсвечивается, когда время поджимает.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(null)}>Отмена</Button>
          <Button onClick={save}>{initial ? 'Сохранить' : 'Создать'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Filter = 'all' | Status

export default function GoalsPage() {
  const { goals: storedGoals, setGoals, tasks, events, financialGoals, transactions, entries } = usePersonal()
  const goals = useMemo(() => storedGoals.map((goal) => ({ ...goal, current: linkedGoalCurrent(goal, tasks, events, financialGoals, transactions, entries) })), [storedGoals, tasks, events, financialGoals, transactions, entries])
  const [dialog, setDialog] = useState<Goal | null | 'new'>(null)
  const [filter, setFilter] = useState<Filter>('all')

  const tIso = todayISO()

  const saveGoal = (g: Goal | null) => {
    if (g) setGoals((prev) => (prev.some((x) => x.id === g.id) ? prev.map((x) => (x.id === g.id ? g : x)) : [...prev, g]))
    setDialog(null)
  }

  const patch = (id: string, part: Partial<Goal>) =>
    setGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...part } : g)))

  const remove = (id: string) => setGoals((prev) => prev.filter((g) => g.id !== id))

  // Дедлайн шаблонных целей — конец текущего года
  const yearEnd = `${new Date().getFullYear()}-12-31`
  const addFromTemplate = (t: (typeof GOAL_TEMPLATES)[number]) => {
    if (goals.some((g) => g.title.toLowerCase() === t.title.toLowerCase())) return
    setGoals((prev) => [...prev, { id: genId('goal'), title: t.title, color: t.color, deadline: yearEnd, target: t.target, unit: t.unit, current: 0 }])
  }

  // сортировка: просроченные первыми, потом по дедлайну, выполненные в конец
  const sorted = useMemo(() => {
    return [...goals].sort((a, b) => {
      const sa = statusOf(a, tIso)
      const sb = statusOf(b, tIso)
      const rank = (s: Status) => (s === 'overdue' ? 0 : s === 'active' ? 1 : 2)
      if (rank(sa) !== rank(sb)) return rank(sa) - rank(sb)
      return (a.deadline ?? '9999') < (b.deadline ?? '9999') ? -1 : 1
    })
  }, [goals, tIso])

  const filtered = filter === 'all' ? sorted : sorted.filter((g) => statusOf(g, tIso) === filter)

  const doneCount = goals.filter((g) => statusOf(g, tIso) === 'done').length
  const overdueCount = goals.filter((g) => statusOf(g, tIso) === 'overdue').length
  const avgPercent = goals.length ? Math.round(goals.reduce((s, g) => s + percent(g), 0) / goals.length) : 0

  const counts: Record<Filter, number> = {
    all: goals.length,
    active: goals.length - doneCount - overdueCount,
    done: doneCount,
    overdue: overdueCount,
  }

  return (
    <CabinetLayout>
      <PageHeader
        title="Цели на год"
        description="Ставьте крупные цели, отслеживайте прогресс и дедлайны — статусы считаются автоматически"
        action={
          <Button onClick={() => setDialog('new')}>
            <Plus className="w-4 h-4" /> Новая цель
          </Button>
        }
      />

      {/* Шаблоны целей */}
      <div className="bf-card p-4 mb-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">
          Идеи для целей — нажмите, чтобы добавить
        </div>
        <div className="flex gap-2 flex-wrap">
          {GOAL_TEMPLATES.map((t) => {
            const added = goals.some((g) => g.title.toLowerCase() === t.title.toLowerCase())
            return (
              <button
                key={t.title}
                type="button"
                onClick={() => addFromTemplate(t)}
                disabled={added}
                className={cn(
                  'rounded-xl border px-3.5 py-2 text-sm font-medium transition-all cursor-pointer inline-flex items-center gap-2',
                  added
                    ? 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-300 opacity-70 cursor-default'
                    : 'border-border bg-background/40 hover:border-primary/50 hover:text-primary hover:shadow-[0_0_16px_-6px_hsl(272,90%,60%/0.6)]',
                )}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}66` }} />
                {t.title}
                {added && <CheckCircle2 className="w-3.5 h-3.5" />}
              </button>
            )
          })}
        </div>
      </div>

      {goals.length > 0 && (
        <>
          {/* Сводка года */}
          <div className="bf-card px-5 py-4 mb-5 flex items-center gap-5 flex-wrap">
            <div className="flex items-center gap-3">
              <ProgressRing p={avgPercent} color="#a78bfa" size={64} />
              <div>
                <div className="font-display font-bold text-lg leading-tight">Год на {avgPercent}%</div>
                <div className="text-xs text-muted-foreground">средний прогресс по целям</div>
              </div>
            </div>
            <div className="flex items-center gap-5 ml-auto flex-wrap text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CircleDashed className="w-4 h-4 text-cyan-300" />
                В работе <b>{counts.active}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                Выполнено <b>{doneCount}</b> из <b>{goals.length}</b>
              </span>
              {overdueCount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-red-300">
                  <AlertTriangle className="w-4 h-4" />
                  Просрочено <b>{overdueCount}</b>
                </span>
              )}
            </div>
          </div>

          {/* Фильтры */}
          <div className="flex gap-2 mb-5 flex-wrap">
            {([['all', 'Все'], ['active', 'В работе'], ['done', 'Выполненные'], ['overdue', 'Просроченные']] as Array<[Filter, string]>).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer',
                  filter === f
                    ? 'border-primary/50 bg-primary/15 text-primary shadow-[0_0_14px_-4px_hsl(272,90%,60%/0.6)]'
                    : 'border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40',
                )}
              >
                {label} <span className="opacity-60 tabular-nums">{counts[f]}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {goals.length === 0 ? (
        <div className="bf-card p-12 text-center">
          <Flag className="w-10 h-10 mx-auto text-primary mb-4" />
          <div className="font-bold text-lg mb-2">Целей пока нет</div>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-5">
            Добавьте цель на год — с числовым прогрессом (деньги, километры, проценты) или просто галочкой «выполнено».
          </p>
          <Button onClick={() => setDialog('new')}><Plus className="w-4 h-4" /> Создать цель</Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bf-card p-8 text-center text-sm text-muted-foreground">В этой категории целей нет.</div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {filtered.map((g) => {
            const p = percent(g)
            const finished = p >= 100
            const status = statusOf(g, tIso)
            const dt = daysTo(g.deadline, tIso)
            const urgent = status === 'active' && dt !== null && dt <= 7
            const step = g.target ? Math.max(1, Math.round(g.target / 20)) : 1
            return (
              <div key={g.id} className="bf-card bf-card-hover p-5">
                <div className="flex items-start gap-3">
                  <ProgressRing p={p} color={g.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className={cn('font-semibold truncate', finished && 'line-through opacity-70')}>{g.title}</div>
                      <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', STATUS_BADGE[status].cls)}>
                        {STATUS_BADGE[status].label}
                      </span>
                    </div>
                    <div className={cn('text-[11px] mt-1 flex items-center gap-1.5 flex-wrap', dt !== null && (status === 'overdue' ? 'text-red-300' : urgent ? 'text-amber-300' : 'text-muted-foreground'))}>
                      <CalendarClock className="w-3 h-3" />
                      {g.deadline ? (
                        <>
                          до {formatDayLong(new Date(g.deadline + 'T00:00:00'))}
                          {dt !== null && dt > 0 && ` · осталось ${dt} дн.`}
                          {dt === 0 && ' · дедлайн сегодня!'}
                          {dt !== null && dt < 0 && ` · просрочена на ${-dt} дн.`}
                        </>
                      ) : 'без дедлайна'}
                      {g.target ? ` · цель ${g.target.toLocaleString('ru-RU')} ${g.unit}` : ''}
                    </div>
                  </div>
                  <button type="button" aria-label="Редактировать цель" onClick={() => setDialog(g)} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1 shrink-0">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label="Удалить цель" onClick={() => remove(g.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Прогресс */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground">
                      {g.target ? `${g.current.toLocaleString('ru-RU')} из ${g.target.toLocaleString('ru-RU')} ${g.unit}` : finished ? 'Выполнено' : 'Не выполнено'}
                    </span>
                    <span className="font-bold tabular-nums" style={{ color: g.color }}>{p}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${p}%`, background: `linear-gradient(90deg, ${g.color}99, ${g.color})`, boxShadow: `0 0 12px ${g.color}66` }}
                    />
                  </div>
                </div>

                {/* У управляемых связями целей ручной ввод не конфликтует с источником данных. */}
                {g.autoFromLinks || g.linkedFinanceGoalId ? (
                  <div className="mt-4 rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground leading-relaxed">
                    Прогресс обновляется автоматически{g.linkedFinanceGoalId ? ' из связанной финансовой цели' : g.linkedHabitIds?.length ? ' по записям привычек' : g.linkedTaskIds?.length ? ' по выполненным задачам' : g.linkedEventIds?.length ? ' по наступившим событиям' : ''}. Измените источник или отключите автопрогресс в настройках цели.
                  </div>
                ) : g.target ? (
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Уменьшить прогресс"
                      onClick={() => patch(g.id, { current: Math.max(0, g.current - step) })}
                      className="w-11 h-11 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-muted-foreground/50 transition-colors cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={g.target}
                      value={Math.min(g.current, g.target)}
                      onChange={(e) => patch(g.id, { current: Number(e.target.value) })}
                      aria-label={`Прогресс: ${g.title}`}
                      className="flex-1 min-w-0 h-11 accent-[hsl(272,90%,66%)] cursor-pointer"
                    />
                    <button
                      type="button"
                      aria-label="Увеличить прогресс"
                      onClick={() => patch(g.id, { current: Math.min(g.target!, g.current + step) })}
                      className="w-11 h-11 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      style={{ color: g.color, borderColor: `${g.color}55` }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <Input
                      type="number"
                      min={0}
                      value={g.current}
                      onChange={(e) => patch(g.id, { current: Math.max(0, Number(e.target.value) || 0) })}
                      aria-label={`Текущее значение: ${g.title}`}
                      className="w-24 h-11 text-sm tabular-nums"
                    />
                  </div>
                ) : (
                  <Button
                    variant={finished ? 'outline' : 'default'}
                    size="sm"
                    className="mt-4 w-full"
                    onClick={() => patch(g.id, { current: finished ? 0 : 1 })}
                  >
                    <CheckCircle2 className="w-4 h-4" /> {finished ? 'Вернуть в работу' : 'Отметить выполненной'}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {dialog !== null && <GoalDialog initial={dialog === 'new' ? null : dialog} onClose={saveGoal} />}
    </CabinetLayout>
  )
}
