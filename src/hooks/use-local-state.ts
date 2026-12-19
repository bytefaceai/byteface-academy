import { useEffect, useState } from 'react'

/** Состояние, автоматически сохраняющееся в localStorage. */
export function useLocalState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw) return JSON.parse(raw) as T
    } catch {
      /* повреждённые данные — начинаем с начала */
    }
    return initial
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* квота — не критично */
    }
  }, [key, value])

  return [value, setValue] as const
}
