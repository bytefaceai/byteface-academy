import { useEffect, useMemo, useState } from 'react'
import { Camera, Check, Clock3, Pause, Play, Plus, Square, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { dailyEntries, dailyValue, fileToDataUrl, habitStatus, moodCorrelation, toTime } from '@/lib/personal'
import { dayISO } from '@/lib/dates'
import type { Habit, HabitStatus } from '@/types/personal'
import { Field, ProgressRing } from './PersonalUI'
import { controlClass } from './HabitDialog'

export function HabitDetailsDialog({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const { entries, habitLog, addHabitEntry, removeHabitEntry, markHabit, setFocusSessions } = usePersonal()
  const [date, setDate] = useState(dayISO(new Date()))
  const [amount, setAmount] = useState(String(habit.target ?? 1))
  const [note, setNote] = useState('')
  const [mood, setMood] = useState('')
  const [photo, setPhoto] = useState('')
  const [running, setRunning] = useState(false)
  const [phase, setPhase] = useState<'focus' | 'break'>('focus')
  const focusSeconds = (habit.timer?.focusMinutes ?? 25) * 60
  const [seconds, setSeconds] = useState(habit.timer?.mode === 'pomodoro' ? focusSeconds : 0)

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      setSeconds((current) => {
        if (habit.timer?.mode === 'stopwatch') return current + 1
        if (current > 0) return current - 1
        setRunning(false)
        toast.success(phase === 'focus' ? 'Фокус завершён. Время перерыва.' : 'Перерыв завершён')
        return 0
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, habit.timer?.mode, phase])

  const dayList = dailyEntries(entries, habit.id, date)
  const value = dailyValue(entries, habit.id, date)
  const status = habitStatus(habit, entries, habitLog, date)
  const ownEntries = useMemo(() => entries.filter((entry) => entry.habitId === habit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [entries, habit.id])
  const correlations = moodCorrelation(habit, entries)
  const progress = habit.kind === 'quit' ? (status === 'done' ? 100 : 0) : Math.min(100, Math.round(value / Math.max(habit.target ?? 1, 1) * 100))

  const addProgress = () => {
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric < 0) return toast.error('Введите корректное значение')
    addHabitEntry({ habitId: habit.id, date, value: numeric, note: note.trim() || undefined, mood: mood ? Number(mood) : undefined, photo: photo || undefined, source: 'manual' })
    setNote(''); setPhoto('')
    toast.success('Прогресс добавлен в дневник')
  }

  const finishTimer = () => {
    setRunning(false)
    const elapsed = habit.timer?.mode === 'stopwatch' ? seconds : Math.max(0, focusSeconds - seconds)
    const minutes = Math.max(1, Math.round(elapsed / 60))
    if (elapsed < 10) return toast.error('Сессия короче 10 секунд — не сохраняем')
    addHabitEntry({ habitId: habit.id, date: dayISO(new Date()), value: minutes, status: 'partial', note: `Таймер: ${minutes} мин`, source: 'timer' })
    setFocusSessions((items) => [...items, { id: genId('focus'), habitId: habit.id, startedAt: new Date(Date.now() - elapsed * 1000).toISOString(), endedAt: new Date().toISOString(), plannedMin: habit.timer?.focusMinutes ?? minutes, actualMin: Math.round(elapsed / 60 * 10) / 10, mode: habit.timer?.mode ?? 'stopwatch' }])
    setSeconds(habit.timer?.mode === 'pomodoro' ? focusSeconds : 0)
    toast.success(`Сохранено ${minutes} мин фокуса`)
  }

  const setStatus = (next: HabitStatus) => {
    markHabit(habit, date, next, note.trim() || undefined, mood ? Number(mood) : undefined)
    toast.success(next === 'skip' || next === 'rest' ? 'День защищён от обрыва серии' : 'Статус сохранён')
  }

  const yearDays = Array.from({ length: 52 * 7 }, (_, index) => {
    const day = new Date(); day.setDate(day.getDate() - (52 * 7 - 1 - index)); return dayISO(day)
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl max-h-[94dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{habit.name}</DialogTitle></DialogHeader>
        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5">
          <div className="space-y-5">
            <div className="flex items-center gap-4 rounded-xl border border-border p-4">
              <ProgressRing value={progress} color={habit.color} label={`${Math.round(value * 10) / 10}`} sublabel={`из ${habit.target ?? 1} ${habit.unit ?? 'раз'}`} />
              <div><div className="font-semibold">{status === 'done' ? 'Выполнено' : status === 'partial' ? 'Частично' : status === 'skip' ? 'Пропуск защищён' : status === 'rest' ? 'Выходной' : status === 'fail' ? 'Не выполнено' : 'Пока без отметки'}</div><Field label="Дата дневника"><Input className="mt-2" type="date" max={dayISO(new Date())} value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
            </div>

            <div className="space-y-3 rounded-xl border border-border p-4">
              <h3 className="font-semibold text-sm">Пополнить прогресс</h3>
              <div className="grid grid-cols-2 gap-3"><Field label={`Значение, ${habit.unit ?? 'раз'}`}><Input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label="Настроение"><select className={controlClass} value={mood} onChange={(e) => setMood(e.target.value)}><option value="">Не выбрано</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></Field></div>
              <Field label="Заметка"><textarea className={controlClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что получилось, что помешало?" /></Field>
              <label className="min-h-11 inline-flex items-center gap-2 rounded-md border border-border px-3 text-sm cursor-pointer hover:bg-muted/50"><Camera className="w-4 h-4" /> {photo ? 'Фото прикреплено' : 'Добавить фото'}<input className="sr-only" type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void fileToDataUrl(file).then(setPhoto).catch((error) => toast.error(error.message)) }} /></label>
              {photo && <img src={photo} alt="Вложение дневника" className="max-h-36 rounded-lg object-cover" />}
              <Button className="w-full" onClick={addProgress}><Plus className="w-4 h-4" /> Добавить запись</Button>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{([['done','Выполнено'],['fail','Провал'],['skip','Пропуск'],['rest','Выходной']] as Array<[HabitStatus,string]>).map(([key,label]) => <Button key={key} type="button" size="sm" variant="outline" onClick={() => setStatus(key)}>{key === 'done' && <Check className="w-4 h-4" />}{label}</Button>)}</div>
              <p className="text-[11px] text-muted-foreground">Пропуск и выходной не увеличивают серию, но защищают её от обрыва.</p>
            </div>

            {habit.timer?.enabled && <div className="rounded-xl border border-border p-4 text-center">
              <div className="text-xs text-muted-foreground uppercase tracking-wider">{habit.timer.mode === 'pomodoro' ? (phase === 'focus' ? 'Фокус' : 'Перерыв') : 'Секундомер'}</div>
              <div className="font-display text-4xl font-bold tabular-nums my-3">{toTime(Math.floor(seconds / 60))}:{String(seconds % 60).padStart(2, '0')}</div>
              <div className="flex justify-center gap-2 flex-wrap"><Button variant="outline" onClick={() => setRunning(!running)}>{running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{running ? 'Пауза' : 'Старт'}</Button>{habit.timer.mode === 'pomodoro' && <Button variant="outline" onClick={() => { const next = phase === 'focus' ? 'break' : 'focus'; setPhase(next); setSeconds((next === 'focus' ? habit.timer!.focusMinutes : habit.timer!.breakMinutes) * 60); setRunning(false) }}><Clock3 className="w-4 h-4" />Сменить фазу</Button>}<Button onClick={finishTimer}><Square className="w-4 h-4" />Завершить и сохранить</Button></div>
            </div>}
          </div>

          <div className="space-y-5">
            <section><h3 className="font-semibold text-sm mb-2">Год в дневнике</h3><div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-2">{yearDays.map((day) => { const dayStatus = habitStatus(habit, entries, habitLog, day); const opacity = dayStatus === 'done' ? 1 : dayStatus === 'partial' ? .45 : dayStatus === 'skip' || dayStatus === 'rest' ? .2 : .08; return <button key={day} type="button" title={`${day}: ${dayStatus ?? 'нет отметки'}`} aria-label={`${day}: ${dayStatus ?? 'нет отметки'}`} onClick={() => setDate(day)} className="w-4 h-4 rounded-sm focus-visible:ring-2 focus-visible:ring-ring" style={{ background: habit.color, opacity }} /> })}</div></section>
            <section className="rounded-xl border border-border p-4"><h3 className="font-semibold text-sm mb-3">Настроение и выполнение</h3>{correlations.length ? <div className="space-y-2">{correlations.map((row) => <div key={row.mood} className="flex items-center gap-3 text-xs"><span className="w-16">Оценка {row.mood}</span><div className="flex-1 h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-emerald-400" style={{ width: `${row.rate}%` }} /></div><span className="w-20 text-right">{row.rate}% · {row.total} дн.</span></div>)}</div> : <p className="text-xs text-muted-foreground">Добавляйте настроение к записям — здесь появится корреляция с выполнением.</p>}</section>
            <section><h3 className="font-semibold text-sm mb-2">История · {ownEntries.length}</h3><div className="space-y-2 max-h-96 overflow-y-auto pr-1">{ownEntries.map((entry) => <article key={entry.id} className="rounded-lg border border-border bg-background/40 p-3"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="text-sm font-medium">{entry.date} · {entry.value} {habit.unit ?? 'раз'}</div><div className="text-[11px] text-muted-foreground">{entry.status ?? 'прогресс'} · {entry.source === 'health' ? 'Health' : entry.source === 'timer' ? 'таймер' : entry.source === 'voice' ? 'голос' : 'вручную'}{entry.mood ? ` · настроение ${entry.mood}/5` : ''}</div>{entry.note && <p className="text-sm mt-2 whitespace-pre-wrap">{entry.note}</p>}{entry.photo && <img src={entry.photo} alt="Фото к записи" className="mt-2 max-h-32 rounded-lg object-cover" />}</div><button type="button" aria-label="Удалить запись" onClick={() => removeHabitEntry(entry.id)} className="w-11 h-11 inline-flex items-center justify-center text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button></div></article>)}{!ownEntries.length && <p className="text-sm text-muted-foreground">Записей пока нет.</p>}</div></section>
          </div>
        </div>
        {dayList.length > 0 && <p className="text-xs text-muted-foreground">На выбранную дату: {dayList.length} записей. Значения суммируются — можно пополнять несколько раз в день.</p>}
      </DialogContent>
    </Dialog>
  )
}
