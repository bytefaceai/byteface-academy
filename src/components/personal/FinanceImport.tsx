import { useMemo, useRef, useState } from 'react'
import { readSheet } from 'read-excel-file/browser'
import Papa from 'papaparse'
import { FileSpreadsheet, Import, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { canonicalCategory } from '@/lib/categories'
import type { Transaction } from '@/types/personal'
import { Field, PanelTitle } from './PersonalUI'
import { controlClass } from './HabitDialog'

type FieldName = 'date' | 'amount' | 'type' | 'category' | 'note'
const FIELD_LABELS: Record<FieldName,string> = { date: 'Дата', amount: 'Сумма', type: 'Тип', category: 'Категория', note: 'Заметка' }
const signature = (tx: Pick<Transaction,'date'|'amount'|'type'|'category'|'note'>) => [tx.date,tx.amount,tx.type,tx.category,tx.note ?? ''].join('|').toLowerCase()
function dateValue(raw: unknown) {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return `${raw.getFullYear()}-${String(raw.getMonth()+1).padStart(2,'0')}-${String(raw.getDate()).padStart(2,'0')}`
  const text = String(raw ?? '').trim().slice(0,20)
  const ru = text.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})/)
  if (ru) return `${ru[3]}-${ru[2].padStart(2,'0')}-${ru[1].padStart(2,'0')}`
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : ''
}
function numberValue(raw: unknown) { return Math.abs(Number(String(raw ?? '').replace(/\s|₽|руб/gi,'').replace(',','.'))) || 0 }

