// Офлайн-распознавание речи на Vosk (WebAssembly, модель small-ru, Apache-2.0).
// Модель скачивается один раз (~45 МБ), дальше работает без сети.

let modelPromise: Promise<unknown> | null = null

export function loadVoskModel(): Promise<unknown> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const { createModel } = await import('vosk-browser')
      const url = `${import.meta.env.BASE_URL}models/vosk-model-small-ru.tar.gz`
      return await createModel(url, 0)
    })()
    // при сбое даём повторную попытку при следующем вызове
    modelPromise.catch(() => {
      modelPromise = null
    })
  }
  return modelPromise
}

export interface VoskSession {
  /** Останавливает запись и возвращает весь распознанный текст. */
  stop: () => Promise<string>
  /** Прерывает запись без возврата текста. */
  cancel: () => void
}

export async function startVoskSession(onPartial: (text: string) => void): Promise<VoskSession> {
  const model: any = await loadVoskModel()
  const recognizer = new model.KaldiRecognizer(16000)

  const mediaStream = await navigator.mediaDevices.getUserMedia({
    video: false,
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  })
  const audioContext = new AudioContext()
  const source = audioContext.createMediaStreamSource(mediaStream)
  // ScriptProcessor устарел, но это то, что официально поддерживает демо vosk-browser
  const node = audioContext.createScriptProcessor(4096, 1, 1)
  source.connect(node)
  node.connect(audioContext.destination) // без подключения к destination обработка не крутится в некоторых браузерах

  const finals: string[] = []
  let lastPartial = ''
  recognizer.on('result', (m: any) => {
    const t = String(m?.result?.text ?? '').trim()
    if (t) finals.push(t)
  })
  recognizer.on('partialresult', (m: any) => {
    lastPartial = String(m?.result?.partial ?? '').trim()
    onPartial(lastPartial)
  })
  node.onaudioprocess = (ev: AudioProcessingEvent) => {
    try {
      recognizer.acceptWaveform(ev.inputBuffer)
    } catch {
      /* пропускаем битый чанк */
    }
  }

  let finished = false
  const cleanup = () => {
    node.onaudioprocess = null
    try { node.disconnect() } catch { /* ignore */ }
    try { source.disconnect() } catch { /* ignore */ }
    try { mediaStream.getTracks().forEach((t) => t.stop()) } catch { /* ignore */ }
    void audioContext.close().catch(() => {})
    try { recognizer.remove() } catch { /* ignore */ }
  }

  return {
    stop: () =>
      new Promise<string>((resolve) => {
        if (finished) {
          resolve(finals.join(' ').trim() || lastPartial)
          return
        }
        finished = true
        const finish = () => {
          clearTimeout(timer)
          cleanup()
          resolve(finals.join(' ').trim() || lastPartial)
        }
        const timer = setTimeout(finish, 2000)
        recognizer.on('result', () => {
          // финальный результат после retrieveFinalResult — забираем с небольшой задержкой
          setTimeout(finish, 250)
        })
        try {
          recognizer.retrieveFinalResult()
        } catch {
          finish()
        }
      }),
    cancel: () => {
      if (finished) return
      finished = true
      cleanup()
    },
  }
}
