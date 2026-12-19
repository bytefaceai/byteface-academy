import logoWordmark from '@/assets/logo-wordmark.png'

export function Logo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <img
        src={logoWordmark}
        alt="ByteFace Academy"
        className="h-8 w-auto select-none"
        draggable={false}
      />
    )
  }
  return (
    <img
      src={logoWordmark}
      alt="ByteFace Academy"
      className="h-14 w-auto mx-auto select-none"
      draggable={false}
    />
  )
}
