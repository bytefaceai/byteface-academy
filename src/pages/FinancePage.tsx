import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, Cloud, CloudOff, PiggyBank, Plus, RefreshCw, Send, Smartphone, Sparkles, Trash2, X,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocalState } from '@/hooks/use-local-state'
import { addMonths, MONTHS_GEN, MONTHS_NOM } from '@/lib/dates'
import {
  API_URL, deleteWorkerTransaction, getWorkerSyncKey, listWorkerTransactions,
  pushWorkerTransaction, requestWorkerSyncKey, setWorkerSyncKey,
} from '@/lib/api'
import { genId, useStore } from '@/store/AppStore'
import { cn } from '@/lib/utils'

const CYAN = '#22d3ee'
const PINK = '#f472b6'

const CATEGORIES = {
  income: ['Зарплата', 'Подработка', 'Инвестиции', 'Кэшбэк', 'Прочее'],
  expense: ['Еда', 'Транспорт', 'Жильё', 'Развлечения', 'Одежда', 'Здоровье', 'Обучение', 'Прочее'],
}

/** Стабильные цвета категорий — для пончика и списка. */
const CATEGORY_COLORS: Record<string, string> = {
  'Еда': '#f472b6',
  'Транспорт': '#60a5fa',
  'Жильё': '#a78bfa',
  'Развлечения': '#fbbf24',
  'Одежда': '#f87171',
  'Здоровье': '#34d399',
  'Обучение': '#22d3ee',
  'Прочее': '#94a3b8',
  'Зарплата': '#22d3ee',
  'Подработка': '#34d399',
  'Инвестиции': '#a78bfa',
  'Кэшбэк': '#fbbf24',
}

const QUICK_AMOUNTS = [100, 300, 500, 1000]

const MONTHS_GEN_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

interface Tx {
  id: string
  type: 'income' | 'expense'
  amount: number
  category: string
  date: string
  note?: string
}

const fmt = (n: number) => `${n.toLocaleString('ru-RU')} ₽`

