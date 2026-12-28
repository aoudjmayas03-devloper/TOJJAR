import { useState } from 'react';
import { sanitizeImageUrl } from '../lib/commerce';
import type { Product } from '../types';

interface GarmentArtProps {
  style: Product['garmentStyle'];
  colorHex: string;
  imageUrl?: string;
  alt: string;
  className?: string;
}

/**
 * Editorial studio garment showcase card. Uses a validated custom imageUrl when provided,
 * falling back cleanly to a bespoke woven-fabric SVG illustration reflecting the selected variant color.
 */
export function GarmentArt({ style, colorHex, imageUrl, alt, className = '' }: GarmentArtProps) {
  const [failed, setFailed] = useState(false);
  const safeUrl = imageUrl ? sanitizeImageUrl(imageUrl) : '';

  if (safeUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#ECEAE2] dark:bg-[#17232E] ${className}`}>
        <img
          src={safeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Compute subtle shade variation for fabric depth.
  const strokeColor = 'rgba(15, 26, 36, 0.22)';
  const highlight = 'rgba(255, 255, 255, 0.14)';

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center bg-[#EFEDE6] dark:bg-[#152029] ${className}`}
      aria-label={alt}
      role="img"
    >
      {/* Subtle studio lighting wash */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.45), transparent 60%), radial-gradient(circle at 80% 85%, rgba(14,91,75,0.08), transparent 55%)',
        }}
      />
      <svg
        viewBox="0 0 200 200"
        className="relative w-3/4 h-3/4 max-w-[168px] max-h-[168px] drop-shadow-[0_14px_22px_rgba(15,26,36,0.16)]"
        fill="none"
      >
        {style === 'overshirt' && (
          <g>
            <path d="M62 42L82 32H118L138 42L166 72L148 92L134 78V166H66V78L52 92L34 72L62 42Z" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M82 32L100 54L118 32" stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M100 54V166" stroke={strokeColor} strokeWidth="2" />
            <rect x="74" y="74" width="18" height="19" rx="2" fill={highlight} stroke={strokeColor} strokeWidth="1.5" />
            <rect x="108" y="74" width="18" height="19" rx="2" fill={highlight} stroke={strokeColor} strokeWidth="1.5" />
            <circle cx="100" cy="74" r="2.2" fill="#F2A832" />
            <circle cx="100" cy="96" r="2.2" fill="#F2A832" />
            <circle cx="100" cy="118" r="2.2" fill="#F2A832" />
            <circle cx="100" cy="140" r="2.2" fill="#F2A832" />
          </g>
        )}
        {style === 'hoodie' && (
          <g>
            <path d="M72 44C72 28 84 20 100 20C116 20 128 28 128 44L142 50L168 88L148 102L134 84V166H66V84L52 102L32 88L58 50L72 44Z" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M72 44C78 58 122 58 128 44" stroke={highlight} strokeWidth="6" strokeLinecap="round" />
            <path d="M90 54V82M110 54V82" stroke="#E8E4DA" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M76 128H124L130 152H70L76 128Z" fill={highlight} stroke={strokeColor} strokeWidth="1.8" strokeLinejoin="round" />
            <rect x="66" y="158" width="68" height="8" rx="2" fill={strokeColor} />
          </g>
        )}
        {style === 'jacket' && (
          <g>
            <path d="M60 40L80 28H120L140 40L168 78L146 98L134 82V168H66V82L54 98L32 78L60 40Z" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M80 28V52L100 44L120 52V28" fill={highlight} stroke={strokeColor} strokeWidth="2" />
            <path d="M100 44V168" stroke="#F2A832" strokeWidth="2.5" />
            <path d="M74 114H92M108 114H126" stroke={strokeColor} strokeWidth="3" strokeLinecap="round" />
            <rect x="74" y="68" width="18" height="22" rx="2" fill={highlight} stroke={strokeColor} strokeWidth="1.5" />
            <rect x="108" y="68" width="18" height="22" rx="2" fill={highlight} stroke={strokeColor} strokeWidth="1.5" />
          </g>
        )}
        {style === 'trousers' && (
          <g>
            <path d="M66 32H134L142 168H108L100 84L92 168H58L66 32Z" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M66 44H134" stroke={strokeColor} strokeWidth="2" />
            <path d="M84 44V74M116 44V74" stroke={highlight} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M100 32V56" stroke={strokeColor} strokeWidth="2" />
            <circle cx="100" cy="38" r="2.5" fill="#F2A832" />
          </g>
        )}
        {style === 'dress' && (
          <g>
            <path d="M82 28H118L124 62L116 86L146 168H54L84 86L76 62L82 28Z" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M86 28C90 48 110 48 114 28" fill="#EFEDE6" stroke={strokeColor} strokeWidth="2" />
            <rect x="78" y="84" width="44" height="7" rx="3" fill="#F2A832" stroke={strokeColor} strokeWidth="1.2" />
            <path d="M100 91V168M86 91L74 168M114 91L126 168" stroke={highlight} strokeWidth="2" />
          </g>
        )}
        {(style === 'bag' || style === 'sneaker' || style === 'accessory') && (
          <g>
            <path d="M64 76C64 42 80 28 100 28C120 28 136 42 136 76" stroke="#4A3A30" strokeWidth="5" strokeLinecap="round" />
            <rect x="44" y="72" width="112" height="88" rx="14" fill={colorHex} stroke={strokeColor} strokeWidth="2.5" />
            <path d="M44 96C44 82 54 72 68 72H132C146 72 156 82 156 96V110L100 124L44 110V96Z" fill={highlight} stroke={strokeColor} strokeWidth="2" />
            <rect x="92" y="114" width="16" height="18" rx="3" fill="#F2A832" stroke={strokeColor} strokeWidth="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
}
