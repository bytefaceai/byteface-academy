import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router'
import {
  BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, ChevronLeft, CreditCard, Flag, Home, LayoutGrid, LogOut, Menu, PiggyBank, Settings2, ShieldCheck, Target, Users, Wallet, LayoutDashboard, Tag, ListTodo, SunMedium,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { hasCompletedOnboarding, Onboarding } from '@/components/Onboarding'
import { VoiceAgent } from '@/components/VoiceAgent'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useStore } from '@/store/AppStore'
import { fetchEntitlement, getWorkerSyncKey, requestWorkerSyncKey, setWorkerSyncKey } from '@/lib/api'
import { collectRawStats, computeXp, levelOf } from '@/lib/gamification'
import { cn } from '@/lib/utils'

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { currentUser, logout } = useStore()
  const navigate = useNavigate()
  const itemCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
      isActive
        ? 'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all bg-gradient-to-r from-primary/25 via-primary/15 to-transparent text-primary shadow-[inset_0_1px_0_hsl(265_95%_82%/0.18),0_0_28px_-8px_hsl(272_90%_60%/0.55)] before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:h-5 before:w-[3px] before:rounded-full before:bg-gradient-to-b before:from-[hsl(262,95%,80%)] before:to-[hsl(290,85%,60%)] before:shadow-[0_0_12px_hsl(272_90%_65%/0.9)]'
        : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
    )

  const doLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <nav className="flex flex-col gap-1 flex-1">
      <NavLink to="/" end className={itemCls} onClick={onNavigate}>
        <Home className="w-4 h-4" /> Главная
      </NavLink>
      <NavLink to="/today" className={itemCls} onClick={onNavigate}>
        <SunMedium className="w-4 h-4" /> Сегодня
      </NavLink>
      <NavLink to="/directions" className={itemCls} onClick={onNavigate}>
        <LayoutGrid className="w-4 h-4" /> Академия
      </NavLink>
      <NavLink to="/subscription" className={itemCls} onClick={onNavigate}>
        <CreditCard className="w-4 h-4" /> Подписка
      </NavLink>

      <div className="mt-5 mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        Персональное
      </div>
      <NavLink to="/tracker" className={itemCls} onClick={onNavigate}>
        <Target className="w-4 h-4" /> Персональный трекер
      </NavLink>
      <NavLink to="/tasks" className={itemCls} onClick={onNavigate}>
        <ListTodo className="w-4 h-4" /> Задачи и фокус
      </NavLink>
      <NavLink to="/planner" className={itemCls} onClick={onNavigate}>
        <CalendarDays className="w-4 h-4" /> Персональный планер
      </NavLink>
      <NavLink to="/finance" className={itemCls} onClick={onNavigate}>
        <PiggyBank className="w-4 h-4" /> Финансы
      </NavLink>
      <NavLink to="/goals" className={itemCls} onClick={onNavigate}>
        <Flag className="w-4 h-4" /> Цели на год
      </NavLink>
      <NavLink to="/review" className={itemCls} onClick={onNavigate}>
        <ChartNoAxesColumnIncreasing className="w-4 h-4" /> Обзор
      </NavLink>
      <NavLink to="/settings" className={itemCls} onClick={onNavigate}>
        <Settings2 className="w-4 h-4" /> Данные
      </NavLink>

      {currentUser?.role === 'admin' && (
        <>
          <div className="mt-5 mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Администрирование
          </div>
          <NavLink to="/admin" end className={itemCls} onClick={onNavigate}>
            <LayoutDashboard className="w-4 h-4" /> Дашборд
          </NavLink>
          <NavLink to="/admin/directions" className={itemCls} onClick={onNavigate}>
            <BookOpen className="w-4 h-4" /> Контент
          </NavLink>
          <NavLink to="/admin/users" className={itemCls} onClick={onNavigate}>
            <Users className="w-4 h-4" /> Пользователи
          </NavLink>
          <NavLink to="/admin/payments" className={itemCls} onClick={onNavigate}>
            <Wallet className="w-4 h-4" /> Платежи
          </NavLink>
          <NavLink to="/admin/plans" className={itemCls} onClick={onNavigate}>
            <Tag className="w-4 h-4" /> Тарифы
          </NavLink>
        </>
      )}

      <div className="flex-1" />

      <div className="rounded-xl border border-sidebar-border p-3 flex items-center gap-3 bg-gradient-to-b from-sidebar-accent/60 to-transparent">
        {currentUser?.photoUrl ? (
          <img
            src={currentUser.photoUrl}
            alt={currentUser.name}
            className="w-9 h-9 rounded-full object-cover shrink-0 border border-sidebar-border"
          />
        ) : (
          <div className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-sm shrink-0">
            {currentUser?.name.slice(0, 1) ?? '…'}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{currentUser?.name}</div>
          <div className="text-xs text-muted-foreground truncate">@{currentUser?.username}</div>
          {(() => {
            const lvl = levelOf(computeXp(collectRawStats()))
            return (
              <div className="flex items-center gap-1.5 mt-1">
                <span className="rounded-full bg-primary/15 text-primary text-[9px] font-bold px-1.5 py-px tabular-nums">Ур. {lvl.level}</span>
                <div className="flex-1 h-1 min-w-[40px] rounded-full bg-white/5 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-primary to-[#f472b6]" style={{ width: `${lvl.pct}%` }} />
                </div>
              </div>
            )
          })()}
        </div>
        <button
          type="button"
          onClick={doLogout}
          className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1.5"
          aria-label="Выйти"
          title="Выйти"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  )
}

