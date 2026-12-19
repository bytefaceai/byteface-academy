import logoWordmark from '@/assets/logo-wordmark.png'

export function Logo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <img
        src={logoWordmark}
        alt="ByteFace Academy"
        className="h-7 w-auto select-none"
        draggable={false}
      />
    )
  }
  return (
    <img
      src={logoWordmark}
      alt="ByteFace Academy"
      className="h-9 w-auto select-none"
      draggable={false}
    />
  )
}
