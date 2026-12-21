import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CalendarRange, CheckCircle2, Download, Flag, Focus, Lightbulb, Sparkles, Target } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { usePersonal } from '@/store/PersonalStore'
import { addDays, dayISO, startOfWeek } from '@/lib/dates'
import { downloadFile, habitStatus, linkedGoalCurrent, money } from '@/lib/personal'
import { PanelTitle, SectionTabs, StatCard } from '@/components/personal/PersonalUI'

type Period = 'week' | 'month'

export default function ReviewPage() {
  const { habits, entries, habitLog, tasks, events, focusSessions, transactions, goals, financialGoals } = usePersonal()
  const [period, setPeriod] = useState<Period>('week')
  const now = new Date()
  const start = period === 'week' ? startOfWeek(now) : new Date(now.getFullYear(),now.getMonth(),1)
  const days = period === 'week' ? 7 : new Date(now.getFullYear(),now.getMonth()+1,0).getDate()
  const dates = Array.from({length:days},(_,index)=>dayISO(addDays(start,index))).filter((date)=>date<=dayISO(now))
  const dateSet = new Set(dates)

  const metrics = useMemo(() => {
    let possible=0,done=0,protectedDays=0
    dates.forEach((date)=>habits.filter((habit)=>!habit.paused).forEach((habit)=>{const status=habitStatus(habit,entries,habitLog,date);if(status==='skip'||status==='rest'){protectedDays++;return}possible++;if(status==='done')done++}))
    const periodTasks=tasks.filter((task)=>(task.scheduledDate&&dateSet.has(task.scheduledDate))||(task.dueDate&&dateSet.has(task.dueDate))||(task.completedAt&&dateSet.has(task.completedAt.slice(0,10))))
    const completed=periodTasks.filter((task)=>task.status==='done').length
    const planned=periodTasks.reduce((sum,task)=>sum+task.durationMin,0)
    const actual=focusSessions.filter((session)=>dateSet.has(session.startedAt.slice(0,10))).reduce((sum,session)=>sum+session.actualMin,0)
    const periodTx=transactions.filter((tx)=>dateSet.has(tx.date))
    const income=periodTx.filter((tx)=>tx.type==='income').reduce((sum,tx)=>sum+tx.amount,0)
    const expense=periodTx.filter((tx)=>tx.type==='expense').reduce((sum,tx)=>sum+tx.amount,0)
    const goalPercent=goals.length?Math.round(goals.reduce((sum,goal)=>{const current=linkedGoalCurrent(goal,tasks,events,financialGoals,transactions,entries);return sum+(goal.target?Math.min(100,current/goal.target*100):current>0?100:0)},0)/goals.length):0
    const moods=entries.filter((entry)=>dateSet.has(entry.date)&&entry.mood).map((entry)=>entry.mood!)
    const mood=moods.length?Math.round(moods.reduce((sum,value)=>sum+value,0)/moods.length*10)/10:null
    return {possible,done,protectedDays,habitRate:possible?Math.round(done/possible*100):0,periodTasks,completed,planned,actual,income,expense,savings:income-expense,savingsRate:income?Math.round((income-expense)/income*100):0,goalPercent,mood}
  },[dates,habits,entries,habitLog,tasks,events,focusSessions,transactions,goals,financialGoals,dateSet])

  const recommendations = useMemo(() => {
    const result:string[]=[]
    if(metrics.possible&&metrics.habitRate<60)result.push('Снизьте дневную цель одной привычки на 20–30%: устойчивая частичная динамика полезнее частых провалов.')
    if(metrics.periodTasks.length>0&&metrics.completed/metrics.periodTasks.length<.5)result.push('Перенесите не более трёх важных задач в авторасписание, остальное оставьте в списке «Без плана» без чувства долга.')
    if(metrics.planned>0&&metrics.actual/metrics.planned<.4)result.push('План слишком оптимистичен: закладывайте буфер 20% и начинайте с одной 25-минутной фокус-сессии.')
    if(metrics.income>0&&metrics.savingsRate<10)result.push('Savings rate ниже 10%: проверьте самую большую категорию и установите ей месячный лимит.')
    if(metrics.goalPercent<25)result.push('Свяжите годовую цель с конкретной привычкой или финансовой целью — прогресс будет обновляться автоматически.')
    if(!result.length)result.push('Темп устойчивый. Сохраните текущую нагрузку и отметьте, что именно помогло выполнению в дневнике настроения.')
    return result.slice(0,4)
  },[metrics])

  const exportReview=()=>{const text=[`ByteFace — ${period==='week'?'недельный':'месячный'} обзор`,`Период: ${dates[0]} — ${dates[dates.length-1]}`,`Привычки: ${metrics.habitRate}% (${metrics.done}/${metrics.possible})`,`Задачи: ${metrics.completed}/${metrics.periodTasks.length}`,`Фокус: ${Math.round(metrics.actual)} из ${metrics.planned} мин`,`Доходы: ${money(metrics.income)}`,`Расходы: ${money(metrics.expense)}`,`Savings rate: ${metrics.savingsRate}%`,`Средний прогресс целей: ${metrics.goalPercent}%`,'',...recommendations.map((item)=>`— ${item}`)].join('\n');downloadFile(`byteface-review-${dates[0]}.txt`,text)}

  return <CabinetLayout><PageHeader title="Обзор и выводы" description="Не просто цифры: что произошло и какой следующий шаг имеет смысл" action={<Button variant="outline" onClick={exportReview}><Download className="w-4 h-4"/>Скачать обзор</Button>} /><SectionTabs value={period} onChange={setPeriod} items={[{id:'week',label:'Неделя'},{id:'month',label:'Месяц'}]} />
    <div className="bf-card p-5 mb-5 flex items-center gap-4"><CalendarRange className="w-8 h-8 text-primary"/><div><h2 className="font-display font-bold text-xl">{dates[0]} — {dates[dates.length-1]}</h2><p className="text-sm text-muted-foreground mt-1">В расчёт входят только прошедшие дни выбранного периода.</p></div></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"><StatCard label="Привычки" value={`${metrics.habitRate}%`} hint={`${metrics.done}/${metrics.possible} · защищено ${metrics.protectedDays}`} icon={<Target className="w-4 h-4 text-primary"/>}/><StatCard label="Задачи" value={`${metrics.completed}/${metrics.periodTasks.length}`} hint="выполнено в периоде" icon={<CheckCircle2 className="w-4 h-4 text-emerald-300"/>}/><StatCard label="Фокус план/факт" value={`${Math.round(metrics.actual)} / ${metrics.planned}`} hint="минут" icon={<Focus className="w-4 h-4 text-cyan-300"/>}/><StatCard label="Цели" value={`${metrics.goalPercent}%`} hint="средний прогресс" icon={<Flag className="w-4 h-4 text-amber-300"/>}/></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"><StatCard label="Доходы" value={money(metrics.income)} tone="text-cyan-300" icon={<ArrowUpRight className="w-4 h-4"/>}/><StatCard label="Расходы" value={money(metrics.expense)} tone="text-pink-300" icon={<ArrowDownLeft className="w-4 h-4"/>}/><StatCard label="Cash flow" value={money(metrics.savings)} tone={metrics.savings>=0?'text-emerald-300':'text-red-300'}/><StatCard label="Savings rate" value={`${metrics.savingsRate}%`} hint={metrics.mood?`настроение ${metrics.mood}/5`:'настроение не указано'}/></div>
    <div className="grid lg:grid-cols-[1fr_1.3fr] gap-4"><section className="bf-card p-5"><PanelTitle title="Что говорят данные" description="Ключевые наблюдения периода"/><div className="space-y-4 text-sm leading-relaxed"><p>Выполнение привычек — <b>{metrics.habitRate}%</b>. Пропуски и выходные не обрывают серии и не ухудшают знаменатель.</p><p>Завершено задач — <b>{metrics.completed} из {metrics.periodTasks.length}</b>. Факт фокуса — <b>{Math.round(metrics.actual)} мин</b>.</p><p>{metrics.income?<>Сохранено <b>{metrics.savingsRate}% дохода</b>. Переводы между счетами не влияют на этот показатель.</>:'Доходов в периоде не записано, поэтому savings rate не интерпретируется.'}</p></div></section><section className="bf-card p-5 border-primary/30"><PanelTitle title="Рекомендации" description="Конкретные действия на следующий период"/><div className="space-y-3">{recommendations.map((item,index)=><div key={item} className="flex gap-3 rounded-lg border border-border p-3"><span className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">{index===0?<Sparkles className="w-4 h-4"/>:<Lightbulb className="w-4 h-4"/>}</span><p className="text-sm leading-relaxed">{item}</p></div>)}</div></section></div>
  </CabinetLayout>
}
