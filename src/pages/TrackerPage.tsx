import { useRef, useState } from 'react'
import { Activity, Award, BarChart3, Check, ChevronRight, Download, Flame, Heart, Import, Pause, Pencil, Play, Plus, Share2, Sparkles, Target, Trash2, Trophy, Users } from 'lucide-react'
import Papa from 'papaparse'
import { toast } from 'sonner'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { dayISO } from '@/lib/dates'
import { bestHabitStreak, dailyValue, downloadFile, habitDone, habitProgress, habitStreak } from '@/lib/personal'
import { AREA_LABELS, DAY_PART_LABELS, type Challenge, type Habit, type LifeArea } from '@/types/personal'
import { EmptyState, PanelTitle, ProgressRing, SectionTabs, StatCard } from '@/components/personal/PersonalUI'
import { HabitDialog, controlClass } from '@/components/personal/HabitDialog'
import { HabitDetailsDialog } from '@/components/personal/HabitDetailsDialog'
import { cn } from '@/lib/utils'

const TEMPLATES: Array<Partial<Habit> & { name: string }> = [
  { name: '10 000 шагов', color: '#22d3ee', target: 10000, unit: 'шагов', area: 'health', health: { metric: 'steps', threshold: 10000 } },
  { name: 'Чтение', color: '#a78bfa', target: 20, unit: 'минут', area: 'learning', timer: { enabled: true, mode: 'pomodoro', focusMinutes: 20, breakMinutes: 5 } },
  { name: 'Вода', color: '#60a5fa', target: 2, unit: 'литра', area: 'health', health: { metric: 'water', threshold: 2 } },
  { name: 'Без никотина', color: '#f87171', target: 0, unit: 'сигарет', kind: 'quit', area: 'health' },
]

type Tab = 'today' | 'all' | 'analytics' | 'challenges' | 'rewards' | 'health'

