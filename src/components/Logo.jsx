/** "PC" monogram in a rounded square + "Perpetual Capital HRMS" wordmark. */
export function LogoMark({ size = 36, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="116" fill="#15233F" />
      <g transform="translate(256 256) scale(0.74) translate(-286 -256)" fill="none" strokeWidth="40">
        <path d="M103 362 V170 H190 a52 52 0 0 1 0 104 H103" stroke="#FFFFFF" strokeLinejoin="round" />
        <path d="M444.8 195.2 A86 86 0 1 0 444.8 316.8" stroke="#8FB0F7" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export default function Logo({ size = 36, light = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label="Perpetual Capital HRMS">
      <LogoMark size={size} className={light ? 'ring-1 ring-white/15 rounded-[10px]' : ''} />
      <span className={`font-display text-[17px] leading-none tracking-tight whitespace-nowrap ${light ? 'text-white' : 'text-ink'}`}>
        <span className="font-extrabold">Perpetual Capital</span>{' '}
        <span className={`font-semibold ${light ? 'text-cobalt-300' : 'text-muted'}`}>HRMS</span>
      </span>
    </span>
  );
}
