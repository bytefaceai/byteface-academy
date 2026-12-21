import { useState } from 'react'
import { Paperclip, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { fileToDataUrl, money } from '@/lib/personal'
import { genId } from '@/store/AppStore'
import { canonicalCategory } from '@/lib/categories'
import type { Transaction, TransactionType } from '@/types/personal'
import { Field } from './PersonalUI'
import { controlClass } from './HabitDialog'

const CATEGORIES = { income: ['Зарплата', 'Подработка', 'Инвестиции', 'Кэшбэк', 'Возврат', 'Прочее'], expense: ['Еда', 'Транспорт', 'Жильё', 'Развлечения', 'Одежда', 'Здоровье', 'Обучение', 'Подписки', 'Накопления', 'Прочее'] }

export function TransactionDialog({ initial, onClose }: { initial: Transaction | null; onClose: () => void }) {
  const { accounts, transactions, financialGoals, addTransaction, updateTransaction } = usePersonal()
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [amount, setAmount] = useState(String(initial?.amount ?? ''))
  const [category, setCategory] = useState(initial?.category ?? CATEGORIES.expense[0])
  const [date, setDate] = useState(initial?.date ?? new Date().toISOString().slice(0,10))
  const [note, setNote] = useState(initial?.note ?? '')
  const [accountId, setAccountId] = useState(initial?.accountId ?? '')
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? '')
  const [tags, setTags] = useState((initial?.tags ?? []).join(', '))
  const [verified, setVerified] = useState(initial?.verified ?? false)
  const [receipt, setReceipt] = useState(initial?.receipt ?? '')
  const [refundOf, setRefundOf] = useState(initial?.refundOf ?? '')
  const [goalId, setGoalId] = useState(initial?.goalId ?? '')
  const [splits, setSplits] = useState(initial?.splits ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const changeType = (next: TransactionType) => {
    setType(next)
    if (next !== 'transfer') setCategory(CATEGORIES[next][0])
  }
  const save = async () => {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) return setError('Сумма должна быть больше нуля')
    if (!date) return setError('Выберите дату')
    if (type === 'transfer' && (!accountId || !toAccountId || accountId === toAccountId)) return setError('Выберите два разных счёта для перевода')
    if (splits.length && Math.abs(splits.reduce((sum, split) => sum + split.amount, 0) - value) > .01) return setError('Сумма разбиения должна равняться сумме операции')
    setSaving(true); setError('')
    try {
      const payload: Omit<Transaction,'id'> = { type, amount: value, category: type === 'transfer' ? 'Перевод' : canonicalCategory(category), date, note: note.trim(), accountId: accountId || undefined, toAccountId: type === 'transfer' ? toAccountId : undefined, tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean), receipt: receipt || undefined, verified, refundOf: refundOf || undefined, goalId: goalId || undefined, splits: splits.length ? splits : undefined }
      if (initial) await updateTransaction(initial.id, payload)
      else await addTransaction(payload)
      toast.success(type === 'transfer' ? 'Перевод сохранён без двойного учёта' : 'Операция сохранена')
      onClose()
    } catch (reason) { setError(`Не сохранилось: ${(reason as Error).message}`) } finally { setSaving(false) }
  }

  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto"><DialogHeader><DialogTitle>{initial ? 'Изменить операцию' : 'Новая операция'}</DialogTitle></DialogHeader><div className="space-y-4 py-2">
    <div className="grid grid-cols-3 gap-2">{([['income','Доход'],['expense','Расход'],['transfer','Перевод']] as Array<[TransactionType,string]>).map(([key,label]) => <button key={key} type="button" onClick={() => changeType(key)} className={`min-h-11 rounded-lg border text-sm font-medium transition-colors ${type === key ? 'border-primary/50 bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>{label}</button>)}</div>
    <div className="grid sm:grid-cols-2 gap-4"><Field label="Сумма, ₽"><Input autoFocus type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label="Дата"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {type !== 'transfer' && <Field label="Категория"><select className={controlClass} value={category} onChange={(e) => setCategory(e.target.value)}>{[...new Set([...CATEGORIES[type], category])].map((item) => <option key={item}>{item}</option>)}</select></Field>}
      <Field label={type === 'transfer' ? 'Откуда' : 'Счёт'}><select className={controlClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="">Не выбран</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
      {type === 'transfer' && <Field label="Куда"><select className={controlClass} value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Выберите счёт</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>}
      <Field label="Заметка"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Магазин, назначение" /></Field><Field label="Теги через запятую"><Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="семья, работа" /></Field>
      {type !== 'transfer' && <Field label="Финансовая цель"><select className={controlClass} value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Не пополнять</option>{financialGoals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></Field>}
      {type === 'income' && <Field label="Это возврат расхода"><select className={controlClass} value={refundOf} onChange={(e) => setRefundOf(e.target.value)}><option value="">Нет</option>{transactions.filter((tx) => tx.type === 'expense' && tx.id !== initial?.id).map((tx) => <option key={tx.id} value={tx.id}>{tx.date} · {tx.note || tx.category} · {money(tx.amount)}</option>)}</select></Field>}
    </div>
    <div className="flex items-center gap-3 flex-wrap"><label className="min-h-11 inline-flex items-center gap-2 rounded-md border border-border px-3 text-sm cursor-pointer"><Paperclip className="w-4 h-4" />{receipt ? 'Чек прикреплён' : 'Прикрепить чек'}<input className="sr-only" type="file" accept="image/*,.pdf" onChange={(e) => { const file = e.target.files?.[0]; if (file) void fileToDataUrl(file).then(setReceipt).catch((reason) => toast.error(reason.message)) }} /></label>{receipt && <a href={receipt} download="receipt" className="min-h-11 inline-flex items-center text-sm text-primary hover:underline">Скачать чек</a>}<label className="min-h-11 inline-flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={verified} onChange={(e) => setVerified(e.target.checked)} />Операция проверена</label></div>
    {type !== 'transfer' && <section className="rounded-xl border border-border p-4"><div className="flex items-center justify-between gap-2 mb-3"><div><h3 className="text-sm font-semibold">Split по категориям</h3><p className="text-xs text-muted-foreground">Например, один чек: продукты и бытовая химия</p></div><Button type="button" size="sm" variant="outline" onClick={() => setSplits((items) => [...items, { id: genId('split'), category, amount: 0 }])}><Plus className="w-4 h-4" />Добавить</Button></div><div className="space-y-2">{splits.map((split) => <div key={split.id} className="flex gap-2"><select aria-label="Категория разбиения" className={controlClass} value={split.category} onChange={(e) => setSplits((items) => items.map((item) => item.id === split.id ? { ...item, category: e.target.value } : item))}>{CATEGORIES[type].map((item) => <option key={item}>{item}</option>)}</select><Input aria-label="Сумма разбиения" type="number" min="0" value={split.amount} onChange={(e) => setSplits((items) => items.map((item) => item.id === split.id ? { ...item, amount: Number(e.target.value) } : item))} /><button type="button" aria-label="Удалить разбиение" className="w-11 h-11" onClick={() => setSplits((items) => items.filter((item) => item.id !== split.id))}><Trash2 className="w-4 h-4" /></button></div>)}</div>{splits.length > 0 && <p className="text-xs text-muted-foreground mt-2">Распределено: {money(splits.reduce((sum,split) => sum + split.amount,0))} из {money(Number(amount) || 0)}</p>}</section>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}</div><DialogFooter><Button variant="outline" onClick={onClose}>Отмена</Button><Button disabled={saving} onClick={() => void save()}>{saving ? 'Сохраняем…' : 'Сохранить операцию'}</Button></DialogFooter></DialogContent></Dialog>
}
