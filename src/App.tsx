import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import Snowfall from '@/components/Snowfall'
import { useStore } from '@/store/AppStore'
import type { ReactNode } from 'react'
import LoginPage from '@/pages/LoginPage'
import HomePage from '@/pages/HomePage'
import DirectionsPage from '@/pages/DirectionsPage'
import DirectionPage from '@/pages/DirectionPage'
import LessonPage from '@/pages/LessonPage'
import SubscriptionPage from '@/pages/SubscriptionPage'
import AdminDashboardPage from '@/pages/AdminDashboardPage'
import AdminDirectionsPage from '@/pages/AdminDirectionsPage'
import AdminLessonsPage from '@/pages/AdminLessonsPage'
import AdminLessonEditorPage from '@/pages/AdminLessonEditorPage'
import AdminUsersPage from '@/pages/AdminUsersPage'
import AdminPaymentsPage from '@/pages/AdminPaymentsPage'
import AdminPlansPage from '@/pages/AdminPlansPage'
import TrackerPage from '@/pages/TrackerPage'
import PlannerPage from '@/pages/PlannerPage'
import FinancePage from '@/pages/FinancePage'
import GoalsPage from '@/pages/GoalsPage'
import TodayPage from '@/pages/TodayPage'
import TasksPage from '@/pages/TasksPage'
import PlannerToolsPage from '@/pages/PlannerToolsPage'
import ReviewPage from '@/pages/ReviewPage'
import SettingsPage from '@/pages/SettingsPage'

function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { currentUser } = useStore()
  const location = useLocation()
  if (!currentUser) return <Navigate to="/login" replace state={{ from: location }} />
  if (admin && currentUser.role !== 'admin') return <Navigate to="/directions" replace />
  return <>{children}</>
}

/** При смене маршрута прокручиваем страницу к началу — уроки всегда открываются с верха. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

interface TgWebAppUser { id: number; first_name?: string; last_name?: string; username?: string; photo_url?: string }

function readTgWebApp() {
  const w = window as unknown as {
    Telegram?: { WebApp?: { ready?: () => void; expand?: () => void; initDataUnsafe?: { user?: TgWebAppUser } } }
  }
  return w.Telegram?.WebApp
}

/** Автовход из Telegram Mini App: сайт открыт внутри Telegram кнопкой бота —
 *  Telegram сам передаёт профиль пользователя, без номера телефона и подтверждений.
 *  Bridge иногда подключается чуть позже загрузки страницы — опрашиваем, пока не появится. */
function TelegramAutoLogin() {
  const { currentUser, loginWithTelegram } = useStore()
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      const webapp = readTgWebApp()
      if (webapp) {
        clearInterval(timer)
        webapp.ready?.()
        webapp.expand?.()
        const u = webapp.initDataUnsafe?.user
        if (u && currentUser?.telegramId !== u.id) {
          loginWithTelegram({ id: u.id, first_name: u.first_name ?? '', last_name: u.last_name, username: u.username, photo_url: u.photo_url })
        }
      } else if (++tries > 40) {
        clearInterval(timer) // не в Telegram — демо-вход и кнопка бота
      }
    }, 250)
    return () => clearInterval(timer)
  }, [currentUser, loginWithTelegram])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <TelegramAutoLogin />
      <Snowfall />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
        <Route path="/directions" element={<RequireAuth><DirectionsPage /></RequireAuth>} />
        <Route path="/directions/:id" element={<RequireAuth><DirectionPage /></RequireAuth>} />
        <Route path="/lessons/:id" element={<RequireAuth><LessonPage /></RequireAuth>} />
        <Route path="/subscription" element={<RequireAuth><SubscriptionPage /></RequireAuth>} />
        <Route path="/today" element={<RequireAuth><TodayPage /></RequireAuth>} />
        <Route path="/tasks" element={<RequireAuth><TasksPage /></RequireAuth>} />
        <Route path="/tracker" element={<RequireAuth><TrackerPage /></RequireAuth>} />
        <Route path="/planner" element={<RequireAuth><PlannerPage /></RequireAuth>} />
        <Route path="/planner-tools" element={<RequireAuth><PlannerToolsPage /></RequireAuth>} />
        <Route path="/finance" element={<RequireAuth><FinancePage /></RequireAuth>} />
        <Route path="/goals" element={<RequireAuth><GoalsPage /></RequireAuth>} />
        <Route path="/review" element={<RequireAuth><ReviewPage /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth admin><AdminDashboardPage /></RequireAuth>} />
        <Route path="/admin/directions" element={<RequireAuth admin><AdminDirectionsPage /></RequireAuth>} />
        <Route path="/admin/directions/:id/lessons" element={<RequireAuth admin><AdminLessonsPage /></RequireAuth>} />
        <Route path="/admin/lessons/:id" element={<RequireAuth admin><AdminLessonEditorPage /></RequireAuth>} />
        <Route path="/admin/users" element={<RequireAuth admin><AdminUsersPage /></RequireAuth>} />
        <Route path="/admin/payments" element={<RequireAuth admin><AdminPaymentsPage /></RequireAuth>} />
        <Route path="/admin/plans" element={<RequireAuth admin><AdminPlansPage /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster theme="dark" position="bottom-right" richColors />
    </>
  )
}
