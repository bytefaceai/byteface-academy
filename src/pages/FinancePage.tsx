import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, PiggyBank, Plus, Trash2 } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocalState } from '@/hooks/use-local-state'
import { addMonths, dayISO, MONTHS_NOM, MONTHS_GEN } from '@/lib/dates'
import { genId } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const CYAN = '#22d3ee'
const PINK = '#f472b6'

const CATEGORIES = {
  income: ['Зарплата', 'Подработка', 'Инвестиции', 'Кэшбэк', 'Прочее'],
  expense: ['Еда', 'Транспорт', 'Жильё', 'Развлечения', 'Одежда', 'Здоровье', 'Обучение', 'Прочее'],
}

interface Tx {
  id: string
  type: 'income' | 'expense'
  amount: number
  category: string
  date: string // yyyy-mm-dd
  note: string
}

const fmt = (n: number) => `${n.toLocaleString('ru-RU')} ₽`

export default function FinancePage() {
  const [txs, setTxs] = useLocalState<Tx[]>('bfa-finance-v1', [])
  const [anchor, setAnchor] = useState(() => new Date())

  const [type, setType] = useState<'income' | 'expense'>('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(CATEGORIES.expense[0])
  const [date, setDate] = useState(() => dayISO(new Date()))
  const [note, setNote] = useState('')

  const today = new Date()
  const monthKey = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}`
  const monthTx = useMemo(
    () => txs.filter((t) => t.date.startsWith(monthKey)).sort((a, b) => b.date.localeCompare(a.date)),
    [txs, monthKey],
  )

  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const balance = income - expense

  // график за 6 месяцев: доходы/расходы по месяцам
  const chart = useMemo(() => {
    const out: { label: string; income: number; expense: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = addMonths(anchor, -i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const list = txs.filter((t) => t.date.startsWith(key))
      out.push({
        label: MONTHS_GEN[d.getMonth()],
        income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
        expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      })
    }
    return out
  }, [txs, anchor])

  const switchType = (t: 'income' | 'expense') => {
    setType(t)
    setCategory(CATEGORIES[t][0])
  }

  const add = () => {
    const value = Math.round(Number(amount) * 100) / 100
    if (!value || value <= 0 || !date) return
    setTxs((prev) => [...prev, { id: genId('tx'), type, amount: value, category, date, note: note.trim() }])
    setAmount('')
    setNote('')
  }

  const remove = (id: string) => setTxs((prev) => prev.filter((t) => t.id !== id))

  return (
    <CabinetLayout>
      <PageHeader
        title="Финансы"
        description="Учёт доходов и расходов по месяцам: суммы, категории и баланс"
      />

      {/* Переключение месяца */}
      <div className="flex items-center gap-2 mb-5">
        <Button variant="outline" size="icon" aria-label="Предыдущий месяц" onClick={() => setAnchor((a) => addMonths(a, -1))}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Следующий месяц" onClick={() => setAnchor((a) => addMonths(a, 1))}>
          <ChevronRight className="w-4 h-4" />
        </Button>
        <div className="font-display font-bold text-lg ml-1 capitalize">{MONTHS_NOM[anchor.getMonth()]} {anchor.getFullYear()}</div>
        {monthKey !== `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}` && (
          <Button variant="outline" size="sm" className="ml-2" onClick={() => setAnchor(new Date())}>К текущему месяцу</Button>
        )}
      </div>

      {/* Итоги месяца */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <div className="bf-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center border text-cyan-300 border-cyan-400/30 bg-cyan-400/10">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
            Доходы
          </div>
          <div className="font-display font-bold text-2xl tabular-nums text-cyan-300">{fmt(income)}</div>
        </div>
        <div className="bf-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center border text-pink-400 border-pink-400/30 bg-pink-400/10">
              <ArrowUpRight className="w-4 h-4" />
            </span>
            Расходы
          </div>
          <div className="font-display font-bold text-2xl tabular-nums text-pink-400">{fmt(expense)}</div>
        </div>
        <div className="bf-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center border text-primary border-primary/30 bg-primary/10">
              <PiggyBank className="w-4 h-4" />
            </span>
            Баланс месяца
          </div>
          <div className={cn('font-display font-bold text-2xl tabular-nums', balance >= 0 ? 'text-primary' : 'text-pink-400')}>
            {balance >= 0 ? '+' : '−'}{fmt(Math.abs(balance))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
        {/* Список операций */}
        <div className="bf-card p-5">
          <h2 className="font-bold tracking-tight mb-3">Операции за месяц</h2>
          {monthTx.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">
              Операций нет — добавьте первую доход или расход справа.
            </div>
          ) : (
            <div className="space-y-2">
              {monthTx.map((t) => (
                <div key={t.id} className="flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5">
                  <span
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center shrink-0 border',
                      t.type === 'income' ? 'text-cyan-300 border-cyan-400/30 bg-cyan-400/10' : 'text-pink-400 border-pink-400/30 bg-pink-400/10',
                    )}
                  >
                    {t.type === 'income' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.category}{t.note ? ` · ${t.note}` : ''}</div>
                    <div className="text-[11px] text-muted-foreground">{t.date.split('-').reverse().join('.')}</div>
                  </div>
                  <span className={cn('text-sm font-semibold tabular-nums shrink-0', t.type === 'income' ? 'text-cyan-300' : 'text-pink-400')}>
                    {t.type === 'income' ? '+' : '−'}{fmt(t.amount)}
                  </span>
                  <button type="button" aria-label="Удалить операцию" onClick={() => remove(t.id)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* График */}
          <h2 className="font-bold tracking-tight mt-6 mb-3">Динамика 6 месяцев</h2>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barGap={3}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 13 }}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                  formatter={(value: number, name: string) => [fmt(value), name === 'income' ? 'Доходы' : 'Расходы']}
                />
                <Bar dataKey="income" name="income" fill={CYAN} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="expense" name="expense" fill={PINK} radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Форма добавления */}
        <div className="bf-card p-5 space-y-3.5">
          <div className="font-bold text-sm">Новая операция</div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => switchType('income')}
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-medium transition-all cursor-pointer',
                type === 'income' ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-300 shadow-[0_0_16px_-4px_hsl(190,90%,55%/0.5)]' : 'border-border text-muted-foreground hover:bg-accent/40',
              )}
            >
              Доход
            </button>
            <button
              type="button"
              onClick={() => switchType('expense')}
              className={cn(
                'rounded-lg border px-3 py-2 text-sm font-medium transition-all cursor-pointer',
                type === 'expense' ? 'border-pink-400/50 bg-pink-400/10 text-pink-400 shadow-[0_0_16px_-4px_hsl(330,80%,60%/0.5)]' : 'border-border text-muted-foreground hover:bg-accent/40',
              )}
            >
              Расход
            </button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="f-amount">Сумма, ₽</Label>
            <Input id="f-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>

          <div className="space-y-1.5">
            <Label>Категория</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES[type].map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="f-date">Дата</Label>
              <Input id="f-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-note">Заметка</Label>
              <Input id="f-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="необязательно" />
            </div>
          </div>

          <Button className="w-full" onClick={add} disabled={!Number(amount) || Number(amount) <= 0 || !date}>
            <Plus className="w-4 h-4" /> Добавить {type === 'income' ? 'доход' : 'расход'}
          </Button>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Данные хранятся локально в этом браузере и не покидают устройство.
          </p>
        </div>
      </div>
    </CabinetLayout>
  )
}
