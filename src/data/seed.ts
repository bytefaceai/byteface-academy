import type { AppState, Block, Direction, Lesson, Payment, Plan, User } from '@/types'
import coverBinary from '@/assets/covers/cover-binary.jpg'
import coverFinancial from '@/assets/covers/cover-financial.jpg'
import coverAiOfmAuto from '@/assets/covers/cover-ai-ofm-auto.jpg'
import coverAiOfmCreator from '@/assets/covers/cover-ai-ofm-creator.jpg'
import coverAiOfmMgmt from '@/assets/covers/cover-ai-ofm-mgmt.jpg'

export const PLANS: Plan[] = [
  { code: 'lite', name: 'Lite', price: 1000, periodDays: 30, selfBuy: true },
  { code: 'pro', name: 'Pro', price: 10000, periodDays: 30, selfBuy: false },
]

export const PRO_PASS_THRESHOLD = 0.9

const day = 24 * 60 * 60 * 1000
export const now = () => Date.now()
export const iso = (t: number) => new Date(t).toISOString()

// ---------- Палитра обложек (приглушённые, без неона) ----------
export const COVER_PALETTE = [
  { bg: '#22303C', fg: '#8FA6B8', accent: '#C8925A' },
  { bg: '#2A2E38', fg: '#9BA3B4', accent: '#7FA88F' },
  { bg: '#332B28', fg: '#B09A8A', accent: '#C8A24B' },
  { bg: '#26332C', fg: '#93AC9C', accent: '#C8925A' },
  { bg: '#2E2A38', fg: '#A39CB8', accent: '#8FA6B8' },
  { bg: '#37302A', fg: '#B5A48E', accent: '#A2705E' },
  { bg: '#24333A', fg: '#8FAAB5', accent: '#C8A24B' },
  { bg: '#31352B', fg: '#A8B094', accent: '#C8925A' },
  { bg: '#342A31', fg: '#B498A6', accent: '#8FA6B8' },
  { bg: '#2B2F36', fg: '#9CA8B5', accent: '#7FA88F' },
]

let seq = 0
const uid = (p: string) => `${p}_${(++seq).toString(36)}${Math.random().toString(36).slice(2, 8)}`

const DIRECTIONS_SEED: { title: string; description: string; coverImage?: string }[] = [
  {
    title: 'Бинарные опционы: с нуля до профита',
    description: 'Стратегии, риск-менеджмент и практика на живых графиках. Без воды — только то, что реально работает.',
    coverImage: coverBinary,
  },
  {
    title: 'Финансовая грамотность',
    description: 'Разбираемся в инвестициях и криптовалютах: как сохранять и приумножать деньги без иллюзий.',
    coverImage: coverFinancial,
  },
  {
    title: 'AI OFM: заработок на автопилоте',
    description: 'Пошаговая система запуска автоматизированных онлайн-моделей — от первого дохода до масштабирования.',
    coverImage: coverAiOfmAuto,
  },
  {
    title: 'AI OFM: creator economy',
    description: 'Новая эпоха креаторской экономики: AI-модели, контент и запуск собственной «империи».',
    coverImage: coverAiOfmCreator,
  },
  {
    title: 'Менеджмент AI OFM',
    description: 'Управляем AI-моделями как бизнесом: платформа, метрики, команда и рост дохода.',
    coverImage: coverAiOfmMgmt,
  },
  {
    title: 'Копирайтинг, который продаёт',
    description: 'Тексты для соцсетей, лендингов и рассылок: от цепляющего заголовка до призыва к действию.',
  },
  {
    title: 'Проекты без хаоса',
    description: 'Дедлайны, спринты и команда: как доводить начатое до результата без бессонных ночей.',
  },
  {
    title: 'Цифровая безопасность и анонимность',
    description: 'Пароли, шифрование, приватность: защищаем деньги и данные в сети.',
  },
  {
    title: 'Продукт и пользователь',
    description: 'Как понять, что людям правда нужно, и собрать продукт, за который платят.',
  },
  {
    title: 'Автоматизация рутины',
    description: 'Боты и скрипты, которые работают за вас, пока вы занимаетесь главным.',
  },
]

