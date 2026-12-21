import { useEffect, useRef, useState } from 'react'

/** Состояние localStorage с синхронизацией между хуками и вкладками. */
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
  const valueRef = useRef(value)
  valueRef.current = value

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      window.dispatchEvent(new CustomEvent('bfa-local-state', { detail: { key, value } }))
    } catch {
      /* квота — не критично; большие вложения можно удалить */
    }
  }, [key, value])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || e.newValue == null) return
      try {
        const next = JSON.parse(e.newValue) as T
        if (JSON.stringify(next) !== JSON.stringify(valueRef.current)) setValue(next)
      } catch { /* ignore */ }
    }
    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; value: T }>).detail
      if (detail?.key !== key) return
      if (JSON.stringify(detail.value) !== JSON.stringify(valueRef.current)) setValue(detail.value)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('bfa-local-state', onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('bfa-local-state', onLocal)
    }
  }, [key])

  return [value, setValue] as const
}
