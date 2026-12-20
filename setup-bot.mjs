// Первичная настройка бота: имя, описание, аватар, меню-кнопка с мини-аппом.
// Токен — в config.local.mjs (не коммитится). Запуск: node setup-bot.mjs
import { BOT_TOKEN } from './config.local.mjs'
import { readFileSync } from 'fs'

const api = (method, body) =>
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json())

const steps = [
  ['setMyName', { name: 'ByteFace Academy' }],
  ['setMyDescription', {
    description: [
      'Официальный бот ByteFace Academy — онлайн-школы нейросетей и AI-инструментов.',
      '',
      '🔐 Вход на платформу без пароля — по вашему аккаунту Telegram: один клик и вы в личном кабинете.',
      '',
      '💸 Личные финансы в чате: напишите «500 еда» — расход сам попадёт в кабинет. Доходы — так же просто.',
      '',
      '📚 Платформа: https://bytefaceai.github.io/byteface-academy/',
    ].join('\n'),
  }],
  ['setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: '🎓 Академия',
      web_app: { url: 'https://bytefaceai.github.io/byteface-academy/?v=8' },
    },
  }],
]

for (const [method, body] of steps) {
  const r = await api(method, body)
  console.log(method, r.ok ? 'OK' : JSON.stringify(r))
}

// Аватар (если лежит рядом avatar.png)
try {
  const img = readFileSync('avatar.png')
  const fd = new FormData()
  fd.append('photo', new Blob([img], { type: 'image/png' }), 'avatar.png')
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyProfilePhotos`, { method: 'POST', body: fd }).then((x) => x.json())
  console.log('setMyProfilePhotos', r.ok ? 'OK' : JSON.stringify(r))
} catch { console.log('avatar.png не найден — аватар не менялся') }
