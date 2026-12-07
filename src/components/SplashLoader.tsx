import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { KanakpustakamLogo } from './KanakpustakamLogo';

interface SplashLoaderProps {
  onComplete: () => void;
  durationMs?: number;
}

/**
 * 3-second fluid opening loader for Kanakpustakam.
 * Runs purely on GPU-composited transforms with a stable ref-backed timeout so it always completes cleanly in 3s.
 */
export const SplashLoader: React.FC<SplashLoaderProps> = ({
  onComplete,
  durationMs = 3000,
}) => {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, durationMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [durationMs]);

  return (
    <motion.div
      key="kanakpustakam-splash"
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.04,
        transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
      }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-blue-700 bg-linear-to-br from-blue-800 via-blue-700 to-blue-600 text-white px-6 overflow-hidden select-none"
      role="status"
      aria-label="Opening Kanakpustakam"
    >
      {/* Ambient Fluid Background Orbs */}
      <motion.div
        aria-hidden="true"
        animate={{
          scale: [1, 1.18, 1],
          x: [0, 18, 0],
          y: [0, -16, 0],
        }}
        transition={{ duration: 3, ease: 'easeInOut' }}
        className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-blue-400/25 blur-3xl pointer-events-none"
      />
      <motion.div
        aria-hidden="true"
        animate={{
          scale: [1, 1.22, 1],
          x: [0, -20, 0],
          y: [0, 18, 0],
        }}
        transition={{ duration: 3, ease: 'easeInOut' }}
        className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-emerald-400/20 blur-3xl pointer-events-none"
      />

      {/* Centered Logo with Fluid Filling Motion */}
      <motion.div
        initial={{ scale: 0.78, opacity: 0, y: 18 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative"
      >
        {/* Expanding Ripple Ring */}
        <motion.div
          aria-hidden="true"
          initial={{ scale: 0.85, opacity: 0.55 }}
          animate={{ scale: 1.38, opacity: 0 }}
          transition={{ duration: 1.8, repeat: 1, ease: 'easeOut' }}
          className="absolute inset-0 rounded-[36px] border-2 border-white/40 pointer-events-none"
        />

        <div className="rounded-[34px] p-1.5 bg-white/15 backdrop-blur-md border border-white/25 shadow-2xl">
          <KanakpustakamLogo size={132} animateFill />
        </div>
      </motion.div>

      {/* Brand Wordmark */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.35, ease: 'easeOut' }}
        className="mt-7 text-center"
      >
        <h1 className="text-3xl font-extrabold tracking-tight text-white">
          Kanakpustakam
        </h1>
        <p
          className="mt-1.5 text-lg font-bold text-blue-100"
          style={{ fontFamily: "'Noto Sans Malayalam', 'Plus Jakarta Sans', sans-serif" }}
        >
          കണക്കുപുസ്തകം
        </p>
      </motion.div>

      {/* Smooth 3-Second Fluid Progress Fill */}
      <div className="mt-8 w-44 h-1.5 rounded-full bg-white/20 overflow-hidden shadow-inner">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: (durationMs - 150) / 1000, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'left center' }}
          className="h-full w-full rounded-full bg-gradient-to-r from-emerald-300 via-white to-emerald-200"
        />
      </div>
    </motion.div>
  );
};
