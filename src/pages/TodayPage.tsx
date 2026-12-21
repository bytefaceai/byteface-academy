import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronRight, Focus, Plus, Settings2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { CabinetLayout } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { useStore } from '@/store/AppStore'
import { dayISO, formatDayLong, weekdayShort } from '@/lib/dates'
import { daysUntil, goalCurrent, habitDone, habitProgress, habitStreak, linkedGoalCurrent, money } from '@/lib/personal'
import { DEFAULT_TODAY_WIDGETS } from '@/types/personal'
import { emptyTask } from '@/components/personal/TaskDialog'
import { PanelTitle, ProgressRing, StatCard } from '@/components/personal/PersonalUI'
import { cn } from '@/lib/utils'

const WIDGET_NAMES: Record<string, string> = { capture: 'Быстрый захват', habits: 'Привычки', tasks: 'Задачи', timeline: 'Расписание', focus: 'Фокус', finance: 'Финансы', goals: 'Цели', countdowns: 'Обратные отсчёты', review: 'Обзор и рекомендации' }

export default function TodayPage() {
  const { currentUser } = useStore()
  const { habits, entries, habitLog, addHabitEntry, tasks, setTasks, completeTask, events, focusSessions, transactions, financialGoals, goals, countdowns, settings, setSettings } = usePersonal()
  const [quick, setQuick] = useState('')
  const [customize, setCustomize] = useState(false)
  const [draftWidgets, setDraftWidgets] = useState<string[]>([])
  const today = dayISO(new Date())
  const activeHabits = habits.filter((habit) => !habit.paused)
  const todayTasks = tasks.filter((task) => task.status !== 'done' && (task.scheduledDate === today || task.dueDate === today || task.status === 'in_progress')).sort((a,b) => (a.start ?? '99').localeCompare(b.start ?? '99'))
  const todayEvents = events.filter((event) => event.date === today).sort((a,b) => (a.start ?? '').localeCompare(b.start ?? ''))
  const monthTx = transactions.filter((tx) => tx.date.startsWith(today.slice(0,7)))
  const income = monthTx.filter((tx) => tx.type === 'income').reduce((sum,tx) => sum + tx.amount, 0)
  const expense = monthTx.filter((tx) => tx.type === 'expense').reduce((sum,tx) => sum + tx.amount, 0)
  const focusToday = focusSessions.filter((session) => session.startedAt.slice(0,10) === today).reduce((sum,session) => sum + session.actualMin, 0)
  const habitCompletion = activeHabits.length ? Math.round(activeHabits.filter((habit) => habitDone(habit, entries, habitLog, today)).length / activeHabits.length * 100) : 0
  const doneTasks = tasks.filter((task) => task.completedAt?.slice(0,10) === today).length
  const firstName = (currentUser?.name ?? 'друг').split(' ')[0]

  const recommendations = useMemo(() => {
    const list: string[] = []
    if (activeHabits.length && habitCompletion < 50) list.push('Начните с одной короткой привычки: частичный прогресс тоже сохраняется.')
    if (tasks.some((task) => task.status === 'inbox')) { const count = tasks.filter((task) => task.status === 'inbox').length; const word = count % 10 === 1 && count % 100 !== 11 ? 'задача' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20) ? 'задачи' : 'задач'; list.push(`У вас ${count} ${word} без даты и плана. Назначьте им день или приоритет — иначе они потеряются.`) }
    if (income > 0 && expense / income > .9) list.push('Расходы выше 90% доходов месяца — проверьте бюджеты и прогноз.')
    if (!list.length) list.push('День под контролем. Завершите одну важную задачу и оставьте время на восстановление.')
    return list
  }, [activeHabits.length, habitCompletion, tasks, income, expense])

  const quickAdd = () => {
    if (!quick.trim()) return
    setTasks((items) => [...items, emptyTask(quick.trim())]); setQuick(''); toast.success('Сохранено в «Без плана»')
  }
  const openCustomize = () => { setDraftWidgets([...settings.todayWidgets]); setCustomize(true) }
  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= draftWidgets.length) return
    const next = [...draftWidgets]; [next[index], next[target]] = [next[target], next[index]]; setDraftWidgets(next)
  }
  const toggleWidget = (id: string) => setDraftWidgets((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])

  const renderWidget = (id: string) => {
    if (id === 'capture') return <section key={id} className="bf-card p-5"><PanelTitle title="Быстрый захват" description="Мысль сразу попадёт в список «Без плана», без выбора даты и приоритета" /><div className="flex gap-2"><Input aria-label="Новая мысль" value={quick} onChange={(e) => setQuick(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') quickAdd() }} placeholder="Что нужно не забыть?" /><Button onClick={quickAdd}><Plus className="w-4 h-4" />Добавить</Button></div></section>
    if (id === 'habits') return <section key={id} className="bf-card p-5"><PanelTitle title="Привычки на сегодня" description={`${activeHabits.filter((habit) => habitDone(habit, entries, habitLog, today)).length} из ${activeHabits.length} выполнено`} link={{ to: '/tracker', label: 'Открыть трекер' }} />{activeHabits.length ? <div className="grid sm:grid-cols-2 gap-3">{activeHabits.slice(0,6).map((habit) => <div key={habit.id} className="flex items-center gap-3 rounded-xl border border-border p-3"><button type="button" aria-label={`Отметить ${habit.name}`} onClick={() => addHabitEntry({ habitId: habit.id, date: today, value: habit.target ?? 1, source: 'manual' })} className="rounded-full focus-visible:ring-2 focus-visible:ring-ring"><ProgressRing value={habitProgress(habit, entries, habitLog, today)} color={habit.color} size={64} /></button><div className="min-w-0"><div className="text-sm font-medium truncate">{habit.name}</div><div className="text-xs text-muted-foreground mt-1">Серия {habitStreak(habit, entries, habitLog)} дн.</div></div></div>)}</div> : <EmptyLink to="/tracker" label="Создать первую привычку" />}</section>
    if (id === 'tasks') return <section key={id} className="bf-card p-5"><PanelTitle title="Задачи дня" description={`${doneTasks} выполнено сегодня`} link={{ to: '/tasks', label: 'Все задачи' }} />{todayTasks.length ? <div className="space-y-2">{todayTasks.slice(0,6).map((task) => <div key={task.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"><button type="button" aria-label={`Выполнить ${task.title}`} onClick={() => completeTask(task)} className="w-11 h-11 inline-flex items-center justify-center text-muted-foreground hover:text-emerald-300"><Check className="w-5 h-5" /></button><div className="flex-1 min-w-0"><div className="text-sm truncate">{task.title}</div><div className="text-xs text-muted-foreground">{task.start ? `${task.start} · ` : ''}{task.durationMin} мин</div></div></div>)}</div> : <EmptyLink to="/tasks" label="Добавить задачу на сегодня" />}</section>
    if (id === 'timeline') return <section key={id} className="bf-card p-5"><PanelTitle title="Временная шкала" description="События и задачи в одном календаре" link={{ to: '/planner', label: 'Планер' }} />{todayEvents.length ? <div className="relative pl-5 space-y-3 before:absolute before:left-1 before:top-2 before:bottom-2 before:w-px before:bg-border">{todayEvents.map((event) => <Link to="/planner" key={event.id} className="relative flex items-center gap-3 min-h-11 group"><span className="absolute -left-[19px] w-2.5 h-2.5 rounded-full" style={{ background: event.color }} /><span className="text-xs tabular-nums text-muted-foreground w-20">{event.start ?? 'Весь день'}</span><span className="text-sm group-hover:text-primary">{event.title}</span></Link>)}</div> : <EmptyLink to="/planner" label="Спланировать день" />}</section>
    if (id === 'focus') return <section key={id} className="bf-card p-5"><PanelTitle title="Фокус" description="Один понятный следующий шаг" /><div className="flex items-center gap-4"><ProgressRing value={Math.min(100, focusToday / 120 * 100)} color="#34d399" label={`${Math.round(focusToday)}`} sublabel="минут сегодня" /><div className="flex-1"><p className="text-sm text-muted-foreground mb-3">Сохраняйте факт после сессии — он попадёт в план/факт задачи.</p><Link to="/tasks"><Button><Focus className="w-4 h-4" />Начать фокус</Button></Link></div></div></section>
    if (id === 'finance') return <section key={id} className="bf-card p-5"><PanelTitle title="Финансы месяца" description="Переводы не дублируют доходы и расходы" link={{ to: '/finance', label: 'Открыть финансы' }} /><div className="grid grid-cols-3 gap-3"><StatCard label="Доходы" value={money(income)} tone="text-cyan-300" /><StatCard label="Расходы" value={money(expense)} tone="text-pink-300" /><StatCard label="Остаток" value={money(income-expense)} tone={income-expense >= 0 ? 'text-emerald-300' : 'text-red-300'} /></div>{financialGoals[0] && <div className="mt-4"><div className="flex justify-between text-xs mb-2"><span>{financialGoals[0].title}</span><span>{money(goalCurrent(financialGoals[0], transactions))} / {money(financialGoals[0].target)}</span></div><div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${Math.min(100, goalCurrent(financialGoals[0], transactions) / financialGoals[0].target * 100)}%` }} /></div></div>}</section>
    if (id === 'goals') return <section key={id} className="bf-card p-5"><PanelTitle title="Цели в работе" link={{ to: '/goals', label: 'Все цели' }} />{goals.length ? <div className="space-y-4">{goals.slice(0,4).map((goal) => { const current = linkedGoalCurrent(goal,tasks,events,financialGoals,transactions,entries); const percent = goal.target ? Math.min(100, current / goal.target * 100) : current > 0 ? 100 : 0; return <Link key={goal.id} to="/goals" className="block group"><div className="flex justify-between text-sm mb-1"><span className="group-hover:text-primary">{goal.title}</span><span>{Math.round(percent)}%</span></div><div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full" style={{ width: `${percent}%`, background: goal.color }} /></div></Link>})}</div> : <EmptyLink to="/goals" label="Поставить цель" />}</section>
    if (id === 'countdowns') return <section key={id} className="bf-card p-5"><PanelTitle title="Обратные отсчёты" link={{ to: '/planner-tools', label: 'Управлять' }} />{countdowns.length ? <div className="grid grid-cols-2 gap-3">{countdowns.slice(0,4).map((item) => { const days = daysUntil(item.date); return <div key={item.id} className="rounded-xl border border-border p-3"><div className="font-display text-2xl font-bold" style={{ color: item.color }}>{days >= 0 ? days : `+${-days}`}</div><div className="text-xs text-muted-foreground">{days >= 0 ? 'дней до' : 'дней после'} · {item.title}</div></div>})}</div> : <EmptyLink to="/planner-tools" label="Добавить важную дату" />}</section>
    if (id === 'review') return <section key={id} className="bf-card p-5"><PanelTitle title="Рекомендация на сегодня" description="На основе реальных привычек, задач и финансов" /><div className="flex gap-3"><Sparkles className="w-5 h-5 text-primary shrink-0" /><p className="text-sm leading-relaxed">{recommendations[0]}</p></div><Link to="/review" className="min-h-11 inline-flex items-center gap-2 text-sm text-primary mt-3">Еженедельный и месячный обзор<ArrowRight className="w-4 h-4" /></Link></section>
    return null
  }

  return <CabinetLayout><div className="mb-6 flex items-start justify-between gap-4 flex-wrap"><div><div className="text-xs uppercase tracking-widest text-muted-foreground">{weekdayShort(new Date())}, {formatDayLong(new Date())}</div><h1 className="font-display text-2xl sm:text-3xl font-bold mt-2">Сегодня, {firstName}</h1><p className="text-sm text-muted-foreground mt-2">Только нужное для следующего шага — без перегруженной сводки.</p></div><Button variant="outline" onClick={openCustomize}><Settings2 className="w-4 h-4" />Настроить экран</Button></div><div className="space-y-4">{settings.todayWidgets.map(renderWidget)}</div>{!settings.todayWidgets.length && <div className="bf-card p-8 text-center"><p className="text-sm text-muted-foreground mb-4">Все блоки скрыты.</p><Button onClick={openCustomize}>Выбрать блоки</Button></div>}
    <Dialog open={customize} onOpenChange={setCustomize}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Экран «Сегодня»</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Включайте блоки и меняйте их порядок. Настройка сохраняется локально.</p><div className="space-y-2">{DEFAULT_TODAY_WIDGETS.map((id) => { const index = draftWidgets.indexOf(id); const enabled = index >= 0; return <div key={id} className={cn('flex items-center gap-2 rounded-lg border p-2', enabled ? 'border-primary/40 bg-primary/5' : 'border-border')}><label className="flex flex-1 items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={enabled} onChange={() => toggleWidget(id)} /><span className="text-sm">{WIDGET_NAMES[id]}</span></label>{enabled && <><button type="button" aria-label={`Поднять ${WIDGET_NAMES[id]}`} className="w-11 h-11 inline-flex items-center justify-center" onClick={() => moveWidget(index,-1)}><ArrowUp className="w-4 h-4" /></button><button type="button" aria-label={`Опустить ${WIDGET_NAMES[id]}`} className="w-11 h-11 inline-flex items-center justify-center" onClick={() => moveWidget(index,1)}><ArrowDown className="w-4 h-4" /></button></>}</div>})}</div><DialogFooter><Button variant="outline" onClick={() => setCustomize(false)}>Отмена</Button><Button onClick={() => { setSettings((current) => ({ ...current, todayWidgets: draftWidgets })); setCustomize(false); toast.success('Экран обновлён') }}>Сохранить</Button></DialogFooter></DialogContent></Dialog>
  </CabinetLayout>
}

function EmptyLink({ to, label }: { to: string; label: string }) {
  return <Link to={to} className="min-h-11 inline-flex items-center gap-2 text-sm text-primary hover:underline"><Plus className="w-4 h-4" />{label}<ChevronRight className="w-4 h-4" /></Link>
}
