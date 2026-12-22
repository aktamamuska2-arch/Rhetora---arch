'use client';

import React from 'react';

export function ProgressRing({
  percent,
  size = 44,
  strokeWidth = 3.5,
  label,
  trackColor = 'var(--border)',
  strokeColor = 'var(--accent)',
  textColor = 'var(--ink)',
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  trackColor?: string;
  strokeColor?: string;
  textColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={label ?? `Progres ${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span
        className="absolute font-mono-num text-[11px] font-semibold"
        style={{ color: textColor }}
      >
        {Math.round(clamped)}%
      </span>
    </div>
  );
}