export function FinanceImport({ onImported }: { onImported: () => void }) {
  const { transactions, addTransaction, rules, setRules, accounts } = usePersonal()
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<unknown[][]>([])
  const [fileName, setFileName] = useState('')
  const [mapping, setMapping] = useState<Record<FieldName,string>>({ date: '', amount: '', type: '', category: '', note: '' })
  const [accountId, setAccountId] = useState('')
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState('Прочее')
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const readFile = async (file: File) => {
    try {
      let matrix: unknown[][] = []
      if (/\.xlsx$/i.test(file.name)) matrix = await readSheet(file)
      else {
        const parsed = Papa.parse<unknown[]>(await file.text(), { skipEmptyLines: true })
        matrix = parsed.data
      }
      if (matrix.length < 2) throw new Error('Нужны заголовки и хотя бы одна строка')
      const head = matrix[0].map((cell) => String(cell ?? '').trim())
      setHeaders(head); setRows(matrix.slice(1)); setFileName(file.name)
      const guesses: Record<FieldName,string[]> = { date: ['date','дата'], amount: ['amount','sum','сумма'], type: ['type','тип'], category: ['category','категория'], note: ['note','description','comment','заметка','описание','назначение'] }
      const next = { date: '', amount: '', type: '', category: '', note: '' }
      ;(Object.keys(guesses) as FieldName[]).forEach((field) => { const index = head.findIndex((label) => guesses[field].some((guess) => label.toLowerCase().includes(guess))); if (index >= 0) next[field] = String(index) })
      setMapping(next)
      toast.success(`Файл прочитан: ${matrix.length - 1} строк`)
    } catch (error) { toast.error(`Ошибка чтения: ${(error as Error).message}`) } finally { if (fileRef.current) fileRef.current.value = '' }
  }

  const prepared = useMemo(() => rows.map((row) => {
    const get = (field: FieldName) => mapping[field] === '' ? '' : row[Number(mapping[field])]
    const rawAmount = get('amount')
    const amount = numberValue(rawAmount)
    const rawType = String(get('type')).toLowerCase()
    const type: 'income' | 'expense' = /income|доход|пополн|\+/.test(rawType) || (!rawType && Number(String(rawAmount).replace(',','.')) > 0) ? 'income' : 'expense'
    const note = String(get('note') ?? '').trim()
    let categoryValue = canonicalCategory(String(get('category') || 'Прочее'))
    const rule = rules.find((item) => `${note} ${categoryValue}`.toLowerCase().includes(item.keyword.toLowerCase()))
    if (rule) categoryValue = rule.category
    const tx: Omit<Transaction,'id'> = { date: dateValue(get('date')), amount, type, category: categoryValue, note, accountId: accountId || undefined }
    return { tx, valid: Boolean(tx.date && tx.amount > 0), duplicate: transactions.some((existing) => signature(existing) === signature(tx)) }
  }), [rows, mapping, transactions, rules, accountId])
  const uniquePrepared = useMemo(() => {
    const seen = new Set(transactions.map(signature))
    return prepared.map((item) => {
      const key = signature(item.tx)
      const duplicate = seen.has(key)
      if (item.valid && !duplicate) seen.add(key)
      return { ...item, duplicate }
    })
  }, [prepared, transactions])
  const validCount = uniquePrepared.filter((item) => item.valid && !item.duplicate).length
  const duplicateCount = uniquePrepared.filter((item) => item.valid && item.duplicate).length

  const apply = async () => {
    setImporting(true)
    let count = 0
    try {
      for (const item of uniquePrepared) {
        if (!item.valid || item.duplicate) continue
        await addTransaction(item.tx); count++
      }
      toast.success(`Импортировано ${count}; дубликатов пропущено ${duplicateCount}`)
      setRows([]); setHeaders([]); setFileName(''); onImported()
    } catch (error) { toast.error(`Остановлено после ${count}: ${(error as Error).message}`) } finally { setImporting(false) }
  }

  return <div className="space-y-4"><section className="bf-card p-5"><PanelTitle title="CSV / XLSX импорт" description="Банковская выписка: mapping колонок, правила категорий, предпросмотр и защита от дубликатов" /><input ref={fileRef} className="sr-only" type="file" accept=".csv,.xlsx" onChange={(e) => { const file = e.target.files?.[0]; if (file) void readFile(file) }} /><Button onClick={() => fileRef.current?.click()}><FileSpreadsheet className="w-4 h-4" />Выбрать выписку</Button>{fileName && <span className="text-sm text-muted-foreground ml-3">{fileName}</span>}</section>
    {headers.length > 0 && <section className="bf-card p-5"><PanelTitle title="Сопоставление колонок" description={`Строк: ${rows.length} · к импорту: ${validCount} · дубликатов: ${duplicateCount}`} /><div className="grid sm:grid-cols-3 gap-3">{(Object.keys(FIELD_LABELS) as FieldName[]).map((field) => <Field key={field} label={FIELD_LABELS[field]}><select className={controlClass} value={mapping[field]} onChange={(e) => setMapping((current) => ({ ...current, [field]: e.target.value }))}><option value="">Не импортировать</option>{headers.map((header,index) => <option key={`${header}-${index}`} value={index}>{header || `Колонка ${index+1}`}</option>)}</select></Field>)}<Field label="Зачислить на счёт"><select className={controlClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="">Без счёта</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field></div><div className="overflow-x-auto mt-5"><table className="w-full text-xs min-w-[640px]"><thead><tr className="text-left text-muted-foreground border-b border-border"><th className="py-2 pr-3">Статус</th><th className="py-2 pr-3">Дата</th><th className="py-2 pr-3">Тип</th><th className="py-2 pr-3">Категория</th><th className="py-2 pr-3">Заметка</th><th className="py-2 text-right">Сумма</th></tr></thead><tbody>{uniquePrepared.slice(0,12).map((item,index) => <tr key={index} className="border-b border-border/50"><td className={`py-2 pr-3 ${item.duplicate ? 'text-amber-300' : item.valid ? 'text-emerald-300' : 'text-red-300'}`}>{item.duplicate ? 'Дубликат' : item.valid ? 'Новая' : 'Ошибка'}</td><td className="py-2 pr-3">{item.tx.date || '—'}</td><td className="py-2 pr-3">{item.tx.type === 'income' ? 'Доход' : 'Расход'}</td><td className="py-2 pr-3">{item.tx.category}</td><td className="py-2 pr-3">{item.tx.note || '—'}</td><td className="py-2 text-right">{item.tx.amount.toLocaleString('ru-RU')} ₽</td></tr>)}</tbody></table></div><div className="flex gap-2 mt-4"><Button disabled={!validCount || importing} onClick={() => void apply()}><Import className="w-4 h-4" />{importing ? 'Импортируем…' : `Импортировать ${validCount}`}</Button><Button variant="outline" onClick={() => { setRows([]); setHeaders([]); setFileName('') }}>Отмена</Button></div></section>}
    <section className="bf-card p-5"><PanelTitle title="Правила категоризации" description="Ключевое слово в заметке или исходной категории заменяет категорию при следующих импортах" /><div className="grid sm:grid-cols-3 gap-3"><Input aria-label="Ключевое слово" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="например, Яндекс" /><Input aria-label="Категория правила" value={category} onChange={(e) => setCategory(e.target.value)} /><Button onClick={() => { if (!keyword.trim() || !category.trim()) return toast.error('Заполните ключевое слово и категорию'); setRules((items) => [...items, { id: genId('rule'), keyword: keyword.trim(), category: canonicalCategory(category) }]); setKeyword('') }}><Plus className="w-4 h-4" />Добавить правило</Button></div><div className="space-y-2 mt-4">{rules.map((rule) => <div key={rule.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm"><span className="flex-1">«{rule.keyword}» → {rule.category}</span><button type="button" aria-label="Удалить правило" onClick={() => setRules((items) => items.filter((item) => item.id !== rule.id))} className="w-11 h-11 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button></div>)}</div></section>
  </div>
}
