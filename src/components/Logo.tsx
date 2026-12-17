// The OpeningPrep logo: a green queen and the name, with "Prep" in green.
export function QueenIcon({ size = '1em', color = 'var(--accent)' }: { size?: string; color?: string }) {
  const tips: [number, number][] = [[10, 30], [30, 20], [50, 14], [70, 20], [90, 30]]
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="queen-icon">
      {tips.map(([x, y]) => <circle key={x} cx={x} cy={y - 6} r="6" fill={color} />)}
      <path d="M10 30 L24 62 L30 20 L42 58 L50 14 L58 58 L70 20 L76 62 L90 30 L82 78 L18 78 Z" fill={color} />
      <rect x="16" y="81" width="68" height="7" rx="2" fill={color} />
      <rect x="10" y="90" width="80" height="10" rx="3" fill={color} />
    </svg>
  )
}

export default function Logo() {
  return (
    <span className="logo-mark">
      <QueenIcon size="1.05em" />
      <span className="logo-word">Opening<span className="logo-prep">Prep</span></span>
    </span>
  )
}
