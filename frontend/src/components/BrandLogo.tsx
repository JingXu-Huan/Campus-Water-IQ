import React, { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Campus-Water-IQ 品牌图标：融合水滴、数字孪生轨迹与智能脉冲波形。
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const waterGradId = `brandWaterGrad-${uid}`;
  const twinRingId = `brandTwinRing-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Campus-Water-IQ Logo"
    >
      <defs>
        <linearGradient id={waterGradId} x1="20" y1="12" x2="44" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={twinRingId} x1="12" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C8EE44" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill="#18191B" stroke="#2D3036" strokeWidth="1.5" />
      <path
        d="M15 39 A18 18 0 0 1 43 17"
        stroke={`url(#${twinRingId})`}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="3 3"
      />
      <path
        d="M32 13 C32 13 45.5 28 45.5 37.5 C45.5 45 39.456 51 32 51 C24.544 51 18.5 45 18.5 37.5 C18.5 28 32 13 32 13 Z"
        fill={`url(#${waterGradId})`}
      />
      <path
        d="M25.5 36.5 C25.5 32.5 28.5 26.5 31 22.5"
        stroke="#BAE6FD"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
      <path
        d="M21 38 L26 38 L29 32 L33.5 42.5 L37 35.5 L42.5 38"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="18" r="3.5" fill="#C8EE44" />
      <circle cx="46" cy="18" r="5.5" stroke="#C8EE44" strokeOpacity="0.35" strokeWidth="1.2" />
    </svg>
  );
};