const LESSON_WORDS = ['Введение', 'Базовые понятия', 'Практика', 'Разбор ошибок', 'Инструменты', 'Итоги и следующие шаги']

const TEXT_STUB = (lesson: string, topic: string) =>
  `В этом блоке размещается учебный текст урока «${lesson}» по теме «${topic}». ` +
  `Здесь администратор размещает объяснения, примеры и пошаговые инструкции через редактор контента. ` +
  `Текст поддерживает заголовки, списки и выделение. Это демонстрационное наполнение: методология и материалы заказчик добавляет самостоятельно.`

function buildSeed(): AppState {
  seq = 0
  const t = now()

  // --- Пользователи ---
  const student: User = {
    id: 'u_student',
    telegramId: 1045218990,
    name: 'Демо Ученик',
    username: 'demo_student',
    role: 'student',
    registeredAt: iso(t - 40 * day),
    lastLoginAt: iso(t - 2 * 3600 * 1000),
  }
  const admin: User = {
    id: 'u_admin',
    telegramId: 99012345,
    name: 'Администратор',
    username: 'byteface_admin',
    role: 'admin',
    registeredAt: iso(t - 300 * day),
    lastLoginAt: iso(t - 26 * 60 * 1000),
  }
  const extraNames: Array<[string, string, number]> = [
    ['Марина Ковалёва', 'marina_k', 512000111],
    ['Тимур Алиев', 'timur_a', 512000222],
    ['Ольга Смирнова', 'olga_s', 512000333],
    ['Иван Петров', 'ivan_p', 512000444],
    ['Елена Волкова', 'elena_v', 512000555],
    ['Дмитрий Орлов', 'dm_orlov', 512000666],
    ['Анна Захарова', 'anna_z', 512000777],
    ['Сергей Морозов', 'serg_m', 512000888],
  ]
  const users: User[] = [student, admin]
  extraNames.forEach(([name, username, tg], i) => {
    users.push({
      id: `u_extra_${i}`,
      telegramId: tg,
      name,
      username,
      role: 'student',
      registeredAt: iso(t - (210 - i * 19) * day),
      lastLoginAt: iso(t - (i + 1) * 31 * 60 * 1000),
    })
  })

  // --- Направления и уроки ---
  const directions: Direction[] = []
  const lessons: Lesson[] = []
  const blocks: Block[] = []
  const lessonCount = [5, 4, 6, 5, 4, 5, 4, 6, 5, 4]

  for (let d = 0; d < 10; d++) {
    const dirId = uid('dir')
    const seed = DIRECTIONS_SEED[d]
    directions.push({
      id: dirId,
      title: seed.title,
      description: seed.description,
      cover: d,
      coverImage: seed.coverImage,
      order: d + 1,
      status: 'published',
    })
    const n = lessonCount[d]
    for (let l = 0; l < n; l++) {
      const lessonId = uid('les')
      const title = `Урок ${l + 1}. ${LESSON_WORDS[l % LESSON_WORDS.length]}`
      lessons.push({
        id: lessonId,
        directionId: dirId,
        title,
        order: l + 1,
        status: 'published',
      })
      // набор блоков: текст + видео + (изображение) + (текст) + файл
      const add = (type: Block['type'], order: number, payload: Block['payload']) =>
        blocks.push({ id: uid('blk'), lessonId, type, order, payload })

      add('text', 1, { heading: 'О чём урок', text: TEXT_STUB(title, DIRECTIONS_SEED[d].title) })
      add('video', 2, { heading: 'Видеоурок', durationSec: 150 + ((d * 7 + l * 13) % 8) * 45 })
      if ((d + l) % 2 === 0) add('image', 3, { heading: 'Схема и пример' })
      if ((d + l) % 3 === 0) add('text', 4, { heading: 'Конспект', text: TEXT_STUB(title + ' — конспект', DIRECTIONS_SEED[d].title) })
      add('file', (d + l) % 2 === 0 ? ((d + l) % 3 === 0 ? 5 : 4) : 3, {
        heading: 'Материалы к уроку',
        fileName: `napravlenie-${d + 1}_urok-${l + 1}_materialy.txt`,
        note: 'Конспект и ссылки из урока одним файлом.',
      })
    }
  }

  // --- Подписки ---
  const subscriptions: AppState['subscriptions'] = {
    [student.id]: { userId: student.id, plan: 'lite', status: 'active', startedAt: iso(t - 12 * day), endsAt: iso(t + 18 * day), source: 'payment' },
  }
  // у части seeded-пользователей — активные или истекшие подписки
  users.slice(2).forEach((u, i) => {
    if (i % 3 === 2) return // без подписки
    const active = i % 3 !== 1
    const startOff = active ? 5 + i * 2 : 90 + i * 5
    subscriptions[u.id] = {
      userId: u.id,
      plan: 'lite',
      status: active ? 'active' : 'expired',
      startedAt: iso(t - startOff * day),
      endsAt: iso(t + (active ? (25 - i) : -startOff + 30) * day),
      source: 'payment',
    }
  })

  // --- Платежи ---
  const payments: Payment[] = []
  let pSeq = 4102
  const pay = (userId: string, createdAt: number, status: Payment['status'], amount = 1000) => {
    payments.push({
      id: uid('pay'),
      userId,
      plan: 'lite',
      amount: status === 'succeeded' ? amount : 0,
      status,
      providerId: `cl_${(pSeq++).toString(36)}${Math.floor(Math.random() * 46656).toString(36).padStart(3, '0')}`,
      createdAt: iso(createdAt),
    })
  }
  users.slice(0, 2).concat(users.slice(2, 8)).forEach((u, i) => {
    const reg = new Date(u.registeredAt).getTime()
    if (u.id === student.id) {
      pay(u.id, reg + 3600_000, 'succeeded')
      pay(u.id, t - 12 * day, 'succeeded')
    } else if (subscriptions[u.id]) {
      pay(u.id, reg + 2 * 3600_000, 'succeeded')
      if (i % 4 === 0) pay(u.id, t - (i + 3) * day, 'failed')
      if (subscriptions[u.id].status === 'active') pay(u.id, t - (i + 2) * 6 * day, 'succeeded')
    }
  })
  payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  // --- Прогресс демо-ученика: направление 1 пройдено на ~60% ---
  const progress: AppState['progress'] = {}
  const sp: AppState['progress'][string] = { lessons: {}, videos: {}, opened: {} }
  const dir1 = directions[0]
  const dir1Lessons = lessons.filter((l) => l.directionId === dir1.id)
  dir1Lessons.forEach((lesson, li) => {
    const lb = blocks.filter((b) => b.lessonId === lesson.id).sort((a, b) => a.order - b.order)
    const videos = lb.filter((b) => b.type === 'video')
    const others = lb.filter((b) => b.type !== 'video')
    const completed = li < 3 // первые 3 урока пройдены
    videos.forEach((v) => {
      const dur = v.payload.durationSec ?? 300
      sp.videos[v.id] = completed
        ? { positionSec: dur, watchedSec: Math.round(dur * 0.97), passed: true }
        : li === 3
          ? { positionSec: Math.round(dur * 0.42), watchedSec: Math.round(dur * 0.42), passed: false }
          : { positionSec: 0, watchedSec: 0, passed: false }
    })
    if (completed) others.forEach((b) => (sp.opened[b.id] = true))
    if (li === 3) others.slice(0, 1).forEach((b) => (sp.opened[b.id] = true))
    if (completed) sp.lessons[lesson.id] = { status: 'completed', completedAt: iso(t - (20 - li * 4) * day) }
    else if (li === 3) sp.lessons[lesson.id] = { status: 'in_progress' }
  })
  progress[student.id] = sp

  return { users, directions, lessons, blocks, payments, subscriptions, progress }
}