export default function TrackerPage() {
  const { habits, setHabits, entries, habitLog, addHabitEntry, challenges, setChallenges, rewards, setRewards, settings, setSettings } = usePersonal()
  const [tab, setTab] = useState<Tab>('today')
  const [dialog, setDialog] = useState<Habit | null | 'new'>(null)
  const [details, setDetails] = useState<Habit | null>(null)
  const [area, setArea] = useState<'all' | LifeArea>('all')
  const [challengeTitle, setChallengeTitle] = useState('')
  const [challengeHabit, setChallengeHabit] = useState('')
  const [challengeDays, setChallengeDays] = useState('30')
  const [participantName, setParticipantName] = useState('')
  const [shareCode, setShareCode] = useState('')
  const [rewardTitle, setRewardTitle] = useState('')
  const [rewardDays, setRewardDays] = useState('7')
  const [rewardHabit, setRewardHabit] = useState('')
  const healthInput = useRef<HTMLInputElement>(null)
  const today = dayISO(new Date())

  const activeHabits = habits.filter((habit) => !habit.paused && (!habit.pauseUntil || habit.pauseUntil <= today))
  const visibleHabits = (tab === 'all' ? habits : activeHabits).filter((habit) => area === 'all' || (habit.area ?? 'personal') === area)
  const doneToday = activeHabits.filter((habit) => habitDone(habit, entries, habitLog, today)).length
  const overall = activeHabits.length ? Math.round(activeHabits.reduce((sum, habit) => sum + habitProgress(habit, entries, habitLog, today), 0) / activeHabits.length) : 0
  const bestStreak = habits.reduce((best, habit) => Math.max(best, habitStreak(habit, entries, habitLog)), 0)
  const entriesThisMonth = entries.filter((entry) => entry.date.startsWith(today.slice(0, 7))).length

  const saveHabit = (habit: Habit | null) => {
    if (habit) setHabits((items) => items.some((item) => item.id === habit.id) ? items.map((item) => item.id === habit.id ? habit : item) : [...items, habit])
    setDialog(null)
  }

  const removeHabit = (habit: Habit) => {
    if (!window.confirm(`Удалить привычку «${habit.name}»? Записи дневника останутся в резервных копиях.`)) return
    setHabits((items) => items.filter((item) => item.id !== habit.id))
  }

  const quickAdd = (habit: Habit) => {
    addHabitEntry({ habitId: habit.id, date: today, value: habit.target ?? 1, source: 'manual' })
    toast.success(habit.kind === 'quit' ? 'Дневной лимит записан' : `Добавлено: ${habit.target ?? 1} ${habit.unit ?? 'раз'}`)
  }

  const addTemplate = (template: Partial<Habit> & { name: string }) => {
    if (habits.some((habit) => habit.name === template.name)) return toast.info('Такая привычка уже есть')
    setHabits((items) => [...items, { ...template, id: genId('habit'), name: template.name, color: template.color ?? '#a78bfa', goalDays: template.goalDays ?? 7, durationDays: template.durationDays ?? 7, createdAt: template.createdAt ?? new Date().toISOString(), dayPart: template.dayPart ?? 'morning' }])
  }

  const importHealth = async (file: File) => {
    try {
      let rows: Array<Record<string, unknown>> = []
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(await file.text())
        rows = Array.isArray(parsed) ? parsed : parsed.data || parsed.records || []
      } else {
        rows = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, skipEmptyLines: true, dynamicTyping: true }).data
      }
      if (!Array.isArray(rows) || !rows.length) throw new Error('В файле нет записей')
      let imported = 0
      rows.forEach((row) => {
        const normalized = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]))
        const date = String(normalized.date || normalized.дата || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return
        habits.filter((habit) => habit.health).forEach((habit) => {
          const metric = habit.health!.metric
          const value = Number(normalized[metric])
          if (!Number.isFinite(value)) return
          const already = entries.some((entry) => entry.habitId === habit.id && entry.date === date && entry.source === 'health')
          if (!already) {
            addHabitEntry({ habitId: habit.id, date, value, source: 'health', note: `Импорт ${metric}` })
            imported++
          }
        })
      })
      toast.success(`Импорт завершён: ${imported} новых отметок`, { description: 'Пороги настраиваются в каждой привычке. Дубликаты пропущены.' })
      setTab('today')
    } catch (error) {
      toast.error(`Не удалось импортировать: ${(error as Error).message}`)
    } finally {
      if (healthInput.current) healthInput.current.value = ''
    }
  }

  const createChallenge = () => {
    if (!challengeTitle.trim() || !challengeHabit) return toast.error('Введите название и выберите привычку')
    setChallenges((items) => [...items, { id: genId('challenge'), title: challengeTitle.trim(), habitId: challengeHabit, startDate: today, days: Math.max(1, Number(challengeDays) || 30), participants: [{ id: 'me', name: 'Вы', progress: 0 }], cheers: [] }])
    setChallengeTitle('')
    toast.success('Челлендж создан')
  }

  const challengeCode = (challenge: Challenge) => {
    const bytes = new TextEncoder().encode(JSON.stringify(challenge))
    let binary = ''; bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
    return btoa(binary)
  }
  const shareChallenge = async (challenge: Challenge) => {
    const code = challengeCode(challenge)
    await navigator.clipboard.writeText(code).catch(() => undefined)
    setShareCode(code)
    toast.success('Код челленджа подготовлен и скопирован')
  }
  const importChallenge = () => {
    try {
      const binary = atob(shareCode.trim())
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
      const challenge = JSON.parse(new TextDecoder().decode(bytes)) as Challenge
      if (!challenge.title || !challenge.habitId) throw new Error('bad format')
      setChallenges((items) => [...items.filter((item) => item.id !== challenge.id), challenge])
      toast.success('Челлендж и поддержка импортированы')
    } catch { toast.error('Код не распознан') }
  }

  return (
    <CabinetLayout>
      <PageHeader title="Трекер привычек" description="Количественный прогресс, дневник, таймер, серии и поддержка — в одном месте" action={<Button onClick={() => setDialog('new')}><Plus className="w-4 h-4" /> Новая привычка</Button>} />
      <SectionTabs value={tab} onChange={setTab} items={[{ id: 'today', label: 'Сегодня', icon: <Target className="w-4 h-4" /> },{ id: 'all', label: 'Все привычки' },{ id: 'analytics', label: 'Аналитика', icon: <BarChart3 className="w-4 h-4" /> },{ id: 'challenges', label: 'Челленджи', icon: <Users className="w-4 h-4" /> },{ id: 'rewards', label: 'Награды', icon: <Award className="w-4 h-4" /> },{ id: 'health', label: 'Health-импорт', icon: <Heart className="w-4 h-4" /> }]} />

      {(tab === 'today' || tab === 'all') && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"><StatCard label="Выполнено" value={`${doneToday}/${activeHabits.length}`} hint="привычек сегодня" icon={<Check className="w-4 h-4 text-emerald-300" />} /><StatCard label="Общий прогресс" value={`${overall}%`} hint="с учётом частичных отметок" icon={<Activity className="w-4 h-4 text-primary" />} /><StatCard label="Лучшая серия" value={`${bestStreak} дн.`} hint="пропуски защищены" icon={<Flame className="w-4 h-4 text-amber-300" />} /><StatCard label="Дневник" value={String(entriesThisMonth)} hint="записей в этом месяце" icon={<Sparkles className="w-4 h-4 text-pink-300" />} /></div>
        <div className="flex gap-3 mb-5 flex-wrap"><select aria-label="Фильтр по сфере" className={cn(controlClass, 'max-w-xs')} value={area} onChange={(e) => setArea(e.target.value as 'all' | LifeArea)}><option value="all">Все сферы жизни</option>{Object.entries(AREA_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select>{TEMPLATES.map((template) => <Button key={template.name} variant="outline" size="sm" onClick={() => addTemplate(template)}><Plus className="w-4 h-4" />{template.name}</Button>)}</div>
        {!visibleHabits.length ? <EmptyState title="Здесь пока пусто" description="Создайте привычку или добавьте готовый шаблон. Цель, единицы, напоминания и таймер можно изменить позже." action={<Button onClick={() => setDialog('new')}><Plus className="w-4 h-4" />Создать привычку</Button>} icon={<Target className="w-6 h-6" />} /> : <div className="grid md:grid-cols-2 gap-4">{visibleHabits.map((habit) => {
          const statusDone = habitDone(habit, entries, habitLog, today)
          const progress = habitProgress(habit, entries, habitLog, today)
          const streak = habitStreak(habit, entries, habitLog)
          const value = dailyValue(entries, habit.id, today)
          const durationDays = habit.durationDays ?? 7
          const createdAt = new Date(`${habit.createdAt.slice(0, 10)}T00:00:00`).getTime()
          const todayAt = new Date(`${today}T00:00:00`).getTime()
          const elapsedDays = Number.isFinite(createdAt) ? Math.min(durationDays, Math.max(0, Math.floor((todayAt - createdAt) / 86400000))) : 0
          const durationPercent = Math.round(elapsedDays / durationDays * 100)
          return <article key={habit.id} className="bf-card p-5">
            <div className="flex items-start gap-4"><button type="button" aria-label={`Быстро отметить ${habit.name}`} onClick={() => quickAdd(habit)} className="rounded-full transition-transform hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"><ProgressRing value={progress} color={habit.color} label={statusDone ? '✓' : `${Math.round(value * 10) / 10}`} sublabel={`из ${habit.target ?? 1} ${habit.unit ?? 'раз'}`} /></button><div className="min-w-0 flex-1"><div className="flex items-center gap-2 flex-wrap"><h2 className="font-semibold truncate">{habit.name}</h2>{habit.paused && <span className="text-[10px] rounded-full border border-border px-2 py-0.5">На паузе</span>}</div><div className="text-xs text-muted-foreground mt-1">{AREA_LABELS[habit.area ?? 'personal']} · {DAY_PART_LABELS[habit.dayPart ?? 'morning']} · {habit.goalDays} дн./нед.</div><div className="flex items-center gap-3 mt-2 text-xs"><span className="inline-flex items-center gap-1 text-amber-300"><Flame className="w-3.5 h-3.5" />{streak} дн.</span><span className="inline-flex items-center gap-1 text-muted-foreground"><Trophy className="w-3.5 h-3.5" />рекорд {bestHabitStreak(habit, entries, habitLog)}</span></div></div></div>
            <div className="mt-4"><div className="flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>Срок: {elapsedDays}/{durationDays} дн.</span><span>{durationPercent}%</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${durationPercent}%` }} /></div></div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4"><Button variant="outline" size="sm" onClick={() => setDetails(habit)}>Дневник<ChevronRight className="w-4 h-4" /></Button><Button variant="outline" size="sm" aria-label={`Редактировать ${habit.name}`} onClick={() => setDialog(habit)}><Pencil className="w-4 h-4" />Настройки</Button><Button variant="outline" size="sm" onClick={() => setHabits((items) => items.map((item) => item.id === habit.id ? { ...item, paused: !item.paused } : item))}>{habit.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}{habit.paused ? 'Возобновить' : 'Пауза'}</Button><Button variant="ghost" size="sm" aria-label={`Удалить ${habit.name}`} onClick={() => removeHabit(habit)}><Trash2 className="w-4 h-4" /></Button></div>
          </article>
        })}</div>}
      </>}

      {tab === 'analytics' && <div className="grid md:grid-cols-2 gap-4"><div className="bf-card p-5"><PanelTitle title="Модульная аналитика" description="Серии, рекорды и объём за 30 дней" />{habits.map((habit) => { const last30 = entries.filter((entry) => entry.habitId === habit.id && entry.date >= dayISO(new Date(Date.now() - 29 * 86400000))).reduce((sum, entry) => sum + entry.value, 0); return <div key={habit.id} className="flex items-center gap-4 py-3 border-b border-border last:border-0"><ProgressRing value={habitProgress(habit, entries, habitLog, today)} color={habit.color} size={64} /><div className="flex-1"><div className="font-medium text-sm">{habit.name}</div><div className="text-xs text-muted-foreground">{last30.toLocaleString('ru-RU')} {habit.unit ?? 'раз'} за 30 дней</div></div><div className="text-right text-xs"><b className="text-amber-300">{habitStreak(habit, entries, habitLog)} дн.</b><div className="text-muted-foreground">текущая серия</div></div></div>})}{!habits.length && <p className="text-sm text-muted-foreground">Создайте привычку, чтобы увидеть аналитику.</p>}</div><div className="bf-card p-5"><PanelTitle title="Как читать данные" description="Никаких оценок «хороший/плохой» — только наблюдения" /><ul className="space-y-3 text-sm text-muted-foreground leading-relaxed"><li>Частичный прогресс суммируется за день и не приравнивается к провалу.</li><li>Корреляция настроения доступна в дневнике каждой привычки после добавления оценок.</li><li>Пауза скрывает привычку из активного дня, а пропуск и выходной защищают серию.</li></ul></div></div>}

      {tab === 'challenges' && <div className="space-y-5"><div className="bf-card p-5"><PanelTitle title="Новый челлендж" description="Совместный прогресс передаётся кодом — без выдуманной онлайн-синхронизации" /><div className="grid sm:grid-cols-4 gap-3"><Input aria-label="Название челленджа" value={challengeTitle} onChange={(e) => setChallengeTitle(e.target.value)} placeholder="30 дней движения" /><select aria-label="Привычка челленджа" className={controlClass} value={challengeHabit} onChange={(e) => setChallengeHabit(e.target.value)}><option value="">Привычка</option>{habits.map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select><Input aria-label="Дней в челлендже" type="number" min="1" value={challengeDays} onChange={(e) => setChallengeDays(e.target.value)} /><Button onClick={createChallenge}><Plus className="w-4 h-4" />Создать</Button></div></div>{challenges.map((challenge) => { const habit = habits.find((item) => item.id === challenge.habitId); const progress = habit ? Array.from({ length: challenge.days }, (_, index) => dayISO(new Date(new Date(challenge.startDate + 'T00:00:00').getTime() + index * 86400000))).filter((date) => date <= today && habitDone(habit, entries, habitLog, date)).length : 0; return <div key={challenge.id} className="bf-card p-5"><div className="flex items-start justify-between gap-3 flex-wrap"><div><h2 className="font-semibold">{challenge.title}</h2><p className="text-xs text-muted-foreground mt-1">{habit?.name ?? 'Привычка удалена'} · {progress}/{challenge.days} дней</p></div><Button variant="outline" onClick={() => void shareChallenge(challenge)}><Share2 className="w-4 h-4" />Поделиться кодом</Button></div><div className="h-2 rounded-full bg-muted my-4 overflow-hidden"><div className="h-full bg-primary" style={{ width: `${Math.min(100, progress / challenge.days * 100)}%` }} /></div><div className="flex gap-2 flex-wrap">{challenge.participants.map((person) => <span key={person.id} className="rounded-full bg-muted px-3 py-1 text-xs">{person.name}</span>)}</div><div className="flex gap-2 mt-3"><Input aria-label="Имя участника" value={participantName} onChange={(e) => setParticipantName(e.target.value)} placeholder="Имя друга" /><Button variant="outline" onClick={() => { if (!participantName.trim()) return; setChallenges((items) => items.map((item) => item.id === challenge.id ? { ...item, participants: [...item.participants, { id: genId('person'), name: participantName.trim(), progress: 0 }] } : item)); setParticipantName('') }}><Plus className="w-4 h-4" />Добавить</Button><Button variant="outline" onClick={() => { const message = window.prompt('Слово поддержки:'); if (message?.trim()) setChallenges((items) => items.map((item) => item.id === challenge.id ? { ...item, cheers: [...item.cheers, message.trim()] } : item)) }}>Поддержать</Button></div>{challenge.cheers.length > 0 && <p className="text-sm text-cyan-200 mt-3">{challenge.cheers[challenge.cheers.length - 1]}</p>}</div>})}<div className="bf-card p-5"><PanelTitle title="Получить челлендж" description="Вставьте код друга: состав и сообщения поддержки добавятся локально" /><textarea aria-label="Код челленджа" className={controlClass} rows={3} value={shareCode} onChange={(e) => setShareCode(e.target.value)} placeholder="Код челленджа" /><Button className="mt-3" variant="outline" onClick={importChallenge}><Import className="w-4 h-4" />Импортировать</Button></div></div>}

      {tab === 'rewards' && <div className="space-y-5"><div className="bf-card p-5"><PanelTitle title="Личная награда за серию" description="Эмоциональное подкрепление без лишней RPG-механики" /><div className="grid sm:grid-cols-4 gap-3"><Input aria-label="Название награды" value={rewardTitle} onChange={(e) => setRewardTitle(e.target.value)} placeholder="Новая книга" /><Input aria-label="Серия для награды" type="number" min="1" value={rewardDays} onChange={(e) => setRewardDays(e.target.value)} /><select aria-label="Привычка для награды" className={controlClass} value={rewardHabit} onChange={(e) => setRewardHabit(e.target.value)}><option value="">Любая привычка</option>{habits.map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select><Button onClick={() => { if (!rewardTitle.trim()) return toast.error('Введите название награды'); setRewards((items) => [...items, { id: genId('reward'), title: rewardTitle.trim(), targetStreak: Math.max(1, Number(rewardDays) || 7), habitId: rewardHabit || undefined }]); setRewardTitle('') }}><Plus className="w-4 h-4" />Добавить</Button></div></div><div className="grid sm:grid-cols-2 gap-4">{rewards.map((reward) => { const relevant = habits.filter((habit) => !reward.habitId || habit.id === reward.habitId); const streak = relevant.reduce((best, habit) => Math.max(best, habitStreak(habit, entries, habitLog)), 0); const unlocked = streak >= reward.targetStreak; return <div key={reward.id} className={cn('bf-card p-5', unlocked && 'border-amber-400/40')}><Award className={cn('w-8 h-8 mb-3', unlocked ? 'text-amber-300' : 'text-muted-foreground')} /><h2 className="font-semibold">{reward.title}</h2><p className="text-sm text-muted-foreground mt-1">Серия {streak}/{reward.targetStreak} дней</p><div className="h-2 bg-muted rounded-full my-4 overflow-hidden"><div className="h-full bg-amber-300" style={{ width: `${Math.min(100, streak / reward.targetStreak * 100)}%` }} /></div><Button disabled={!unlocked || Boolean(reward.claimedAt)} onClick={() => setRewards((items) => items.map((item) => item.id === reward.id ? { ...item, claimedAt: new Date().toISOString() } : item))}>{reward.claimedAt ? 'Награда получена' : unlocked ? 'Получить награду' : 'Пока закрыто'}</Button></div>})}{!rewards.length && <EmptyState title="Наград пока нет" description="Добавьте небольшую личную награду за достижимую серию." icon={<Award className="w-6 h-6" />} />}</div></div>}

      {tab === 'health' && <div className="grid md:grid-cols-2 gap-4"><div className="bf-card p-5"><PanelTitle title="Импорт данных здоровья" description="CSV или JSON: date, steps, sleep, water, workout. Прямое подключение Apple Health / Google Fit не имитируется." /><input ref={healthInput} className="sr-only" type="file" accept=".csv,.json" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importHealth(file) }} /><Button onClick={() => healthInput.current?.click()}><Import className="w-4 h-4" />Выбрать CSV или JSON</Button><Button className="ml-2" variant="outline" onClick={() => downloadFile('health-example.csv', 'date,steps,sleep,water,workout\n2026-12-21,10500,7.5,2,30\n')}><Download className="w-4 h-4" />Пример CSV</Button><p className="text-xs text-muted-foreground mt-4 leading-relaxed">Настройте показатель и порог в привычке. При импорте создаются только новые записи; повторный файл не дублирует данные.</p></div><div className="bf-card p-5"><PanelTitle title="Напоминания и геолокация" description="Системные уведомления работают при открытом сайте" /><p className="text-sm text-muted-foreground mb-4">Время, цепочки и место настраиваются в карточке привычки. Геолокация используется только для локального сравнения координат.</p><label className="flex min-h-11 items-center gap-3 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={settings.locationEnabled} onChange={(e) => setSettings((current) => ({ ...current, locationEnabled: e.target.checked }))} /><span className="text-sm">Разрешить проверку мест для напоминаний</span></label></div></div>}

      {dialog !== null && <HabitDialog initial={dialog === 'new' ? null : dialog} onClose={saveHabit} />}
      {details && <HabitDetailsDialog habit={habits.find((habit) => habit.id === details.id) ?? details} onClose={() => setDetails(null)} />}
    </CabinetLayout>
  )
}