/** Как добавлять операции с телефона: через бота или команду iPhone. */
function SyncGuide({ syncKey, onClose }: { syncKey: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Добавление операций с телефона</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2 text-sm leading-relaxed">
          <p className="text-muted-foreground">
            Проще всего — через бота: операция сама появится в «Финансах» в течение 30 секунд,
            страница подтягивает её автоматически.
          </p>
          <ol className="list-decimal list-inside space-y-2">
            <li>Откройте бота <b>@Bytefacegg_bot</b> в Telegram.</li>
            <li>Напишите <b>«500 еда»</b> — это расход 500 ₽ на еду.</li>
            <li>Напишите <b>«+20000 зарплата»</b> — это доход (плюс в начале).</li>
          </ol>

          <div className="rounded-lg border border-border bg-background/40 p-3 space-y-2 text-xs">
            <div className="font-medium text-sm">Для продвинутых: команда на iPhone</div>
            <div>В приложении <b>«Команды»</b> создайте команду: «Запросить ввод» (число) → «Получить содержимое URL»:</div>
            <ul className="list-disc list-inside ml-2 space-y-1">
              <li>Метод: <b>POST</b></li>
              <li>URL: <code className="break-all">{API_URL}/api/tx?key={syncKey}</code></li>
              <li>Заголовок: <code>Content-Type: application/json</code></li>
              <li>Тело (JSON): <code>{'{"type":"expense","amount":500,"category":"Еда"}'}</code></li>
            </ul>
            <div className="text-muted-foreground">Ваш ключ синхронизации:</div>
            <code className="block rounded bg-muted/60 p-2 break-all">{syncKey}</code>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function FinancePage() {
  const { currentUser } = useStore()
  const [localTxs, setLocalTxs] = useLocalState<Tx[]>('bfa-finance-v1', [])
  const [budgets, setBudgets] = useLocalState<Record<string, number>>('bfa-budgets-v1', {})
  const [syncKey, setSyncKey] = useState<string | null>(() => getWorkerSyncKey())
  const [remoteTxs, setRemoteTxs] = useState<Tx[] | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [connecting, setConnecting] = useState(false)

  const hasTg = !!currentUser?.telegramId
  const txs = syncKey ? remoteTxs : localTxs
  const today = new Date()
  const [anchor, setAnchor] = useState(() => new Date())
  const monthKey = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}`
  const [type, setType] = useState<'income' | 'expense'>('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(CATEGORIES.expense[0])
  const [date, setDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const [note, setNote] = useState('')

  const monthTx = useMemo(
    () => (txs ?? []).filter((t) => t.date.startsWith(monthKey)).sort((a, b) => b.date.localeCompare(a.date)),
    [txs, monthKey],
  )

  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const balance = income - expense

  // --- Инсайты месяца ---
  const isCurrentMonth = monthKey === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
  const daysElapsed = isCurrentMonth ? today.getDate() : daysInMonth
  const avgDaily = expense / Math.max(daysElapsed, 1)
  const byCategory = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of monthTx.filter((x) => x.type === 'expense')) m.set(t.category, (m.get(t.category) ?? 0) + t.amount)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [monthTx])
  const donut = byCategory.map(([name, value]) => ({ name, value, color: CATEGORY_COLORS[name] ?? '#94a3b8' }))
  const topCategory = byCategory[0]
  const topTx = monthTx.filter((t) => t.type === 'expense').reduce<Tx | null>((best, t) => (!best || t.amount > best.amount ? t : best), null)

  // --- Группировка операций по дням ---
  const grouped = useMemo(() => {
    const groups: Array<{ iso: string; label: string; items: Tx[] }> = []
    for (const t of monthTx) {
      let g = groups[groups.length - 1]
      if (!g || g.iso !== t.date) {
        const d = new Date(t.date + 'T00:00:00')
        const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
        const y = new Date(); y.setDate(y.getDate() - 1)
        const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
        g = { iso: t.date, label: t.date === todayIso ? 'Сегодня' : t.date === yIso ? 'Вчера' : `${d.getDate()} ${MONTHS_GEN_SHORT[d.getMonth()]}`, items: [] }
        groups.push(g)
      }
      g.items.push(t)
    }
    return groups
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthTx])

  const chart = useMemo(() => {
    const out: { label: string; income: number; expense: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = addMonths(anchor, -i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const list = (txs ?? []).filter((t) => t.date.startsWith(key))
      out.push({
        label: MONTHS_GEN[d.getMonth()],
        income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
        expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      })
    }
    return out
  }, [txs, anchor])

  const reloadRemote = async (key: string) => {
    setSyncing(true)
    try {
      setRemoteTxs(await listWorkerTransactions(key))
      setSyncError(null)
    } catch (e) {
      setSyncError(String(e).slice(0, 120))
    } finally {
      setSyncing(false)
    }
  }

  // Загрузка при входе + автоподтягивание записей из бота каждые 30 секунд
  useEffect(() => {
    if (!syncKey) return
    void reloadRemote(syncKey)
    const t = setInterval(() => void reloadRemote(syncKey), 30000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey])

  const enableSync = async () => {
    setConnecting(true)
    setSyncError(null)
    try {
      const key = await requestWorkerSyncKey()
      if (!key) {
        setSyncError('Не получилось включить синхронизацию. Выйдите из кабинета и войдите заново через Telegram.')
        return
      }
      setWorkerSyncKey(key)
      setSyncKey(key)
    } finally {
      setConnecting(false)
    }
  }

  const disableSync = () => {
    setWorkerSyncKey(null)
    setSyncKey(null)
    setRemoteTxs(null)
  }

  const switchType = (t: 'income' | 'expense') => {
    setType(t)
    setCategory(CATEGORIES[t][0])
  }

  const add = async () => {
    const value = Math.round(Number(amount) * 100) / 100
    if (!value || value <= 0 || !date) return
    const noteTrim = note.trim()
    if (syncKey) {
      try {
        const saved = await pushWorkerTransaction(syncKey, { type, amount: value, category, date, note: noteTrim })
        setRemoteTxs((prev) => [...(prev ?? []), saved])
      } catch (e) {
        setSyncError(`Не сохранилось на сервере: ${String(e).slice(0, 80)}`)
        return
      }
    } else {
      setLocalTxs((prev) => [...prev, { id: genId('tx'), type, amount: value, category, date, note: noteTrim }])
    }
    setAmount('')
    setNote('')
  }

  const remove = async (tx: Tx) => {
    if (syncKey) {
      try {
        await deleteWorkerTransaction(syncKey, tx.id)
        setRemoteTxs((prev) => (prev ?? []).filter((t) => t.id !== tx.id))
      } catch (e) {
        setSyncError(`Не удалилось на сервере: ${String(e).slice(0, 80)}`)
      }
    } else {
      setLocalTxs((prev) => prev.filter((t) => t.id !== tx.id))
    }
  }

  return (
    <CabinetLayout>
      <PageHeader
        title="Финансы"
        description="Учёт доходов и расходов по месяцам: суммы, категории и баланс"
        action={
          syncKey ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              <Cloud className="w-3.5 h-3.5" /> Синхронизация включена
            </span>
          ) : undefined
        }
      />

      {/* Блок синхронизации */}
      {syncKey ? (
        <div className="bf-card p-4 mb-5 flex items-center gap-3 flex-wrap">
          <Send className="w-5 h-5 text-primary shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Синхронизация с ботом работает</div>
            <div className="text-xs text-muted-foreground">
              Пишите боту @Bytefacegg_bot «500 еда» — операция появится здесь в течение 30 секунд.
              {syncing && ' Загрузка…'}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => reloadRemote(syncKey)} disabled={syncing}>
            <RefreshCw className={cn('w-3.5 h-3.5', syncing && 'animate-spin')} /> Обновить
          </Button>
          <Button variant="outline" size="sm" onClick={() => setGuideOpen(true)}>
            <Smartphone className="w-3.5 h-3.5" /> С телефона
          </Button>
          <Button variant="ghost" size="sm" onClick={disableSync} className="text-muted-foreground">
            <X className="w-3.5 h-3.5" /> Отключить
          </Button>
        </div>
      ) : hasTg ? (
        <div className="bf-card p-4 mb-5">
          <div className="flex items-start gap-3 flex-wrap">
            <CloudOff className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">Синхронизация с телефоном выключена</div>
              <div className="text-xs text-muted-foreground mt-0.5 mb-3">
                Включите её — и операции из Telegram-бота будут сами появляться в этом разделе.
              </div>
              <Button onClick={enableSync} disabled={connecting}>
                <Cloud className="w-4 h-4" /> {connecting ? 'Подключение…' : 'Включить синхронизацию'}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bf-card p-4 mb-5 flex items-center gap-3">
          <CloudOff className="w-5 h-5 text-muted-foreground shrink-0" />
          <div className="text-xs text-muted-foreground">
            Войдите в кабинет через Telegram, чтобы включить синхронизацию финансов с ботом.
          </div>
        </div>
      )}

      {syncError && (
        <div className="mb-5 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {syncError}
        </div>
      )}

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

      {/* Инсайты месяца */}
      {monthTx.length > 0 && (
        <div className="bf-card px-5 py-4 mb-6 flex items-center gap-x-6 gap-y-2 flex-wrap text-sm">
          <span className="inline-flex items-center gap-1.5 text-primary font-semibold text-xs uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Итоги
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <CalendarClock className="w-3.5 h-3.5" />
            В среднем тратите <b className="text-foreground tabular-nums">{fmt(Math.round(avgDaily))}</b>/день
          </span>
          {topCategory && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[topCategory[0]] ?? '#94a3b8' }} />
              Больше всего: <b className="text-foreground">{topCategory[0]}</b> · {fmt(topCategory[1])}
            </span>
          )}
          {topTx && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <ArrowUpRight className="w-3.5 h-3.5 text-pink-400" />
              Крупнейшая трата: <b className="text-foreground tabular-nums">{fmt(topTx.amount)}</b>
            </span>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
        {/* Список операций */}
        <div className="bf-card p-5">
          <h2 className="font-bold tracking-tight mb-3">Операции за месяц</h2>
          {txs === null ? (
            <div className="text-sm text-muted-foreground py-6 text-center">Загрузка операций…</div>
          ) : monthTx.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">
              Операций нет — добавьте первую доход или расход справа.
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((g) => {
                const dayExpense = g.items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
                const dayIncome = g.items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
                return (
                  <div key={g.iso}>
                    <div className="flex items-center justify-between mb-1.5 px-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {dayIncome > 0 && <span className="text-cyan-300">+{fmt(dayIncome)}</span>}
                        {dayIncome > 0 && dayExpense > 0 && ' · '}
                        {dayExpense > 0 && <span className="text-pink-400">−{fmt(dayExpense)}</span>}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {g.items.map((t) => (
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
                            <div className="text-sm font-medium truncate">{t.note || t.category}</div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CATEGORY_COLORS[t.category] ?? '#94a3b8' }} />
                              {t.category}
                            </div>
                          </div>
                          <span className={cn('text-sm font-semibold tabular-nums shrink-0', t.type === 'income' ? 'text-cyan-300' : 'text-pink-400')}>
                            {t.type === 'income' ? '+' : '−'}{fmt(t.amount)}
                          </span>
                          <button type="button" aria-label="Удалить операцию" onClick={() => remove(t)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1 shrink-0">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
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

          {type === 'expense' && (
            <div className="flex gap-2">
              {QUICK_AMOUNTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setAmount(String(q))}
                  className={cn(
                    'flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold tabular-nums transition-all cursor-pointer',
                    Number(amount) === q
                      ? 'border-pink-400/50 bg-pink-400/10 text-pink-400'
                      : 'border-border text-muted-foreground hover:border-pink-400/40 hover:text-pink-300',
                  )}
                >
                  {q}
                </button>
              ))}
            </div>
          )}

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
            {syncKey
              ? 'Операции сохраняются на сервере и доступны на всех устройствах.'
              : 'Без синхронизации данные хранятся локально в этом браузере.'}
          </p>

          {/* Структура расходов: пончик + легенда */}
          {donut.length > 0 && (
            <div className="pt-4 border-t border-border/60">
              <div className="font-bold text-sm mb-2">Куда уходят деньги</div>              <div className="flex items-center gap-4">
                <div className="w-[130px] h-[130px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donut} dataKey="value" nameKey="name" innerRadius={40} outerRadius={60} paddingAngle={3} strokeWidth={0}>
                        {donut.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                        formatter={(value: number, name: string) => [`${fmt(value)} · ${Math.round((value / Math.max(expense, 1)) * 100)}%`, name]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {donut.slice(0, 6).map((d) => (
                    <div key={d.name} className="flex items-center gap-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: d.color }} />
                      <span className="truncate text-muted-foreground">{d.name}</span>
                      <span className="ml-auto font-semibold tabular-nums shrink-0">{Math.round((d.value / Math.max(expense, 1)) * 100)}%</span>
                    </div>
                  ))}
                  {donut.length > 6 && (
                    <div className="text-[11px] text-muted-foreground pl-4">+{donut.length - 6} ещё</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Лимиты бюджета по категориям */}
          {(() => {
            const cats = [...new Set([...Object.keys(budgets), ...byCategory.map(([name]) => name)])]
            if (cats.length === 0) return null
            const setLimit = (cat: string, v: number) =>
              setBudgets((prev) => {
                const next = { ...prev }
                if (v > 0) next[cat] = v
                else delete next[cat]
                return next
              })
            return (
              <div className="pt-4 border-t border-border/60">
                <div className="font-bold text-sm mb-2">Лимиты на месяц</div>
                <div className="space-y-2.5">
                  {cats.map((cat) => {
                    const spent = byCategory.find(([n]) => n === cat)?.[1] ?? 0
                    const limit = budgets[cat]
                    const pct = limit ? Math.round((spent / limit) * 100) : null
                    const over = pct !== null && pct > 100
                    const hot = pct !== null && !over && pct >= 85
                    return (
                      <div key={cat}>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: CATEGORY_COLORS[cat] ?? '#94a3b8' }} />
                          <span className="truncate text-muted-foreground">{cat}</span>
                          <span className={cn('ml-auto tabular-nums font-semibold shrink-0', over ? 'text-red-300' : hot ? 'text-amber-300' : '')}>
                            {fmt(spent)}
                            {limit ? ` / ${fmt(limit)}` : ''}
                            {pct !== null && <span className="opacity-70 font-normal"> · {pct}%</span>}
                          </span>
                          <input
                            type="number"
                            min={0}
                            placeholder="лимит"
                            value={limit ?? ''}
                            onChange={(e) => setLimit(cat, Math.max(0, Number(e.target.value) || 0))}
                            aria-label={`Лимит на ${cat}`}
                            className="w-20 h-7 rounded-md border border-border bg-background/60 px-2 text-xs tabular-nums focus:outline-none focus:border-primary/50"
                          />
                        </div>
                        {limit ? (
                          <div className="mt-1 ml-[18px] h-1.5 rounded-full bg-white/5 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.min(pct ?? 0, 100)}%`,
                                background: over ? '#f87171' : hot ? '#fbbf24' : (CATEGORY_COLORS[cat] ?? '#94a3b8'),
                                boxShadow: over || hot ? `0 0 8px ${over ? '#f87171' : '#fbbf24'}88` : undefined,
                              }}
                            />
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">Введите лимит ₽ — полоса пожелтеет при 85% и покраснеет при перерасходе.</p>
              </div>
            )
          })()}
        </div>
      </div>

      {guideOpen && syncKey && <SyncGuide syncKey={syncKey} onClose={() => setGuideOpen(false)} />}
    </CabinetLayout>
  )
}