export const SEED = buildSeed()

export function coverSvg(dir: Direction): string {
  const p = COVER_PALETTE[dir.cover % COVER_PALETTE.length]
  const n = dir.order
  const variant = n % 4
  let art = ''
  if (variant === 1) {
    // концентрические кольца из угла
    const rings = Array.from({ length: 6 }, (_, i) => {
      const r = 18 + i * 17
      return `<circle cx="${n % 2 === 0 ? -8 : 208}" cy="${n % 3 === 0 ? 128 : -6}" r="${r}" fill="none" stroke="${i === 2 ? p.accent : p.fg}" stroke-width="${i === 2 ? 5 : 2}" opacity="${i === 2 ? 0.85 : 0.28}"/>`
    }).join('')
    const dot = `<circle cx="${150 - (n * 13) % 70}" cy="${30 + (n * 17) % 55}" r="9" fill="${p.accent}" opacity="0.9"/>`
    art = rings + dot
  } else if (variant === 2) {
    // волновые слои
    const waves = Array.from({ length: 5 }, (_, i) => {
      const y = 22 + i * 20
      const a = 8 + ((n * 7 + i * 5) % 10)
      return `<path d="M0 ${y} Q 50 ${y - a} 100 ${y} T 200 ${y}" fill="none" stroke="${i === 3 ? p.accent : p.fg}" stroke-width="${i === 3 ? 4 : 2}" opacity="${i === 3 ? 0.85 : 0.3}"/>`
    }).join('')
    art = waves
  } else if (variant === 3) {
    // точечное поле + крупный круг
    const dots = Array.from({ length: 40 }, (_, i) => {
      const x = 12 + (i % 8) * 24
      const y = 14 + Math.floor(i / 8) * 22
      const on = (i * 7 + n * 3) % 5 !== 0
      return `<circle cx="${x}" cy="${y}" r="2.2" fill="${p.fg}" opacity="${on ? 0.4 : 0.12}"/>`
    }).join('')
    const big = `<circle cx="${60 + (n * 23) % 90}" cy="${52 + (n * 11) % 30}" r="26" fill="${p.accent}" opacity="0.85"/><circle cx="${60 + (n * 23) % 90}" cy="${52 + (n * 11) % 30}" r="36" fill="none" stroke="${p.fg}" stroke-width="1.5" opacity="0.35"/>`
    art = dots + big
  } else {
    // диагональные штрихи и дуга
    const lines = Array.from({ length: 9 }, (_, i) => {
      const x = -30 + i * 28
      return `<line x1="${x}" y1="130" x2="${x + 46}" y2="-10" stroke="${p.fg}" stroke-width="2" opacity="0.22"/>`
    }).join('')
    const arc = `<path d="M 20 110 A 80 80 0 0 1 190 40" fill="none" stroke="${p.accent}" stroke-width="5" opacity="0.85" stroke-linecap="round"/>`
    const node = `<circle cx="20" cy="110" r="6" fill="${p.accent}"/><circle cx="190" cy="40" r="4" fill="${p.fg}" opacity="0.6"/>`
    art = lines + arc + node
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120">` +
    `<rect width="200" height="120" fill="${p.bg}"/>${art}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/** Обложка направления: фирменная картинка, если задана, иначе SVG-заглушка по палитре. */
export function directionCover(dir: Direction): string {
  return dir.coverImage || coverSvg(dir)
}

export function lessonImageSvg(_lessonTitle: string, seedNum: number): string {
  const p = COVER_PALETTE[seedNum % COVER_PALETTE.length]
  const bars = Array.from({ length: 7 }, (_, i) => {
    const h = 14 + ((seedNum * 13 + i * 17) % 52)
    return `<rect x="${18 + i * 24}" y="${100 - h}" width="14" height="${h}" rx="3" fill="${i === 3 ? p.accent : p.fg}" opacity="${i === 3 ? 0.95 : 0.4}"/>`
  }).join('')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 130">` +
    `<rect width="220" height="130" fill="${p.bg}"/>${bars}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export const formatDate = (isoStr: string) =>
  new Date(isoStr).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })

export const formatDateTime = (isoStr: string) =>
  new Date(isoStr).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const formatMoney = (n: number) => `${n.toLocaleString('ru-RU')} ₽`

export const formatDuration = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}
