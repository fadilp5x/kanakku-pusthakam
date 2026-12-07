import React from 'react';
import { motion } from 'motion/react';

interface KanakpustakamLogoProps {
  size?: number;
  animateFill?: boolean;
  className?: string;
}

/**
 * Custom Kanakpustakam emblem:
 * A modern calculator displaying Malayalam "കണക്ക്" (Kanakk) with a pencil beside it.
 * When `animateFill` is true (used in the 3-second opening splash), emerald & royal-blue
 * fluid waves rise smoothly from bottom to top filling the calculator screen edge-to-edge
 * while the pencil settles into a gentle writing tilt.
 */
export const KanakpustakamLogo: React.FC<KanakpustakamLogoProps> = ({
  size = 44,
  animateFill = false,
  className = '',
}) => {
  const clipId = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Kanakpustakam logo"
    >
      <defs>
        <linearGradient id={`bg_${clipId}`} x1="0" y1="0" x2="220" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={`fluid_${clipId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id={`fluidBack_${clipId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={`pencil_${clipId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <clipPath id={`calcClip_${clipId}`}>
          <rect x="28" y="28" width="136" height="164" rx="24" />
        </clipPath>
        <clipPath id={`screenClip_${clipId}`}>
          <rect x="42" y="42" width="108" height="48" rx="12" />
        </clipPath>
      </defs>

      {/* Outer Rounded Royal Blue Tile */}
      <rect width="220" height="220" rx="52" fill={`url(#bg_${clipId})`} />
      <circle cx="58" cy="48" r="68" fill="#FFFFFF" fillOpacity="0.1" />

      {/* Calculator Outer Card */}
      <rect x="28" y="28" width="136" height="164" rx="24" fill="#FFFFFF" />

      {/* Subtle Fluid Filling Wave Rising Inside Calculator Body */}
      {animateFill && (
        <g clipPath={`url(#calcClip_${clipId})`}>
          <motion.g
            initial={{ y: 196 }}
            animate={{ y: 84 }}
            transition={{ duration: 2.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.path
              d="M -70 14 Q -35 2, 0 14 T 70 14 T 140 14 T 210 14 T 280 14 L 280 170 L -70 170 Z"
              fill={`url(#fluidBack_${clipId})`}
              fillOpacity="0.12"
              animate={{ x: [0, -70] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: 'linear' }}
            />
          </motion.g>
        </g>
      )}

      {/* Calculator Display Screen Base (y=42..90, center y=66) */}
      <rect x="42" y="42" width="108" height="48" rx="12" fill="#D1FAE5" />

      {/* Liquid Emerald Wave Filling 100% of Screen (y=42..90) */}
      <g clipPath={`url(#screenClip_${clipId})`}>
        {animateFill ? (
          <>
            {/* Back translucent wave */}
            <motion.g
              initial={{ y: 92 }}
              animate={{ y: 32 }}
              transition={{ duration: 2.05, ease: [0.25, 1, 0.5, 1] }}
            >
              <motion.path
                d="M -60 8 Q -30 0, 0 8 T 60 8 T 120 8 T 180 8 T 240 8 L 240 110 L -60 110 Z"
                fill="#34D399"
                fillOpacity="0.6"
                animate={{ x: [-60, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
              />
            </motion.g>
            {/* Front rich emerald wave */}
            <motion.g
              initial={{ y: 96 }}
              animate={{ y: 28 }}
              transition={{ duration: 2.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <motion.path
                d="M -60 10 Q -30 2, 0 10 T 60 10 T 120 10 T 180 10 T 240 10 L 240 115 L -60 115 Z"
                fill={`url(#fluid_${clipId})`}
                animate={{ x: [0, -60] }}
                transition={{ duration: 1.15, repeat: Infinity, ease: 'linear' }}
              />
            </motion.g>
          </>
        ) : (
          <rect x="42" y="42" width="108" height="48" rx="12" fill={`url(#fluid_${clipId})`} />
        )}
      </g>

      {/* Malayalam "കണക്ക്" Dead-Centered Inside Calculator Screen */}
      <motion.text
        x="96"
        y="67"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#FFFFFF"
        fontFamily="'Noto Sans Malayalam', 'Plus Jakarta Sans', sans-serif"
        fontSize="20"
        fontWeight="800"
        initial={animateFill ? { opacity: 0.2 } : false}
        animate={animateFill ? { opacity: 1 } : undefined}
        transition={{ duration: 0.85, delay: 0.85, ease: 'easeOut' }}
      >
        കണക്ക്
      </motion.text>

      {/* Calculator Keypad */}
      <rect x="42" y="102" width="30" height="22" rx="7" fill="#EFF6FF" />
      <rect x="81" y="102" width="30" height="22" rx="7" fill="#EFF6FF" />
      <rect x="120" y="102" width="30" height="22" rx="7" fill="#DBEAFE" />

      <rect x="42" y="131" width="30" height="22" rx="7" fill="#EFF6FF" />
      <rect x="81" y="131" width="30" height="22" rx="7" fill="#EFF6FF" />

      {/* Royal Blue Equals Key */}
      <motion.rect
        x="120"
        y="131"
        width="30"
        height="51"
        rx="8"
        fill="#1D4ED8"
        initial={animateFill ? { opacity: 0.35 } : false}
        animate={animateFill ? { opacity: 1 } : undefined}
        transition={{ duration: 0.6, delay: 1.15, ease: 'easeOut' }}
      />

      <rect x="42" y="160" width="69" height="22" rx="7" fill="#EFF6FF" />

      {/* Tactile Key Dots & Equals Bars */}
      <circle cx="57" cy="113" r="3" fill="#2563EB" />
      <circle cx="96" cy="113" r="3" fill="#2563EB" />
      <circle cx="135" cy="113" r="3" fill="#1D4ED8" />
      <circle cx="57" cy="142" r="3" fill="#2563EB" />
      <circle cx="96" cy="142" r="3" fill="#2563EB" />
      <rect x="64" y="169" width="25" height="4" rx="2" fill="#93C5FD" />
      <rect x="128" y="152" width="14" height="3.2" rx="1.6" fill="#FFFFFF" />
      <rect x="128" y="159" width="14" height="3.2" rx="1.6" fill="#FFFFFF" />

      {/* Pencil Beside Calculator (clean 34° diagonal with gentle fluid writing motion) */}
      <motion.g
        initial={animateFill ? { x: 14, y: -14, opacity: 0, rotate: -12 } : false}
        animate={
          animateFill
            ? {
                x: [14, 0, -2, 0],
                y: [-14, 0, 2, 0],
                opacity: 1,
                rotate: [-12, 0, -5, 0],
              }
            : undefined
        }
        transition={
          animateFill
            ? { duration: 1.65, delay: 0.45, ease: [0.22, 1, 0.36, 1] }
            : undefined
        }
        style={{ transformOrigin: '174px 134px' }}
      >
        <g transform="translate(174 134) rotate(34)">
          <path
            d="M-11 -56 C-11 -62 11 -62 11 -56 L11 22 L0 44 L-11 22 Z"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="7"
            strokeLinejoin="round"
          />
          <rect x="-10" y="-56" width="20" height="14" rx="5.5" fill="#FB7185" />
          <rect x="-10" y="-43" width="20" height="7" fill="#CBD5E1" />
          <rect x="-10" y="-36" width="20" height="58" fill={`url(#pencil_${clipId})`} />
          <rect x="-3" y="-36" width="6" height="58" fill="#FEF08A" fillOpacity="0.6" />
          <polygon points="-10,22 10,22 0,43" fill="#FDE68A" />
          <polygon points="-3.8,35 3.8,35 0,43" fill="#0F172A" />
        </g>
      </motion.g>
    </svg>
  );
};
