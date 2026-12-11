import React from 'react';
import { ThemeMode } from '../types';

interface LiquidBackdropProps {
  theme: ThemeMode;
}

export const LiquidBackdrop: React.FC<LiquidBackdropProps> = ({ theme }) => {
  const isLight = theme === 'light';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-colors duration-500"
      style={{ backgroundColor: isLight ? '#F6F4EF' : '#272B32' }}
    >
      {/* Primary architectural atmospheric gradient */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 95% 65% at 50% -10%, rgba(255, 252, 246, 0.98) 0%, rgba(242, 238, 229, 0.92) 55%, rgba(235, 233, 228, 0.96) 100%)'
            : 'radial-gradient(ellipse 95% 65% at 50% -10%, rgba(64, 71, 84, 0.85) 0%, rgba(41, 45, 53, 0.96) 60%, rgba(35, 39, 46, 1) 100%)',
        }}
      />

      {/* Top-right sunlit champagne gold refractive orb */}
      <div
        className="animate-orb absolute -top-24 right-[-6%] h-[460px] w-[460px] rounded-full blur-[110px]"
        style={{
          opacity: isLight ? 0.55 : 0.28,
          background: isLight
            ? 'radial-gradient(circle, rgba(243, 212, 148, 0.82) 0%, rgba(226, 184, 108, 0.28) 52%, transparent 74%)'
            : 'radial-gradient(circle, rgba(230, 189, 114, 0.62) 0%, rgba(184, 132, 51, 0.20) 55%, transparent 76%)',
        }}
      />

      {/* Mid-left soft porcelain sapphire / cool titanium mist orb */}
      <div
        className="animate-orb-slow absolute top-[28%] -left-28 h-[500px] w-[500px] rounded-full blur-[125px]"
        style={{
          opacity: isLight ? 0.45 : 0.34,
          background: isLight
            ? 'radial-gradient(circle, rgba(186, 206, 238, 0.82) 0%, rgba(219, 228, 244, 0.35) 55%, transparent 78%)'
            : 'radial-gradient(circle, rgba(148, 163, 184, 0.38) 0%, rgba(92, 104, 124, 0.22) 58%, transparent 78%)',
        }}
      />

      {/* Lower warm sand / soft pearl orb */}
      <div
        className="animate-orb absolute bottom-[-130px] right-[20%] h-[420px] w-[420px] rounded-full blur-[120px]"
        style={{
          opacity: isLight ? 0.5 : 0.22,
          background: isLight
            ? 'radial-gradient(circle, rgba(238, 214, 176, 0.72) 0%, rgba(214, 224, 240, 0.28) 55%, transparent 76%)'
            : 'radial-gradient(circle, rgba(228, 184, 107, 0.45) 0%, rgba(148, 163, 184, 0.16) 55%, transparent 76%)',
        }}
      />

      {/* Delicate architectural dot mesh */}
      <div
        className="absolute inset-0"
        style={{
          opacity: isLight ? 0.22 : 0.06,
          backgroundImage: isLight
            ? 'radial-gradient(rgba(15, 28, 52, 0.22) 1px, transparent 1px)'
            : 'radial-gradient(rgba(255, 255, 255, 0.75) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
    </div>
  );
};
