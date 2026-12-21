import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Sankey, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownLeft, ArrowUpRight, Gauge, Workflow } from 'lucide-react'
import type { Transaction } from '@/types/personal'
import { money } from '@/lib/personal'
import { PanelTitle, StatCard } from './PersonalUI'
import { controlClass } from './HabitDialog'

type Period = 'month' | 'quarter' | 'year' | 'all'
const COLORS = ['#22d3ee','#f472b6','#a78bfa','#fbbf24','#34d399','#60a5fa','#f87171','#94a3b8']

export function FinanceReports({ transactions }: { transactions: Transaction[] }) {
  const [period, setPeriod] = useState<Period>('month')
  const now = new Date()
  const filtered = useMemo(() => transactions.filter((tx) => {
    if (tx.type === 'transfer' || period === 'all') return tx.type !== 'transfer'
    const date = new Date(tx.date + 'T00:00:00')
    if (period === 'month') return tx.date.startsWith(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`)
    if (period === 'year') return date.getFullYear() === now.getFullYear()
    return date.getFullYear() === now.getFullYear() && Math.floor(date.getMonth()/3) === Math.floor(now.getMonth()/3)
  }), [transactions, period, now.getFullYear(), now.getMonth()])
  const income = filtered.filter((tx) => tx.type === 'income').reduce((sum,tx) => sum+tx.amount,0)
  const expense = filtered.filter((tx) => tx.type === 'expense').reduce((sum,tx) => sum+tx.amount,0)
  const savings = income-expense
  const savingsRate = income > 0 ? Math.round(savings/income*100) : 0
  const categories = useMemo(() => {
    const map = new Map<string,number>()
    filtered.filter((tx) => tx.type === 'expense').forEach((tx) => {
      if (tx.splits?.length) tx.splits.forEach((split) => map.set(split.category,(map.get(split.category) ?? 0)+split.amount))
      else map.set(tx.category,(map.get(tx.category) ?? 0)+tx.amount)
    })
    return [...map.entries()].sort((a,b) => b[1]-a[1])
  },[filtered])
  const chart = useMemo(() => {
    const map = new Map<string,{label:string,income:number,expense:number}>()
    filtered.forEach((tx) => {
      const label = period === 'month' ? tx.date.slice(8,10) : tx.date.slice(0,7)
      const row = map.get(label) ?? { label, income: 0, expense: 0 }
      if (tx.type === 'income') row.income += tx.amount
      if (tx.type === 'expense') row.expense += tx.amount
      map.set(label,row)
    })
    return [...map.values()].sort((a,b) => a.label.localeCompare(b.label))
  },[filtered,period])
  const sankey = useMemo(() => {
    const incomes = new Map<string,number>()
    filtered.filter((tx) => tx.type === 'income').forEach((tx) => incomes.set(tx.category,(incomes.get(tx.category) ?? 0)+tx.amount))
    const names = [...incomes.keys(),...categories.map(([name]) => name)]
    if (savings > 0) names.push('Остаток')
    const nodes = names.map((name) => ({ name }))
    const links: Array<{source:number,target:number,value:number}> = []
    const incomeTotal = Math.max(1,[...incomes.values()].reduce((sum,value) => sum+value,0))
    const targets = [...categories.map(([name,value]) => ({name,value})),...(savings>0 ? [{name:'Остаток',value:savings}] : [])]
    incomes.forEach((value,name) => {
      const source = names.indexOf(name)
      targets.forEach((target) => links.push({ source, target: names.indexOf(target.name), value: Math.max(.01,Math.round(target.value*value/incomeTotal*100)/100) }))
    })
    return { nodes, links }
  },[filtered,categories,savings])

  return <div className="space-y-4"><div className="flex items-center justify-between gap-3 flex-wrap"><div><h2 className="font-display font-bold text-xl">Отчёты и движение денег</h2><p className="text-sm text-muted-foreground mt-1">Split-операции разложены по своим категориям</p></div><select aria-label="Период отчёта" className={controlClass} value={period} onChange={(e) => setPeriod(e.target.value as Period)}><option value="month">Этот месяц</option><option value="quarter">Этот квартал</option><option value="year">Этот год</option><option value="all">Всё время</option></select></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><StatCard label="Доходы" value={money(income)} icon={<ArrowUpRight className="w-4 h-4 text-cyan-300" />} tone="text-cyan-300" /><StatCard label="Расходы" value={money(expense)} icon={<ArrowDownLeft className="w-4 h-4 text-pink-300" />} tone="text-pink-300" /><StatCard label="Cash flow" value={money(savings)} tone={savings>=0?'text-emerald-300':'text-red-300'} /><StatCard label="Savings rate" value={`${savingsRate}%`} hint="доля сохранённого дохода" icon={<Gauge className="w-4 h-4 text-primary" />} /></div>
    <section className="bf-card p-5"><PanelTitle title="Cash flow по периодам" description="Доходы и расходы без переводов между своими счетами" /><div className="h-64">{chart.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid stroke="hsl(var(--border))" vertical={false} strokeDasharray="3 3" /><XAxis dataKey="label" tick={{fontSize:11,fill:'hsl(var(--muted-foreground))'}} /><YAxis tick={{fontSize:11,fill:'hsl(var(--muted-foreground))'}} /><Tooltip contentStyle={{background:'hsl(var(--popover))',border:'1px solid hsl(var(--border))',borderRadius:8}} formatter={(value) => money(Number(value))} /><Bar dataKey="income" name="Доходы" fill="#22d3ee" radius={[4,4,0,0]} /><Bar dataKey="expense" name="Расходы" fill="#f472b6" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer> : <p className="text-sm text-muted-foreground">Нет операций за выбранный период.</p>}</div></section>
    <div className="grid lg:grid-cols-[1fr_1.4fr] gap-4"><section className="bf-card p-5"><PanelTitle title="Категории" description="Доля расходов и точная сумма" /><div className="space-y-3">{categories.map(([name,value],index) => <div key={name}><div className="flex items-center gap-2 text-sm mb-1"><span className="w-2.5 h-2.5 rounded-full" style={{background:COLORS[index%COLORS.length]}} /><span className="flex-1">{name}</span><b>{money(value)}</b><span className="text-xs text-muted-foreground w-10 text-right">{Math.round(value/Math.max(1,expense)*100)}%</span></div><div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full" style={{width:`${value/Math.max(1,expense)*100}%`,background:COLORS[index%COLORS.length]}} /></div></div>)}{!categories.length && <p className="text-sm text-muted-foreground">Расходов нет.</p>}</div></section><section className="bf-card p-5"><PanelTitle title="Sankey: источники → направления" description="Потоки распределены пропорционально источникам дохода" /><div className="h-96">{sankey.nodes.length && sankey.links.length ? <ResponsiveContainer width="100%" height="100%"><Sankey data={sankey} nodePadding={24} nodeWidth={10} link={{stroke:'#a78bfa',strokeOpacity:.35}} node={{fill:'#22d3ee'}}><Tooltip contentStyle={{background:'hsl(var(--popover))',border:'1px solid hsl(var(--border))'}} formatter={(value) => money(Number(value))} /></Sankey></ResponsiveContainer> : <div className="h-full flex flex-col items-center justify-center text-center"><Workflow className="w-10 h-10 text-primary mb-3" /><p className="text-sm text-muted-foreground">Добавьте доходы и расходы за период — здесь появятся потоки.</p></div>}</div></section></div>
  </div>
}
