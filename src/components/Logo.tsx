export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0 shadow-[0_0_18px_-4px] shadow-primary/50" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="2" width="5" height="5" rx="1" fill="hsl(var(--primary-foreground))" />
          <rect x="9" y="2" width="5" height="5" rx="1" fill="hsl(var(--primary-foreground))" opacity="0.55" />
          <rect x="2" y="9" width="5" height="5" rx="1" fill="hsl(var(--primary-foreground))" opacity="0.55" />
          <rect x="9" y="9" width="5" height="5" rx="1" fill="hsl(var(--primary-foreground))" opacity="0.3" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="font-display font-bold tracking-tight text-[13px]">ByteFace Academy</div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">v3 · черновик</div>
        </div>
      )}
    </div>
  )
}
