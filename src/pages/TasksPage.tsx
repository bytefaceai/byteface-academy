import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, Check, CheckCircle2, Clock3, Columns3, Focus, GripVertical, Inbox, List, Pause, Play, Plus, Search, Square, Tag, TimerReset, Trash2, Wand2, ArrowLeft, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { autoSchedule, toTime } from '@/lib/personal'
import { dayISO } from '@/lib/dates'
import { PRIORITY_LABELS, type PlannedEvent, type Task, type TaskStatus } from '@/types/personal'
import { EmptyState, PanelTitle, SectionTabs, StatCard } from '@/components/personal/PersonalUI'
import { controlClass } from '@/components/personal/HabitDialog'
import { emptyTask, TaskDialog } from '@/components/personal/TaskDialog'
import { cn } from '@/lib/utils'

type Tab = 'inbox' | 'list' | 'matrix' | 'kanban' | 'focus'
const STATUS_LABELS: Record<TaskStatus, string> = { inbox: 'Без плана', todo: 'К выполнению', in_progress: 'В работе', done: 'Готово' }
const STATUS_ORDER: TaskStatus[] = ['inbox', 'todo', 'in_progress', 'done']

export default function TasksPage() {
  const { tasks, setTasks, events, setEvents, focusSessions, setFocusSessions, completeTask, scheduleTask } = usePersonal()
  const [tab, setTab] = useState<Tab>('inbox')
  const [quick, setQuick] = useState('')
  const [editing, setEditing] = useState<Task | null>(null)
  const [search, setSearch] = useState('')
  const [priority, setPriority] = useState('all')
  const [tag, setTag] = useState('all')
  const [planDate, setPlanDate] = useState(dayISO(new Date()))
  const [workStart, setWorkStart] = useState('09:00')
  const [workEnd, setWorkEnd] = useState('18:00')
  const [focusTaskId, setFocusTaskId] = useState('')
  const [focusMinutes, setFocusMinutes] = useState('25')
  const [focusSeconds, setFocusSeconds] = useState(25 * 60)
  const [focusRunning, setFocusRunning] = useState(false)
  const [dragged, setDragged] = useState<string | null>(null)
  const today = dayISO(new Date())

  useEffect(() => {
    if (!focusRunning) return
    const timer = window.setInterval(() => setFocusSeconds((seconds) => {
      if (seconds > 0) return seconds - 1
      setFocusRunning(false)
      toast.success('Фокус-сессия завершена — сохраните факт')
      return 0
    }), 1000)
    return () => window.clearInterval(timer)
  }, [focusRunning])

  const tags = useMemo(() => [...new Set(tasks.flatMap((task) => task.tags))].sort(), [tasks])
  const visibleTasks = tasks.filter((task) => (!search || `${task.title} ${task.notes ?? ''}`.toLowerCase().includes(search.toLowerCase())) && (priority === 'all' || task.priority === priority) && (tag === 'all' || task.tags.includes(tag)))
  const inbox = tasks.filter((task) => task.status === 'inbox')
  const dueToday = tasks.filter((task) => task.status !== 'done' && (task.dueDate === today || task.scheduledDate === today))
  const plannedMinutes = tasks.filter((task) => task.scheduledDate === today).reduce((sum, task) => sum + task.durationMin, 0)
  const actualMinutes = tasks.filter((task) => task.scheduledDate === today || task.completedAt?.slice(0, 10) === today).reduce((sum, task) => sum + (task.actualMin ?? 0), 0)
  const focusTask = tasks.find((task) => task.id === focusTaskId)

  const quickAdd = () => {
    if (!quick.trim()) return
    setTasks((items) => [...items, emptyTask(quick.trim())])
    setQuick('')
    toast.success('Задача сохранена без плана')
  }
  const saveTask = (task: Task | null) => {
    if (task) {
      setTasks((items) => items.some((item) => item.id === task.id) ? items.map((item) => item.id === task.id ? task : item) : [...items, task])
      if (task.scheduledDate && task.start) scheduleTask(task, task.scheduledDate, task.start)
    }
    setEditing(null)
  }
  const removeTask = (task: Task) => {
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return
    setTasks((items) => items.filter((item) => item.id !== task.id))
    if (task.eventId) setEvents((items) => items.filter((event) => event.id !== task.eventId))
  }
  const moveTask = (task: Task, direction: -1 | 1) => {
    const index = STATUS_ORDER.indexOf(task.status)
    const status = STATUS_ORDER[Math.max(0, Math.min(3, index + direction))]
    setTasks((items) => items.map((item) => item.id === task.id ? { ...item, status, completedAt: status === 'done' ? new Date().toISOString() : undefined } : item))
  }

  const rebuildDay = () => {
    const remainingEvents = events.filter((event) => !(event.date === planDate && event.taskId))
    const resetTasks = tasks.map((task) => task.scheduledDate === planDate || (task.eventId && events.some((event) => event.id === task.eventId && event.date === planDate)) ? { ...task, scheduledDate: undefined, start: undefined, eventId: undefined } : task)
    const result = autoSchedule(resetTasks, remainingEvents, planDate, workStart, workEnd)
    const additions: PlannedEvent[] = result.scheduled.map(({ task, start, end }) => ({ id: task.eventId ?? genId('evt'), title: task.title, date: planDate, start, end, color: '#a78bfa', taskId: task.id, goalId: task.goalId }))
    const scheduleMap = new Map(result.scheduled.map((item) => [item.task.id, item]))
    setEvents([...remainingEvents, ...additions])
    setTasks(resetTasks.map((task) => {
      const scheduled = scheduleMap.get(task.id)
      if (!scheduled) return task
      const event = additions.find((item) => item.taskId === task.id)!
      return { ...task, scheduledDate: planDate, start: scheduled.start, eventId: event.id, status: task.status === 'inbox' ? 'todo' : task.status }
    }))
    toast[result.unscheduled.length ? 'warning' : 'success'](result.unscheduled.length ? `Размещено ${result.scheduled.length}, не хватило времени для ${result.unscheduled.length}` : `Расписание построено: ${result.scheduled.length} задач`)
  }

  const saveFocus = () => {
    const planned = Math.max(1, Number(focusMinutes) || 25)
    const elapsedSeconds = Math.max(0, planned * 60 - focusSeconds)
    if (elapsedSeconds < 10) return toast.error('Сессия короче 10 секунд — пока нечего сохранять')
    const actual = Math.round(elapsedSeconds / 60 * 10) / 10
    setFocusSessions((items) => [...items, { id: genId('focus'), taskId: focusTaskId || undefined, startedAt: new Date(Date.now() - elapsedSeconds * 1000).toISOString(), endedAt: new Date().toISOString(), plannedMin: planned, actualMin: actual, mode: 'pomodoro' }])
    if (focusTaskId) setTasks((items) => items.map((task) => task.id === focusTaskId ? { ...task, actualMin: (task.actualMin ?? 0) + actual, status: task.status === 'inbox' ? 'in_progress' : task.status } : task))
    setFocusSeconds(planned * 60); setFocusRunning(false)
    toast.success(`Факт сохранён: ${actual} мин`)
  }

  const renderTask = (task: Task, compact = false) => <article key={task.id} draggable onDragStart={() => setDragged(task.id)} className="rounded-xl border border-border bg-background/60 p-3 space-y-2">
    <div className="flex items-start gap-2"><GripVertical className="w-4 h-4 mt-1 text-muted-foreground cursor-grab shrink-0" /><button type="button" aria-label={task.status === 'done' ? `Вернуть ${task.title}` : `Выполнить ${task.title}`} onClick={() => task.status === 'done' ? setTasks((items) => items.map((item) => item.id === task.id ? { ...item, status: 'todo', completedAt: undefined } : item)) : completeTask(task)} className={cn('w-11 h-11 -my-2 inline-flex items-center justify-center shrink-0', task.status === 'done' ? 'text-emerald-300' : 'text-muted-foreground hover:text-primary')}>{task.status === 'done' ? <CheckCircle2 className="w-5 h-5" /> : <Check className="w-5 h-5" />}</button><button type="button" onClick={() => setEditing(task)} className="flex-1 min-w-0 text-left min-h-11"><span className={cn('block text-sm font-medium', task.status === 'done' && 'line-through text-muted-foreground')}>{task.title}</span><span className="text-[11px] text-muted-foreground">{PRIORITY_LABELS[task.priority]} · {task.durationMin} мин{task.dueDate ? ` · до ${task.dueDate}` : ''}</span></button></div>
    {!compact && <>{task.subtasks.length > 0 && <div className="text-xs text-muted-foreground">Шаги: {task.subtasks.filter((sub) => sub.done).length}/{task.subtasks.length}</div>}<div className="flex items-center gap-2 flex-wrap">{task.tags.map((item) => <span key={item} className="inline-flex items-center gap-1 text-[10px] rounded-full bg-muted px-2 py-1"><Tag className="w-3 h-3" />{item}</span>)}{task.attachments.length > 0 && <span className="text-[10px] text-muted-foreground">Вложений: {task.attachments.length}</span>}</div></>}
    <div className="flex items-center gap-1 flex-wrap"><Button size="sm" variant="outline" onClick={() => setEditing(task)}>Открыть</Button>{task.status !== 'inbox' && task.status !== 'done' && <Button size="sm" variant="outline" onClick={() => scheduleTask(task, planDate, task.start || workStart)}><CalendarClock className="w-4 h-4" />{task.start ? task.start : 'В день'}</Button>}{task.status !== 'inbox' && <button type="button" aria-label="Переместить назад" className="w-11 h-11 inline-flex items-center justify-center" onClick={() => moveTask(task, -1)}><ArrowLeft className="w-4 h-4" /></button>}{task.status !== 'done' && <button type="button" aria-label="Переместить вперёд" className="w-11 h-11 inline-flex items-center justify-center" onClick={() => moveTask(task, 1)}><ArrowRight className="w-4 h-4" /></button>}<button type="button" aria-label={`Удалить ${task.title}`} className="w-11 h-11 inline-flex items-center justify-center text-muted-foreground hover:text-destructive" onClick={() => removeTask(task)}><Trash2 className="w-4 h-4" /></button></div>
  </article>

  return <CabinetLayout><PageHeader title="Задачи и фокус" description="Список без плана, приоритеты, матрица, Kanban, авторасписание и честный план/факт" action={<Button onClick={() => setEditing(emptyTask())}><Plus className="w-4 h-4" />Новая задача</Button>} />
    <SectionTabs value={tab} onChange={setTab} items={[{ id: 'inbox', label: `Без плана · ${inbox.length}`, icon: <Inbox className="w-4 h-4" /> },{ id: 'list', label: 'Список', icon: <List className="w-4 h-4" /> },{ id: 'matrix', label: 'Матрица' },{ id: 'kanban', label: 'Kanban', icon: <Columns3 className="w-4 h-4" /> },{ id: 'focus', label: 'Фокус', icon: <Focus className="w-4 h-4" /> }]} />

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"><StatCard label="Сегодня" value={String(dueToday.length)} hint="активных задач" icon={<CalendarClock className="w-4 h-4 text-primary" />} /><StatCard label="Без плана" value={String(inbox.length)} hint="нужно распределить" icon={<Inbox className="w-4 h-4 text-cyan-300" />} /><StatCard label="План" value={`${plannedMinutes} мин`} hint="на сегодня" icon={<Clock3 className="w-4 h-4 text-amber-300" />} /><StatCard label="Факт" value={`${Math.round(actualMinutes * 10) / 10} мин`} hint="фокус-сессии" icon={<Focus className="w-4 h-4 text-emerald-300" />} /></div>

    <div className="bf-card p-4 mb-5"><PanelTitle title="Авторасписание" description="Приоритет → дедлайн → длительность → занятость. Старые автоблоки выбранного дня перестраиваются." /><div className="grid grid-cols-2 sm:grid-cols-5 gap-3"><Input aria-label="День авторасписания" type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} /><Input aria-label="Начало рабочего дня" type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} /><Input aria-label="Конец рабочего дня" type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} /><Button onClick={rebuildDay}><Wand2 className="w-4 h-4" />Построить день</Button><Button variant="outline" onClick={() => setTab('focus')}><Focus className="w-4 h-4" />Начать фокус</Button></div></div>

    {tab === 'inbox' && <div className="space-y-5"><div className="bf-card p-5"><PanelTitle title="Быстрый захват" description="Сначала записывайте, потом распределяйте — Enter тоже работает" /><div className="flex gap-2"><Input aria-label="Быстрая задача" value={quick} onChange={(e) => setQuick(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') quickAdd() }} placeholder="Например, позвонить врачу" /><Button onClick={quickAdd}><Plus className="w-4 h-4" />Сохранить</Button></div></div>{inbox.length ? <div className="grid md:grid-cols-2 gap-3">{inbox.map((task) => renderTask(task))}</div> : <EmptyState title="Здесь пока пусто" description="Все мысли распределены по плану. Добавьте новую задачу быстрым захватом." icon={<Inbox className="w-6 h-6" />} />}</div>}

    {tab === 'list' && <><div className="grid sm:grid-cols-3 gap-3 mb-5"><label className="relative"><Search className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" /><Input aria-label="Поиск задач" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск" /></label><select aria-label="Фильтр приоритета" className={controlClass} value={priority} onChange={(e) => setPriority(e.target.value)}><option value="all">Все приоритеты</option>{Object.entries(PRIORITY_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select><select aria-label="Фильтр тега" className={controlClass} value={tag} onChange={(e) => setTag(e.target.value)}><option value="all">Все теги</option>{tags.map((item) => <option key={item}>{item}</option>)}</select></div>{visibleTasks.length ? <div className="grid md:grid-cols-2 gap-3">{visibleTasks.map((task) => renderTask(task))}</div> : <EmptyState title="Ничего не найдено" description="Измените фильтры или создайте новую задачу." />}</>}

    {tab === 'matrix' && <div className="grid md:grid-cols-2 gap-4">{[[true,true,'Срочно и важно','Делать сейчас','border-red-400/40'],[true,false,'Важно, не срочно','Планировать','border-cyan-400/40'],[false,true,'Срочно, не важно','Делегировать','border-amber-400/40'],[false,false,'Не срочно и не важно','Упростить или убрать','border-border']].map(([important,urgent,title,description,border]) => { const list = tasks.filter((task) => task.status !== 'done' && task.important === important && task.urgent === urgent); return <section key={String(title)} className={cn('bf-card p-4 border', border)}><PanelTitle title={String(title)} description={`${description} · ${list.length}`} /><div className="space-y-3">{list.map((task) => renderTask(task, true))}{!list.length && <p className="text-sm text-muted-foreground">Пусто</p>}</div></section>})}</div>}

    {tab === 'kanban' && <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">{STATUS_ORDER.map((status) => { const list = tasks.filter((task) => task.status === status); return <section key={status} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragged) setTasks((items) => items.map((task) => task.id === dragged ? { ...task, status, completedAt: status === 'done' ? new Date().toISOString() : undefined } : task)); setDragged(null) }} className="rounded-xl border border-dashed border-border bg-background/30 p-3 min-h-40"><h2 className="font-semibold text-sm mb-3">{STATUS_LABELS[status]} <span className="text-muted-foreground">{list.length}</span></h2><div className="space-y-3">{list.map((task) => renderTask(task, true))}</div></section>})}</div>}

    {tab === 'focus' && <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4"><div className="bf-card p-5 text-center"><PanelTitle title="Фокус-сессия" description="Время сохраняется в задачу и статистику план/факт" /><div className="grid grid-cols-2 gap-3 text-left mb-5"><select aria-label="Задача фокуса" className={controlClass} value={focusTaskId} onChange={(e) => { setFocusTaskId(e.target.value); const selected = tasks.find((task) => task.id === e.target.value); if (selected) { setFocusMinutes(String(selected.durationMin)); setFocusSeconds(selected.durationMin * 60) } }}><option value="">Свободный фокус</option>{tasks.filter((task) => task.status !== 'done').map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select><Input aria-label="Длительность фокуса" type="number" min="1" value={focusMinutes} onChange={(e) => { setFocusMinutes(e.target.value); setFocusSeconds(Math.max(1, Number(e.target.value) || 25) * 60); setFocusRunning(false) }} /></div><div className="font-display font-bold text-5xl tabular-nums my-8">{toTime(Math.floor(focusSeconds / 60))}:{String(focusSeconds % 60).padStart(2, '0')}</div>{focusTask && <p className="text-sm text-muted-foreground mb-4">{focusTask.title}</p>}<div className="flex justify-center gap-2 flex-wrap"><Button variant="outline" onClick={() => setFocusRunning(!focusRunning)}>{focusRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{focusRunning ? 'Пауза' : 'Старт'}</Button><Button variant="outline" onClick={() => { setFocusRunning(false); setFocusSeconds(Math.max(1, Number(focusMinutes) || 25) * 60) }}><TimerReset className="w-4 h-4" />Сброс</Button><Button onClick={saveFocus}><Square className="w-4 h-4" />Сохранить факт</Button></div></div><div className="bf-card p-5"><PanelTitle title="Сессии сегодня" description={`${focusSessions.filter((session) => session.startedAt.slice(0,10) === today).length} записей`} /><div className="space-y-2">{focusSessions.filter((session) => session.startedAt.slice(0,10) === today).map((session) => <div key={session.id} className="rounded-lg border border-border p-3 flex items-center gap-3"><Focus className="w-4 h-4 text-primary" /><div className="flex-1"><div className="text-sm">{tasks.find((task) => task.id === session.taskId)?.title ?? habitsName(session.habitId) ?? 'Свободный фокус'}</div><div className="text-xs text-muted-foreground">{new Date(session.startedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</div></div><b className="text-sm">{session.actualMin} мин</b></div>)}{!focusSessions.some((session) => session.startedAt.slice(0,10) === today) && <p className="text-sm text-muted-foreground">Запустите первую сессию — факт появится здесь.</p>}</div>{plannedMinutes > 0 && <div className="mt-5 rounded-lg border border-border p-3 text-sm"><b>План/факт:</b> {Math.round(actualMinutes / plannedMinutes * 100)}%<div className="h-2 rounded-full bg-muted mt-2 overflow-hidden"><div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, actualMinutes / plannedMinutes * 100)}%` }} /></div></div>}</div></div>}

    {editing && <TaskDialog initial={editing} onClose={saveTask} />}
  </CabinetLayout>

  function habitsName(id?: string) { return id ? 'Привычка' : undefined }
}
