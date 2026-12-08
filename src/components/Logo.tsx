// Agrimind brand mark: abstract geometric interpretation of terraced agricultural
// fields converging on an intelligence node. No leaves, brains, suns or circuitry.
export function LogoMark({ className = '', size = 32 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} role="img" aria-label="Agrimind logo" fill="none">
      {/* field contours */}
      <path d="M4 36c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 28c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.72" />
      <path d="M4 20c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.48" />
      {/* intelligence connector + node */}
      <path d="M30 13.5 33.5 10" stroke="var(--color-accent, #B07C3E)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="35" cy="8.5" r="3.2" fill="var(--color-accent, #B07C3E)" />
    </svg>
  );
}

export function Logo({ className = '', wordmark = true }: { className?: string; wordmark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={30} className="text-[var(--color-forest,#14331F)]" />
      {wordmark ? <span className="logo-wordmark">Agrimind</span> : null}
    </span>
  );
}
