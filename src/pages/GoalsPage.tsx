import { useState } from 'react'
import { CheckCircle2, Flag, Pencil, Plus, Trash2, Trophy } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocalState } from '@/hooks/use-local-state'
import { formatDayLong } from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const GOAL_COLORS = [
  { name: 'Фиолетовый', value: '#a78bfa' },
  { name: 'Бирюзовый', value: '#22d3ee' },
  { name: 'Розовый', value: '#f472b6' },
  { name: 'Зелёный', value: '#34d399' },
  { name: 'Янтарный', value: '#fbbf24' },
]

const UNITS = ['₽', '%', 'кг', 'км', 'часов', 'раз', 'шт', '']

interface Goal {
  id: string
  title: string
  color: string
  deadline: string | null
  target: number | null
  unit: string
  current: number
}

function percent(g: Goal) {
  if (!g.target || g.target <= 0) return g.current > 0 ? 100 : 0
  return Math.min(100, Math.round((g.current / g.target) * 100))
}

function GoalDialog({ initial, onClose }: { initial: Goal | null; onClose: (g: Goal | null) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [color, setColor] = useState(initial?.color ?? GOAL_COLORS[0].value)
  const [deadline, setDeadline] = useState(initial?.deadline ?? '')
  const [target, setTarget] = useState(initial?.target != null ? String(initial.target) : '')
  const [unit, setUnit] = useState(initial?.unit ? initial.unit : 'none')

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
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)}>
      <DialogContent className="sm:max-w-md">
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
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Без числовой цели цель станет галочкой «выполнено / не выполнено».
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

export default function GoalsPage() {
  const [goals, setGoals] = useLocalState<Goal[]>('bfa-goals-v1', [])
  const [dialog, setDialog] = useState<Goal | null | 'new'>(null)

  const saveGoal = (g: Goal | null) => {
    if (g) setGoals((prev) => (prev.some((x) => x.id === g.id) ? prev.map((x) => (x.id === g.id ? g : x)) : [...prev, g]))
    setDialog(null)
  }

  const patch = (id: string, part: Partial<Goal>) =>
    setGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...part } : g)))

  const remove = (id: string) => setGoals((prev) => prev.filter((g) => g.id !== id))

  const done = goals.filter((g) => percent(g) >= 100).length

  return (
    <CabinetLayout>
      <PageHeader
        title="Цели на год"
        description="Ставьте крупные цели на год и отмечайте прогресс — проценты считаются сами"
        action={
          <Button onClick={() => setDialog('new')}>
            <Plus className="w-4 h-4" /> Новая цель
          </Button>
        }
      />

      {goals.length > 0 && (
        <div className="flex items-center gap-2 mb-5 text-sm text-muted-foreground">
          <Trophy className="w-4 h-4 text-amber-400" />
          Выполнено <span className="text-foreground font-semibold">{done}</span> из <span className="text-foreground font-semibold">{goals.length}</span>
        </div>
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
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {goals.map((g) => {
            const p = percent(g)
            const finished = p >= 100
            return (
              <div key={g.id} className="bf-card bf-card-hover p-5">
                <div className="flex items-start gap-3">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
                    style={{
                      color: g.color,
                      borderColor: `${g.color}33`,
                      background: `linear-gradient(160deg, ${g.color}2e, ${g.color}0a)`,
                      boxShadow: `0 4px 16px -6px ${g.color}66`,
                    }}
                  >
                    {finished ? <CheckCircle2 className="w-5 h-5" /> : <Flag className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={cn('font-semibold truncate', finished && 'line-through opacity-70')}>{g.title}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {g.deadline ? `до ${formatDayLong(new Date(g.deadline + 'T00:00:00'))}` : 'без дедлайна'}
                      {g.target ? ` · цель ${g.target.toLocaleString('ru-RU')} ${g.unit}` : ''}
                    </div>
                  </div>
                  <button type="button" aria-label="Редактировать цель" onClick={() => setDialog(g)} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label="Удалить цель" onClick={() => remove(g.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1">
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

                {/* Управление прогрессом */}
                {g.target ? (
                  <div className="mt-4 flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={g.target}
                      value={Math.min(g.current, g.target)}
                      onChange={(e) => patch(g.id, { current: Number(e.target.value) })}
                      aria-label={`Прогресс: ${g.title}`}
                      className="flex-1 accent-[hsl(272,90%,66%)] cursor-pointer"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={g.current}
                      onChange={(e) => patch(g.id, { current: Math.max(0, Number(e.target.value) || 0) })}
                      aria-label={`Текущее значение: ${g.title}`}
                      className="w-24 h-8 text-sm tabular-nums"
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
