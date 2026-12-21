import type { ReactNode } from 'react'
import { ArrowUpRight, Inbox } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export function ProgressRing({ value, color = '#a78bfa', size = 84, label, sublabel }: { value: number; color?: string; size?: number; label?: string; sublabel?: string }) {
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const progress = Math.min(100, Math.max(0, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Прогресс'} ${Math.round(progress)}%`}>
      <svg width={size} height={size} viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="hsl(var(--muted))" strokeWidth="8" />
        <circle cx="50" cy="50" r={radius} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${circumference * progress / 100} ${circumference}`} className="transition-[stroke-dasharray] duration-200" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="font-display font-bold text-sm leading-none">{label ?? `${Math.round(progress)}%`}</span>
        {sublabel && <span className="text-[9px] text-muted-foreground mt-1 leading-tight">{sublabel}</span>}
      </div>
    </div>
  )
}

export function SectionTabs<T extends string>({ value, onChange, items, ariaLabel = 'Представление' }: { value: T; onChange: (value: T) => void; items: Array<{ id: T; label: string; icon?: ReactNode }>; ariaLabel?: string }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-background/50 p-1 mb-5" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={value === item.id} onClick={() => onChange(item.id)} className={cn('min-h-11 shrink-0 inline-flex items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', value === item.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60')}>
          {item.icon}{item.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ title, description, action, icon }: { title: string; description: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="bf-card p-8 sm:p-10 text-center">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 border border-primary/25 text-primary flex items-center justify-center mb-4">{icon ?? <Inbox className="w-6 h-6" />}</div>
      <h2 className="font-display font-bold text-lg">{title}</h2>
      <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto mt-2 mb-5">{description}</p>
      {action}
    </div>
  )
}

export function StatCard({ label, value, hint, icon, tone = 'text-foreground' }: { label: string; value: string; hint?: string; icon?: ReactNode; tone?: string }) {
  return (
    <div className="bf-card p-4 min-w-0">
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">{icon}{label}</div>
      <div className={cn('font-display font-bold text-xl sm:text-2xl tabular-nums break-words', tone)}>{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{hint}</div>}
    </div>
  )
}

export function PanelTitle({ title, description, link, action }: { title: string; description?: string; link?: { to: string; label: string }; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div><h2 className="font-bold">{title}</h2>{description && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>}</div>
      {link && <Link to={link.to} className="min-h-11 inline-flex items-center gap-1 text-xs text-primary hover:underline shrink-0">{link.label}<ArrowUpRight className="w-3.5 h-3.5" /></Link>}
      {action}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block space-y-1.5 text-sm"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}{hint && <span className="block text-[11px] text-muted-foreground leading-relaxed">{hint}</span>}</label>
}

export function ColorPicker({ value, onChange, colors = ['#a78bfa', '#22d3ee', '#f472b6', '#34d399', '#fbbf24', '#f87171', '#60a5fa'] }: { value: string; onChange: (value: string) => void; colors?: string[] }) {
  return <div className="flex flex-wrap gap-1" role="group" aria-label="Цвет">{colors.map((color) => <button key={color} type="button" aria-label={`Цвет ${color}`} aria-pressed={value === color} onClick={() => onChange(color)} className={cn('w-11 h-11 rounded-xl border-2 cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', value === color ? 'border-foreground scale-105' : 'border-transparent opacity-65 hover:opacity-100')} style={{ background: color }} />)}</div>
}
