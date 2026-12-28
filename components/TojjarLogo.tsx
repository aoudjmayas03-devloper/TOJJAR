interface TojjarLogoProps {
  variant?: 'default' | 'inverted';
  compact?: boolean;
  showArabic?: boolean;
  className?: string;
}

/**
 * Recreates the official TOJJAR speech-bubble + 3 ascending chart bars logo mark
 * from the attached Cahier des Charges (Page 1), preserving exact proportions and colors.
 */
export function TojjarLogo({
  variant = 'default',
  compact = false,
  showArabic = false,
  className = '',
}: TojjarLogoProps) {
  const isInverted = variant === 'inverted';
  const bubbleFill = isInverted ? '#FFFFFF' : '#0E5B4B';
  const shortBarFill = isInverted ? '#0E5B4B' : '#FFFFFF';
  const tallBarFill = '#F2A832';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Rounded square speech bubble with bottom-left tail */}
        <path
          d="M18 6H46C52.6274 6 58 11.3726 58 18V38C58 44.6274 52.6274 50 46 50H23L11 58.5C9.6 59.4 8 58.4 8 56.7V18C8 11.3726 13.3726 6 18 6Z"
          fill={bubbleFill}
        />
        {/* Left short bar */}
        <rect x="19" y="32" width="7" height="10" rx="2" fill={shortBarFill} />
        {/* Middle medium bar */}
        <rect x="29.5" y="25" width="7" height="17" rx="2" fill={shortBarFill} />
        {/* Right tallest golden amber bar */}
        <rect x="40" y="15" width="7.5" height="27" rx="2" fill={tallBarFill} />
      </svg>
      <span
        className={`font-display font-extrabold tracking-tight text-lg leading-none ${
          isInverted ? 'text-white' : 'text-[#0E5B4B] dark:text-[#EFF3F5]'
        }`}
      >
        TOJJAR
      </span>
      {showArabic && (
        <span
          aria-hidden="true"
          className={`font-display font-bold text-sm leading-none ${
            isInverted ? 'text-white/80' : 'text-[#51606B] dark:text-[#93A4B2]'
          }`}
        >
          التجار
        </span>
      )}
    </span>
  );
}
