import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { Check, MonitorSmartphone, Send, TrendingUp } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useStore, type TelegramProfile } from '@/store/AppStore'

const LITE_FEATURES = ['Все 10 направлений сразу после оплаты', 'Видеоуроки с сохранением прогресса', 'Тексты, изображения и файлы', '1 000 ₽ в месяц · отмена в любой момент']

/** Имя бота: если задано — вход ведёт через бота (Telegram Mini App, без номера телефона). */
const TG_BOT_NAME: string = import.meta.env.VITE_TELEGRAM_BOT_NAME || ''
const BUILD = '2026-12-20.5'

type TgDiag =
  | { state: 'pending' }
  | { state: 'no' }
  | { state: 'bridge'; userId?: number; name?: string }

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramProfile) => void
  }
}

export default function LoginPage() {
  const { state, currentUser, login, loginWithTelegram } = useStore()
  const [diag, setDiag] = useState<TgDiag>({ state: 'pending' })
  const widgetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let tries = 0
    const t = setInterval(() => {
      const w = window as unknown as {
        Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id: number; first_name?: string; last_name?: string; username?: string; photo_url?: string } } } }
      }
      const webapp = w.Telegram?.WebApp
      if (webapp) {
        clearInterval(t)
        const u = webapp.initDataUnsafe?.user
        setDiag({ state: 'bridge', userId: u?.id, name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : undefined })
      } else if (++tries > 30) {
        clearInterval(t)
        setDiag((v) => (v.state === 'pending' ? { state: 'no' } : v))
      }
    }, 300)
    return () => clearInterval(t)
  }, [])

  // Запасной вход: если Mini App не открылся (браузер без bridge) — показываем
  // официальный виджет Telegram прямо на странице, чтобы клиент не застрял.
  useEffect(() => {
    if (!TG_BOT_NAME || diag.state !== 'no' || !widgetRef.current) return
    window.onTelegramAuth = (user) => {
      localStorage.setItem('bfa-auth-verified', '0')
      loginWithTelegram(user)
    }
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', TG_BOT_NAME)
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-onauth', 'onTelegramAuth(user)')
    widgetRef.current.appendChild(script)
    return () => {
      window.onTelegramAuth = undefined
      widgetRef.current?.replaceChildren()
    }
  }, [diag.state, loginWithTelegram])

  if (currentUser) return <Navigate to="/directions" replace />

  const demoProfiles = state.users.filter((u) => u.id === 'u_student' || u.id === 'u_admin')

  return (
    <div className="min-h-dvh grid lg:grid-cols-2">
      <div className="bf-atmosphere" aria-hidden />
      {/* Брендовая панель */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-border bg-sidebar-background/60 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.35] pointer-events-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(115deg, transparent 0 34px, hsl(220 14% 70% / 0.05) 34px 36px)',
          }}
          aria-hidden
        />
        <div className="absolute top-24 right-16 w-40 h-40 rounded-full border border-primary/20 pointer-events-none" aria-hidden />
        <div className="absolute top-32 right-28 w-40 h-40 rounded-full border border-border pointer-events-none" aria-hidden />
        <div
          className="absolute -top-32 -right-32 w-[28rem] h-[28rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, hsl(0 0% 100% / 0.09), transparent 65%)' }}
          aria-hidden
        />
        <div
          className="absolute -bottom-40 -left-24 w-[26rem] h-[26rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, hsl(200 60% 55% / 0.12), transparent 65%)' }}
          aria-hidden
        />
        <div className="relative flex justify-center"><Logo /></div>
        <div className="max-w-lg space-y-8 relative">
          <div className="bf-eyebrow">Обучающая платформа</div>
          <h1 className="font-display font-bold text-[34px] leading-[1.25] tracking-tight">
            Учитесь в своём темпе — от новичка до{' '}
            <span className="bf-text-gradient">уверенного пользователя</span>
          </h1>
          <p className="text-muted-foreground text-lg leading-relaxed">
            Направления, уроки и автоматическое сохранение прогресса.
            Видео продолжается с того места, где вы остановились, — на любом устройстве.
          </p>
          <div className="flex gap-3 flex-wrap">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-4 py-2 text-sm">
              <MonitorSmartphone className="w-4 h-4 text-primary" /> Телефон и компьютер
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-4 py-2 text-sm">
              <TrendingUp className="w-4 h-4 text-primary" /> Прогресс до 90% просмотра
            </span>
          </div>
          <div className="bf-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="font-display font-bold text-xl">Lite</span>
              <span className="text-sm text-muted-foreground">подписка</span>
            </div>
            <div className="font-display font-bold text-3xl">
              <span className="bf-text-gradient">1 000 ₽</span>{' '}
              <span className="text-base font-medium text-muted-foreground font-sans">/ месяц</span>
            </div>
            <ul className="space-y-2.5">
              {LITE_FEATURES.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm text-foreground/90">
                  <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" /> {f}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-xs text-muted-foreground relative">© ByteFace Academy · интерфейс на русском языке</p>
      </div>

      {/* Форма входа */}
      <div className="flex items-center justify-center p-6 relative">
        <div
          className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[26rem] h-[26rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, hsl(0 0% 100% / 0.07), transparent 65%)' }}
          aria-hidden
        />
        <div className="w-full max-w-sm space-y-6 relative">
          <div className="lg:hidden"><Logo /></div>
          <div className="bf-glass rounded-2xl p-7 space-y-6">
          <div className="space-y-2">
            <div className="bf-eyebrow">Личный кабинет</div>
            <h2 className="font-display font-bold text-2xl tracking-tight">Вход</h2>
            <p className="text-muted-foreground">Войдите через Telegram, чтобы продолжить обучение</p>
          </div>

          {TG_BOT_NAME ? (
            <div className="space-y-3">
              <a
                href="https://t.me/Bytefacegg_bot"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2.5 w-full h-12 rounded-xl text-base font-semibold text-white bg-gradient-to-r from-[#2AABEE] to-[#1D8FD1] hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_8px_30px_-10px] shadow-[#2AABEE]/50"
              >
                <Send className="w-5 h-5" /> Войти через Telegram
              </a>
              <p className="text-xs text-muted-foreground text-center leading-relaxed">
                Откроется бот @Bytefacegg_bot — нажмите в нём «🎓 Открыть академию».
                Вход произойдёт автоматически: без номера телефона и пароля,
                имя и фото подтянутся из вашего профиля.
              </p>
              <p className="text-[11px] text-center leading-relaxed" data-testid="tg-diagnostic">
                {diag.state === 'bridge' && diag.userId && (
                  <span className="text-emerald-400">
                    ✅ Telegram подключён, профиль получен: {diag.name || 'без имени'} (id {diag.userId})
                    {!currentUser && ' — выполняю вход…'}
                  </span>
                )}
                {diag.state === 'bridge' && !diag.userId && (
                  <span className="text-amber-400">
                    ⚠️ Telegram подключён, но профиль не передан (нет id). Откройте академию именно кнопкой бота,
                    а не ссылкой; если не поможет — обновите Telegram.
                  </span>
                )}
                {diag.state === 'error' && <span className="text-red-400">❌ Ошибка входа: {diag.message}</span>}
                {diag.state === 'no' && (
                  <span className="text-amber-400">
                    ⚠️ Сайт открылся вне Telegram (в обычном браузере), поэтому автовхода нет.
                    Обновите Telegram; на Windows установите WebView2 Runtime.
                  </span>
                )}
                {diag.state === 'pending' && <span className="text-muted-foreground">Проверяем подключение Telegram… (сборка {BUILD})</span>}
              </p>
              {diag.state === 'no' && (
                <div className="space-y-2.5 pt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground text-center leading-relaxed">
                    Telegram не открыл приложение внутри себя (устаревшая версия или веб-версия).
                    Войдите прямо здесь — подтвердите вход в Telegram:
                  </p>
                  <div ref={widgetRef} className="flex justify-center [&>iframe]:!w-full [&>iframe]:max-w-[340px]" />
                </div>
              )}
              <Dialog>
                <DialogTrigger asChild>
                  <button type="button" className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                    Демо-вход без Telegram (для презентации)
                  </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>Выбор демо-профиля</DialogTitle>
                    <DialogDescription>
                      Резервный вход для демонстрации, пока не настроен бот или нет аккаунта Telegram.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 pt-2">
                    {demoProfiles.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => login(u.id)}
                        className="bf-card bf-card-hover p-4 flex items-center gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold font-display">
                          {u.name.slice(0, 1)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold">{u.name}</div>
                          <div className="text-sm text-muted-foreground">@{u.username}</div>
                        </div>
                        <span className="text-xs font-medium rounded-full border border-border px-2.5 py-1 text-muted-foreground">
                          {u.role === 'admin' ? 'Администратор' : 'Ученик'}
                        </span>
                      </button>
                    ))}
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          ) : (
            <Dialog>
              <DialogTrigger asChild>
                <Button size="lg" className="w-full text-base h-12 shadow-[0_8px_30px_-10px] shadow-primary/50">
                  <Send className="w-5 h-5" /> Войти через Telegram
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Выбор демо-профиля</DialogTitle>
                  <DialogDescription>
                    В продакшене здесь работает Telegram Login Widget (схема авторизации согласуется с заказчиком).
                    Для демонстрации выберите профиль:
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 pt-2">
                  {demoProfiles.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => login(u.id)}
                      className="bf-card bf-card-hover p-4 flex items-center gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold font-display">
                        {u.name.slice(0, 1)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold">{u.name}</div>
                        <div className="text-sm text-muted-foreground">@{u.username}</div>
                      </div>
                      <span className="text-xs font-medium rounded-full border border-border px-2.5 py-1 text-muted-foreground">
                        {u.role === 'admin' ? 'Администратор' : 'Ученик'}
                      </span>
                    </button>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
          )}

          <p className="text-xs text-muted-foreground text-center">
            Продолжая, вы соглашаетесь с условиями оферты и политикой конфиденциальности.
          </p>
          </div>
        </div>
      </div>
    </div>
  )
}