/** Каркас кабинета: боковая панель на десктопе, компактное меню на мобильных. */
export function CabinetLayout({ children }: { children: ReactNode }) {
  const { currentUser, applyEntitlement } = useStore()
  const [onboardingDone] = useState(hasCompletedOnboarding)

  // Фоновая проверка оплат Tribute: доступ активируется на любой странице кабинета
  useEffect(() => {
    if (!currentUser) return
    let stopped = false
    const tick = async () => {
      let key = getWorkerSyncKey()
      if (!key) {
        // ключа ещё нет (пользователь не открывал «Финансы») — запрашиваем сами
        key = await requestWorkerSyncKey()
        if (stopped) return
        setWorkerSyncKey(key)
      }
      if (!key) return
      const res = await fetchEntitlement(key)
      if (stopped) return
      if (res?.entitlement && new Date(res.entitlement.until).getTime() > Date.now()) {
        applyEntitlement(currentUser.id, res.entitlement.plan, res.entitlement.until, res.payments)
      }
    }
    void tick()
    const t = setInterval(() => void tick(), 60000)
    return () => { stopped = true; clearInterval(t) }
  }, [currentUser, applyEntitlement])

  // После записи в localStorage перезагружаем страницу: её хуки должны прочитать созданные записи.
  if (!onboardingDone) return <Onboarding onComplete={() => window.location.reload()} />

  return (
    <div className="min-h-dvh flex">
      <div className="bf-atmosphere" aria-hidden />
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar-background p-4 sticky top-0 h-screen">
        <div className="px-2 pt-1 pb-6">
          <Logo />
        </div>
        <NavItems />
      </aside>

      {/* Mobile top bar */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background px-4 h-14">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Меню">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4 !bg-sidebar-background border-sidebar-border">
              <SheetTitle className="sr-only">Навигация</SheetTitle>
              <div className="pb-6 pt-1">
                <Logo />
              </div>
              <NavItems onNavigate={() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))} />
            </SheetContent>
          </Sheet>
          <Logo compact />
        </header>
        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 lg:py-10 max-w-6xl w-full mx-auto">{children}</main>
      </div>
      <VoiceAgent />
    </div>
  )
}

/** Заголовок страницы кабинета с кнопкой «назад». */
export function PageHeader({ title, description, backTo, action }: { title: string; description?: string; backTo?: string; action?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="mb-8">
      {backTo && (
        <button
          type="button"
          onClick={() => navigate(backTo)}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Назад
        </button>
      )}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display font-bold tracking-tight text-xl lg:text-[26px]">{title}</h1>
          {description && <p className="text-muted-foreground mt-2 max-w-2xl leading-relaxed">{description}</p>}
        </div>
        {action}
      </div>
    </div>
  )
}

export function AdminBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
      <ShieldCheck className="w-3.5 h-3.5" /> Админ-панель
    </span>
  )
}
