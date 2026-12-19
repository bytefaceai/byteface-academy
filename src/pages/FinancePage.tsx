import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Cloud, CloudOff, PiggyBank, Plus, RefreshCw, Send, Smartphone, Trash2, X,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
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
                  <button type="button" aria-label="Удалить операцию" onClick={() => remove(t)} className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer p-1 shrink-0">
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
            {syncKey
              ? 'Операции сохраняются на сервере и доступны на всех устройствах.'
              : 'Без синхронизации данные хранятся локально в этом браузере.'}
          </p>
        </div>
      </div>

      {guideOpen && syncKey && <SyncGuide syncKey={syncKey} onClose={() => setGuideOpen(false)} />}
    </CabinetLayout>
  )
}
