import { useBrand, splitName } from './Brand.jsx';

/** Default "PC" monogram in a rounded square. */
export function DefaultMark({ size = 36, className = '' }) {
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

/** The company logo: the one HR uploaded in Settings → Branding, or the default mark. */
export function LogoMark({ size = 36, className = '' }) {
  const { logo } = useBrand();
  if (logo) return <img src={logo} width={size} height={size} alt="" className={`object-contain rounded-[22%] bg-white ${className}`} style={{ width: size, height: size }} />;
  return <DefaultMark size={size} className={className} />;
}

export default function Logo({ size = 36, light = false, className = '' }) {
  const { name } = useBrand();
  const [main, last] = splitName(name);
  return (
    <span className={`inline-flex items-center gap-2.5 min-w-0 ${className}`} aria-label={name}>
      <LogoMark size={size} className={`shrink-0 ${light ? 'ring-1 ring-white/15 rounded-[10px]' : ''}`} />
      <span className={`font-display text-[17px] leading-tight tracking-tight truncate ${light ? 'text-white' : 'text-ink'}`}>
        <span className="font-extrabold">{main}</span>{last && ' '}
        {last && <span className={`font-semibold ${light ? 'text-cobalt-300' : 'text-muted'}`}>{last}</span>}
      </span>
    </span>
  );
}
