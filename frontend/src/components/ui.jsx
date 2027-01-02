import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, ChevronLeft, ChevronRight, ChevronDown, Check, Loader2, Shield, ImagePlus, X } from 'lucide-react';

export const CricketBallIcon = ({ className = "w-10 h-10" }) => (
  <svg
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="cricketBallGrad" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="45%" stopColor="#dc2626" />
        <stop offset="85%" stopColor="#991b1b" />
        <stop offset="100%" stopColor="#5f0f0f" />
      </radialGradient>
      <filter id="ballGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#7f1d1d" floodOpacity="0.4" />
      </filter>
    </defs>
    {/* Ball sphere */}
    <circle cx="50" cy="50" r="46" fill="url(#cricketBallGrad)" filter="url(#ballGlow)" />
    {/* Highlight shine */}
    <ellipse cx="38" cy="26" rx="16" ry="10" transform="rotate(-30 38 26)" fill="white" fillOpacity="0.28" />
    
    {/* Cricket Ball Center Seam */}
    <path
      d="M50 4 C 62 28, 62 72, 50 96"
      stroke="#fef08a"
      strokeWidth="3.2"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M50 4 C 38 28, 38 72, 50 96"
      stroke="#b91c1c"
      strokeWidth="1.2"
      fill="none"
      opacity="0.6"
    />
    
    {/* Seam stitches */}
    <path
      d="M44 14 L56 16 M47 24 L59 26 M49 35 L61 37 M50 47 L62 49 M49 59 L61 61 M47 71 L59 73 M44 82 L56 84"
      stroke="#ffffff"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export const CricketShotLoader = ({ label = 'Loading match details...' }) => (
  <div
    className="flex min-h-[55vh] sm:min-h-[65vh] w-full flex-col items-center justify-center p-4 sm:p-8 select-none"
    role="status"
    aria-label={label}
  >
    {/* Stadium backdrop container */}
    <div className="relative w-full max-w-xl rounded-3xl overflow-hidden bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 p-6 sm:p-10 shadow-2xl ring-1 ring-white/10 flex flex-col items-center justify-center">
      {/* Stadium floodlights glow */}
      <div className="pointer-events-none absolute -top-16 left-1/4 h-36 w-36 rounded-full bg-blue-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -top-16 right-1/4 h-36 w-36 rounded-full bg-emerald-500/20 blur-3xl" />
      
      {/* Stadium boundary light header */}
      <div className="absolute top-3 inset-x-0 flex items-center justify-center gap-2 px-6">
        <span className="h-1 w-12 rounded-full bg-blue-500/30" />
        <span className="text-[10px] uppercase font-bold tracking-widest text-blue-300/70">
          Match Center
        </span>
        <span className="h-1 w-12 rounded-full bg-blue-500/30" />
      </div>

      {/* Main Cricket Scene SVG Animation */}
      <div className="relative w-full max-w-[380px] h-[210px] sm:h-[240px] flex items-center justify-center mt-3">
        <svg
          viewBox="0 0 320 200"
          className="w-full h-full overflow-visible drop-shadow-xl"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Pitch gradient */}
            <linearGradient id="pitchGrass" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#15803d" />
              <stop offset="60%" stopColor="#166534" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
            <linearGradient id="pitchCrease" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d97706" />
              <stop offset="50%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
            {/* Red Cricket Ball Gradient */}
            <radialGradient id="ballRed" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#f87171" />
              <stop offset="40%" stopColor="#dc2626" />
              <stop offset="85%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#450a0a" />
            </radialGradient>
            {/* Bat Wood Grain Gradient */}
            <linearGradient id="batWood" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="35%" stopColor="#fde68a" />
              <stop offset="80%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
            {/* Hit Spark Flash */}
            <radialGradient id="sparkGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#fef08a" />
              <stop offset="80%" stopColor="#f97316" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
          </defs>

          {/* 1. Grass Turf & Crease Base */}
          <ellipse cx="160" cy="178" rx="150" ry="20" fill="url(#pitchGrass)" opacity="0.8" />
          {/* Pitch mat strip */}
          <path d="M 40 178 L 280 178" stroke="url(#pitchCrease)" strokeWidth="12" strokeLinecap="round" opacity="0.75" />
          {/* Popping Crease white line */}
          <line x1="82" y1="172" x2="135" y2="172" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
          <line x1="225" y1="172" x2="265" y2="172" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.6" />

          {/* 2. Three Stumps and Bails at batsman's end */}
          <g transform="translate(68, 118)">
            {/* Stumps Shadow */}
            <ellipse cx="12" cy="56" rx="14" ry="3" fill="#022c22" opacity="0.6" />
            {/* Stump 1 (Off) */}
            <rect x="2" y="4" width="4" height="52" rx="1.5" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.8" />
            {/* Stump 2 (Middle) */}
            <rect x="10" y="2" width="4" height="54" rx="1.5" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.8" />
            {/* Stump 3 (Leg) */}
            <rect x="18" y="4" width="4" height="52" rx="1.5" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.8" />
            {/* Bails */}
            <rect x="0" y="1" width="11" height="2.5" rx="1" fill="#facc15" />
            <rect x="13" y="1" width="11" height="2.5" rx="1" fill="#facc15" />
          </g>

          {/* 3. Pitch bounce dust cloud */}
          <g transform="translate(165, 172)" className="anim-shot-dust">
            <circle cx="0" cy="0" r="8" fill="#fde68a" opacity="0.6" />
            <circle cx="8" cy="-2" r="5" fill="#fef3c7" opacity="0.5" />
          </g>

          {/* 4. Batsman Character (Body + Legs + Batting Swing) */}
          <g transform="translate(90, 80)">
            {/* Shadow beneath batsman feet */}
            <ellipse cx="26" cy="94" rx="22" ry="5" fill="#022c22" opacity="0.7" />

            {/* Batsman Body (Front foot drive movement) */}
            <g className="anim-batsman-body">
              {/* Back Leg with pads */}
              <rect x="8" y="55" width="8" height="38" rx="4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
              <rect x="7" y="60" width="10" height="26" rx="3" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.8" />
              <rect x="6" y="88" width="12" height="6" rx="2" fill="#0284c7" />

              {/* Front Leg (Stepping into the shot) */}
              <rect x="22" y="52" width="9" height="42" rx="4.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
              <rect x="21" y="58" width="11" height="28" rx="3" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.8" />
              <rect x="22" y="90" width="14" height="6" rx="2" fill="#0284c7" />

              {/* Team Jersey / Torso */}
              <path
                d="M 12 28 C 12 28, 20 22, 32 24 C 40 25, 42 32, 40 54 L 14 54 Z"
                fill="#2563eb"
              />
              {/* Jersey accent stripe */}
              <path d="M 16 32 L 36 34 L 34 40 L 16 38 Z" fill="#38bdf8" />

              {/* Cricket Helmet & Face */}
              <circle cx="32" cy="14" r="11" fill="#1e3a8a" />
              {/* Helmet Peak */}
              <path d="M 33 16 L 46 17 L 43 20 Z" fill="#1d4ed8" />
              {/* Steel Grill */}
              <path d="M 36 17 L 44 21 L 36 24 Z" stroke="#e2e8f0" strokeWidth="1.2" fill="none" />
              {/* Player face peek */}
              <circle cx="37" cy="16" r="3.5" fill="#fed7aa" />

              {/* Left Arm / Shoulder */}
              <path d="M 22 28 Q 28 36, 32 38" stroke="#2563eb" strokeWidth="6" strokeLinecap="round" />
            </g>

            {/* Batting Arm & Cricket Bat (Swinging powerfully) */}
            <g className="anim-bat-swing">
              {/* Hands & Batting Gloves */}
              <circle cx="33" cy="38" r="4.5" fill="#ffffff" stroke="#ef4444" strokeWidth="1" />
              <circle cx="35" cy="42" r="4" fill="#ffffff" stroke="#ef4444" strokeWidth="1" />

              {/* Bat Handle with rubber grip */}
              <rect x="33" y="36" width="4" height="22" rx="1.5" fill="#ffffff" stroke="#1e293b" strokeWidth="0.6" />
              <line x1="33" y1="41" x2="37" y2="41" stroke="#ef4444" strokeWidth="1" />
              <line x1="33" y1="47" x2="37" y2="47" stroke="#ef4444" strokeWidth="1" />
              <line x1="33" y1="53" x2="37" y2="53" stroke="#ef4444" strokeWidth="1" />

              {/* Bat Blade (Willow Wood) */}
              <path
                d="M 31 56 L 40 56 L 39 104 C 39 107, 32 107, 32 104 Z"
                fill="url(#batWood)"
                stroke="#78350f"
                strokeWidth="1"
              />
              {/* Bat Colored Stickers */}
              <rect x="33" y="60" width="5" height="18" rx="1" fill="#dc2626" />
              <rect x="33" y="63" width="5" height="4" fill="#facc15" />
            </g>

            {/* Impact Flash Effect right at the bat's sweet spot */}
            <g transform="translate(36, 68)" className="anim-impact-spark">
              {/* Bright glowing burst */}
              <circle cx="0" cy="0" r="16" fill="url(#sparkGlow)" />
              {/* Sharp impact star spikes */}
              <path d="M -18 0 L 18 0 M 0 -18 L 0 18 M -12 -12 L 12 12 M -12 12 L 12 -12" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>

          {/* 5. Animated Cricket Ball Delivery, Pitch Bounce & Shot Launch */}
          <g transform="translate(100, 148)">
            <g className="anim-ball-delivery">
              {/* Red Leather Cricket Ball */}
              <circle cx="0" cy="0" r="8" fill="url(#ballRed)" />
              {/* Shiny reflection */}
              <ellipse cx="-2.5" cy="-2.5" rx="3" ry="1.8" transform="rotate(-30 -2.5 -2.5)" fill="#ffffff" opacity="0.45" />
              {/* White seam line */}
              <path d="M -6 -2 Q 0 4, 6 2" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
              <path d="M -3 0 L -3 3 M 0 1 L 0 4 M 3 0 L 3 3" stroke="#fef08a" strokeWidth="0.8" strokeLinecap="round" />
              
              {/* Speed / motion trail streak behind ball */}
              <path d="M 6 0 L 22 -3" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
            </g>
          </g>

          {/* Boundary Six Star Trails in sky */}
          <g opacity="0.75">
            <path d="M 170 30 Q 230 40, 290 20" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.4" />
          </g>
        </svg>
      </div>

      {/* Loading Status Banner */}
      <div className="mt-6 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-4 py-1.5 ring-1 ring-white/15">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-semibold tracking-wider uppercase text-emerald-400">
            Live Action
          </span>
        </div>

        <h3 className="mt-3 text-base sm:text-lg font-bold text-white tracking-wide">
          {label}
        </h3>
        
        <p className="mt-1 text-xs sm:text-sm text-slate-300/80 flex items-center gap-1.5">
          <span>Timing the shot</span>
          <span className="inline-flex gap-1">
            <span className="h-1 w-1 animate-bounce rounded-full bg-red-400 [animation-delay:-0.3s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-yellow-400 [animation-delay:-0.15s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-400" />
          </span>
        </p>
      </div>
    </div>
  </div>
);

export const Skeleton = ({ className = '' }) => (
  <div className={`animate-pulse rounded-lg bg-slate-200/90 ${className}`} aria-hidden="true" />
);

export const SkeletonCard = ({ count = 3 }) => (
  <div className="space-y-3">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card p-4 border border-slate-200/80 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-36 sm:w-48" />
              <Skeleton className="h-3 w-20 sm:w-28" />
            </div>
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className="space-y-1.5 pt-1">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
    ))}
  </div>
);

export const SkeletonList = ({ count = 4 }) => (
  <ul className="space-y-2">
    {Array.from({ length: count }).map((_, i) => (
      <li key={i} className="card p-3.5 flex items-center justify-between gap-3 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
          <div className="flex-1 space-y-2 min-w-0">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-36 sm:w-52" />
              <Skeleton className="h-4 w-12 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="h-8 w-16 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      </li>
    ))}
  </ul>
);

export const SkeletonMatchCard = ({ count = 3 }) => (
  <div className="space-y-3">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card p-4 border border-slate-200/80 space-y-3.5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-16 rounded-md" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-5 w-16" />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-5 w-16" />
          </div>
        </div>
        <div className="pt-1 flex items-center justify-between border-t border-slate-100">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-7 w-20 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const SkeletonScorecard = () => (
  <div className="space-y-3">
    {/* Top Header */}
    <div className="flex items-center gap-2">
      <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
      <div className="flex-1 space-y-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-28" />
      </div>
      <Skeleton className="h-6 w-16 rounded-full" />
    </div>

    {/* Navy Scoreboard Card Skeleton */}
    <div className="rounded-2xl bg-navy-900 p-3.5 sm:p-4 text-white shadow-md space-y-3 border border-navy-800">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-32 bg-navy-800" />
        <Skeleton className="h-4 w-16 bg-navy-800 rounded-full" />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-28 bg-navy-800" />
          <Skeleton className="h-8 w-36 bg-navy-800" />
        </div>
        <div className="space-y-1 text-right flex flex-col items-end">
          <Skeleton className="h-4 w-24 bg-navy-800" />
          <Skeleton className="h-3 w-20 bg-navy-800" />
        </div>
      </div>
      {/* Batters Skeleton Rows */}
      <div className="space-y-2 pt-2 border-t border-white/10">
        <div className="flex justify-between">
          <Skeleton className="h-3.5 w-28 bg-navy-800" />
          <Skeleton className="h-3.5 w-20 bg-navy-800" />
        </div>
        <div className="flex justify-between">
          <Skeleton className="h-3.5 w-24 bg-navy-800" />
          <Skeleton className="h-3.5 w-20 bg-navy-800" />
        </div>
        {/* Bowler Skeleton Row */}
        <div className="flex justify-between pt-1">
          <Skeleton className="h-3.5 w-24 bg-navy-800" />
          <Skeleton className="h-3.5 w-20 bg-navy-800" />
        </div>
      </div>
      {/* Current Over Strip Skeleton */}
      <Skeleton className="h-8 w-full rounded-xl bg-navy-800" />
    </div>

    {/* Scoring Keypad Skeleton Card */}
    <div className="card p-3 space-y-2.5 border border-slate-200/80 shadow-xs">
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-9 rounded-xl" />
        ))}
      </div>
    </div>
  </div>
);

export const SkeletonMatchesPage = () => (
  <div className="space-y-3.5">
    <div className="flex items-center justify-between">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-9 w-32 rounded-xl" />
    </div>
    <div className="flex flex-col sm:flex-row gap-2">
      <Skeleton className="h-10 flex-1 rounded-xl" />
      <Skeleton className="h-10 sm:w-44 rounded-xl" />
    </div>
    <SkeletonMatchCard count={4} />
  </div>
);

export const SkeletonTeamsPage = () => (
  <div className="space-y-3.5">
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="space-y-1">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-3 w-48" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-9 w-32 rounded-xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
    </div>
    <div className="rounded-2xl border border-pitch-200 bg-pitch-50/50 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-5 w-32" />
        </div>
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
    </div>
    <div className="flex flex-col sm:flex-row gap-2">
      <Skeleton className="h-10 flex-1 rounded-xl" />
      <Skeleton className="h-10 sm:w-48 rounded-xl" />
    </div>
    <SkeletonList count={5} />
  </div>
);

export const SkeletonTournamentList = () => (
  <div className="space-y-4 sm:space-y-6">
    {/* Hero Banner Skeleton */}
    <div className="rounded-2xl bg-gradient-to-br from-amber-500/20 via-orange-500/20 to-red-500/20 border border-amber-300/40 p-5 sm:p-7 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-6 w-48 bg-amber-200/60" />
          <Skeleton className="h-4 w-64 bg-amber-200/50" />
        </div>
        <Skeleton className="h-10 w-36 rounded-xl bg-amber-200/60" />
      </div>
    </div>

    {/* Filter Pills Skeleton */}
    <div className="flex gap-2">
      <Skeleton className="h-9 w-20 rounded-xl" />
      <Skeleton className="h-9 w-20 rounded-xl" />
      <Skeleton className="h-9 w-24 rounded-xl" />
      <Skeleton className="h-9 w-24 rounded-xl" />
    </div>

    {/* Tournament Cards Skeleton Grid */}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="card p-4 space-y-3.5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const SkeletonTournamentDetail = () => (
  <div className="space-y-4">
    {/* Header & Back button */}
    <div className="flex items-center gap-2">
      <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-5 w-44 sm:w-60" />
        <Skeleton className="h-3 w-28" />
      </div>
      <Skeleton className="h-6 w-20 rounded-full" />
    </div>

    {/* Gradient Hero Card Skeleton */}
    <div className="rounded-2xl bg-gradient-to-br from-amber-500/20 via-orange-500/20 to-red-500/20 border border-amber-300/40 p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-2xl bg-amber-200/60 shrink-0" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-36 bg-amber-200/60" />
            <Skeleton className="h-3 w-24 bg-amber-200/50" />
          </div>
        </div>
        <Skeleton className="h-7 w-20 rounded-xl bg-amber-200/60" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200/30">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="p-2 rounded-xl bg-white/40 space-y-1">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    </div>

    {/* Tabs Switcher Skeleton */}
    <div className="flex gap-1.5 rounded-2xl bg-slate-100 p-1">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-8 flex-1 rounded-xl" />
      ))}
    </div>

    {/* Match Cards Skeleton */}
    <SkeletonMatchCard count={3} />
  </div>
);

export const SkeletonUsersPage = () => (
  <div className="space-y-3.5">
    <div className="flex items-center justify-between">
      <div className="space-y-1">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-3 w-48" />
      </div>
      <Skeleton className="h-9 w-32 rounded-xl" />
    </div>
    <Skeleton className="h-10 w-full rounded-xl" />
    <SkeletonList count={6} />
  </div>
);

export const SkeletonAuditPage = () => (
  <div className="space-y-3.5">
    <div className="flex items-center justify-between">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-9 w-40 rounded-xl" />
    </div>
    <SkeletonList count={6} />
  </div>
);

export const SkeletonTeamDetail = () => (
  <div className="space-y-4">
    <div className="rounded-2xl bg-gradient-to-br from-navy-950 to-navy-900 p-5 text-white shadow-lg space-y-3 border border-navy-800">
      <div className="flex items-center gap-3.5">
        <Skeleton className="h-16 w-16 rounded-2xl bg-navy-800 shrink-0" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-44 bg-navy-800" />
          <Skeleton className="h-4 w-32 bg-navy-800/80" />
        </div>
      </div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="card p-3 space-y-1.5 shadow-xs">
          <Skeleton className="h-6 w-12" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
    <SkeletonList count={5} />
  </div>
);

export const SkeletonForm = () => (
  <div className="card p-5 max-w-xl mx-auto space-y-4 shadow-sm border border-slate-200/80">
    <Skeleton className="h-6 w-44 mb-4" />
    <div className="space-y-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    </div>
    <Skeleton className="h-11 w-full rounded-xl mt-4" />
  </div>
);

export const Spinner = ({ label = 'Loading...', size = 'default' }) => {
  if (size === 'sm') {
    return (
      <div className="inline-flex items-center gap-2 text-slate-500" role="status">
        <div className="cricket-ball-spin shrink-0">
          <CricketBallIcon className="h-5 w-5" />
        </div>
        {label && <span className="text-xs font-medium">{label}</span>}
      </div>
    );
  }

  // Modern Skeleton fallback instead of jarring animated spinner
  return <SkeletonList count={3} />;
};


export const ErrorBox = ({ message, onRetry }) =>
  message ? (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 shadow-xs" role="alert">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
      <div className="flex-1 font-medium">{message}</div>
      {onRetry && <button onClick={onRetry} className="font-bold underline hover:text-red-900 ml-2">Try again</button>}
    </div>
  ) : null;

// ─── Global Floating Toast Notifications ───
const toastListeners = new Set();
let toastCounter = 0;

function emitToast({ type = 'info', message, duration = 4500 }) {
  const clean = String(message || '').trim();
  if (!clean) return;
  const item = { id: ++toastCounter, type, message: clean, duration };
  toastListeners.forEach((fn) => fn(item));
}

export const notify = {
  error: (message, duration = 5500) => emitToast({ type: 'error', message, duration }),
  success: (message, duration = 3500) => emitToast({ type: 'success', message, duration }),
  info: (message, duration = 4000) => emitToast({ type: 'info', message, duration }),
};

export function ToastViewport() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handler = (item) => {
      setToasts((prev) => {
        const filtered = prev.filter((t) => t.message !== item.message || t.type !== item.type);
        return [...filtered.slice(-2), item];
      });
      if (item.duration > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== item.id));
        }, item.duration);
      }
    };
    toastListeners.add(handler);
    return () => {
      toastListeners.delete(handler);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-3 top-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-md z-[100] flex flex-col gap-2"
      aria-live="assertive"
      aria-atomic="true"
    >
      {toasts.map((t) => {
        const tone =
          t.type === 'error'
            ? 'border-red-500/40 bg-red-600 text-white'
            : t.type === 'success'
            ? 'border-emerald-500/40 bg-emerald-600 text-white'
            : 'border-slate-700 bg-navy-900 text-white';
        const Icon = t.type === 'error' ? AlertCircle : t.type === 'success' ? CheckCircle2 : Info;
        return (
          <div
            key={t.id}
            role="alert"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 shadow-2xl anim-modal-slide-in ${tone}`}
          >
            <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="flex-1 text-xs sm:text-sm font-bold leading-snug break-words">{t.message}</p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export const Empty = ({ icon: Icon = Shield, title, text, action }) => (
  <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center shadow-xs">
    <Icon className="mb-3 h-10 w-10 text-slate-300" aria-hidden />
    <h3 className="font-bold text-slate-800">{title}</h3>
    {text && <p className="mt-1 max-w-sm text-sm text-slate-500 leading-relaxed">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export function NativeDialog({ open, onClose, labelledBy, ariaLabel, className = '', persistent = false, backdropTarget = false, children }) {
  const dialogRef = useRef(null);
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);
  const persistentRef = useRef(persistent);
  const backdropTargetRef = useRef(backdropTarget);
  const closingFromPropRef = useRef(false);
  openRef.current = open;
  onCloseRef.current = onClose;
  persistentRef.current = persistent;
  backdropTargetRef.current = backdropTarget;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', persistent ? 'none' : backdropTarget ? 'closerequest' : 'any');
  }, [persistent, backdropTarget]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e) => {
      if (persistentRef.current) e.preventDefault();
    };
    const handleClose = () => {
      if (closingFromPropRef.current) {
        closingFromPropRef.current = false;
        return;
      }
      if (persistentRef.current && openRef.current) {
        if (!dialog.open) dialog.showModal();
        return;
      }
      if (openRef.current) onCloseRef.current?.();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    const outside = (e) => {
      if (backdropTargetRef.current) return e.target === dialog;
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onPointerDown = (e) => {
      if (dialog.open && !persistentRef.current) pressedOutside = e.target === dialog && outside(e);
    };
    const onPointerUp = (e) => {
      if (dialog.open && !persistentRef.current && pressedOutside && e.target === dialog && outside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      closingFromPropRef.current = true;
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      className={className}
    >
      {open ? children : null}
    </dialog>
  );
}

export function Modal({ open, onClose, title, children, wide, medium, compact, sheetMobile, flush, overflowVisible, centerHeader, persistent = false }) {
  const titleId = useId();
  const widthClass = wide ? 'sm:max-w-2xl' : medium ? 'sm:max-w-xl' : compact ? 'max-w-sm' : 'sm:max-w-md';
  const cardCornerClass = sheetMobile
    ? 'max-sm:mt-auto max-sm:mb-0 max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:max-h-[92dvh] sm:my-auto sm:rounded-2xl sm:max-h-[88dvh]'
    : 'my-auto rounded-2xl max-h-[88dvh]';
  const paddingClass = flush
    ? (overflowVisible ? 'p-0 overflow-visible flex flex-col' : 'p-0 overflow-hidden flex flex-col')
    : overflowVisible
    ? 'p-4 sm:p-5 overflow-visible'
    : 'p-4 sm:p-5 overflow-y-auto';

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      persistent={persistent}
      backdropTarget
      labelledBy={title ? titleId : undefined}
      ariaLabel={title ? undefined : 'Dialog'}
      className={`modal-shell fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-y-auto bg-transparent border-0 open:flex justify-center ${
        sheetMobile ? 'items-end sm:items-center p-0 sm:p-4' : 'items-center p-3 sm:p-4'
      }`}
    >
      <div
        className={`w-full ${widthClass} ${cardCornerClass} ${paddingClass} border border-slate-200/80 bg-white shadow-2xl anim-modal-slide-in`}
      >
        {!flush && (
          <div className={`mb-3.5 flex items-start gap-3 ${centerHeader ? 'relative justify-center text-center' : 'justify-between'}`}>
            <h1 id={titleId} className="text-base sm:text-lg font-bold text-slate-900">{title}</h1>
            {!persistent && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition ${centerHeader ? 'absolute right-0 top-0' : ''}`}
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        {flush && title ? <h1 id={titleId} className="sr-only">{title}</h1> : null}
        {children}
      </div>
    </NativeDialog>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel, children }) {
  const isCenteredSimple = !children;
  return (
    <Modal open={open} onClose={onCancel} title={title} compact={isCenteredSimple} centerHeader={isCenteredSimple}>
      <div className={isCenteredSimple ? 'text-center space-y-4' : ''}>
        {isCenteredSimple && (
          <div className={`mx-auto flex h-11 w-11 items-center justify-center rounded-2xl ${danger ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
            <AlertCircle className="h-5 w-5" />
          </div>
        )}
        <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
        {children}
        <div className={isCenteredSimple ? 'pt-1 grid grid-cols-2 gap-2.5' : 'mt-5 flex justify-end gap-2'}>
          <button className="btn btn-outline w-full justify-center" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'} w-full justify-center`} onClick={onConfirm} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export const Field = ({ label, error, required, hint, children, htmlFor }) => (
  <div>
    <label className="label" htmlFor={htmlFor}>{label}{required && <span className="text-red-500"> *</span>}</label>
    {children}
    {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
  </div>
);

export function TeamLogo({ team, size = 40 }) {
  const style = { width: size, height: size };
  if (team?.logo) return <img src={team.logo} alt="" style={style} className="shrink-0 rounded-lg bg-slate-100 object-cover" />;
  const initials = (team?.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div style={{ ...style, fontSize: size * 0.38 }} className="flex shrink-0 items-center justify-center rounded-lg bg-navy-700 font-bold text-pitch-400" aria-hidden>
      {initials}
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  if (pages <= 1) return total ? <p className="mt-3 text-center text-xs text-slate-500">{total} result{total === 1 ? '' : 's'}</p> : null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
      <span>Page {page} of {pages} ({total} total)</span>
      <div className="flex gap-2">
        <button className="btn btn-outline !px-3 !py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <button className="btn btn-outline !px-3 !py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

const STATUS_CONFIGS = {
  live: {
    className: 'bg-red-500/10 text-red-600 border border-red-500/30 shadow-xs shadow-red-500/10',
    dot: 'bg-red-600',
    pulse: true,
    label: 'LIVE',
  },
  completed: {
    className: 'bg-emerald-500/10 text-emerald-700 border border-emerald-500/30 shadow-xs shadow-emerald-500/10',
    dot: 'bg-emerald-600',
    pulse: false,
    label: 'COMPLETED',
  },
  pending: {
    className: 'bg-amber-500/15 text-amber-800 border border-amber-400/50 shadow-xs',
    dot: 'bg-amber-500',
    pulse: false,
    label: 'UPCOMING · PENDING',
  },
  scheduled: {
    className: 'bg-blue-500/10 text-blue-700 border border-blue-500/30 shadow-xs',
    dot: 'bg-blue-600',
    pulse: false,
    label: 'UPCOMING',
  },
  declined: {
    className: 'bg-rose-500/10 text-rose-700 border border-rose-300 shadow-xs',
    dot: 'bg-rose-600',
    pulse: false,
    label: 'OPPONENT DECLINED',
  },
  abandoned: {
    className: 'bg-slate-500/10 text-slate-600 border border-slate-300',
    dot: 'bg-slate-400',
    pulse: false,
    label: 'ABANDONED',
  },
};

export const StatusBadge = ({ status }) => {
  const conf = STATUS_CONFIGS[status] || STATUS_CONFIGS.scheduled;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide transition ${conf.className}`}>
      {conf.pulse ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
        </span>
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${conf.dot}`} />
      )}
      {conf.label}
    </span>
  );
};


/** Resizes a picked image in the browser so only a small data URL is sent to the server. */
export function resizeImage(file, max = 256, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file is not a valid image'));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function ImagePicker({ value, onChange, label = 'Add image', size = 72, round }) {
  const ref = useRef();
  const [err, setErr] = useState('');
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setErr(''); onChange(await resizeImage(f)); } catch (x) { setErr(x.message); }
  };
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => ref.current.click()} style={{ width: size, height: size }} className={`flex shrink-0 items-center justify-center overflow-hidden border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-blue-400 ${round ? 'rounded-full' : 'rounded-xl'}`} aria-label={label}>
        {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6" />}
      </button>
      <div className="text-xs text-slate-500">
        <button type="button" onClick={() => ref.current.click()} className="font-semibold text-blue-600 hover:underline">{value ? 'Change' : label}</button>
        {value && <button type="button" onClick={() => onChange('')} className="ml-3 text-slate-500 hover:text-red-600">Remove</button>}
        {err && <p className="text-red-600">{err}</p>}
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={pick} />
    </div>
  );
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
 
export function DropdownSelect({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Select option',
  disabled = false,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  clearable = false,
  error = false,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('touchstart', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('touchstart', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const normalizedOptions = options.map((opt) => {
    if (Array.isArray(opt)) {
      return { value: opt[0], label: opt[1] ?? String(opt[0]) };
    }
    if (typeof opt === 'object' && opt !== null) {
      return { value: opt.value, label: opt.label ?? String(opt.value), badge: opt.badge, icon: opt.icon };
    }
    return { value: opt, label: String(opt) };
  });

  const selectedOption = normalizedOptions.find((opt) => String(opt.value ?? '') === String(value ?? ''));
  const hasEmptyOption = normalizedOptions.some((opt) => opt.value === '' || opt.value == null);

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`input flex w-full items-center justify-between text-left ${error ? 'input-error' : ''} ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${buttonClassName}`}
      >
        <span className={`break-words text-left flex-1 min-w-0 pr-2 ${!selectedOption && (value === '' || value === undefined) ? 'text-slate-400' : 'text-slate-900 font-bold'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className={`absolute left-0 top-full z-50 mt-1 max-h-60 w-full min-w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-black/5 ${menuClassName}`}>
          {clearable && !hasEmptyOption && placeholder && (
            <div
              onClick={() => { onChange(''); setOpen(false); }}
              className="cursor-pointer px-3.5 py-2 text-sm text-slate-400 hover:bg-slate-50 transition border-b border-slate-100"
            >
              {placeholder}
            </div>
          )}
          {normalizedOptions.map((opt, idx) => {
            const isSelected = String(opt.value ?? '') === String(value ?? '');
            return (
              <div
                key={`${String(opt.value)}_${idx}`}
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-sm transition ${
                  isSelected ? 'bg-pitch-50 font-bold text-pitch-900' : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                  <span className="break-words whitespace-normal text-left flex-1 leading-snug">{opt.label}</span>
                  {opt.badge && <span className="badge bg-pitch-100 text-pitch-800 text-[10px] shrink-0">{opt.badge}</span>}
                </div>
                {isSelected && <Check className="h-4 w-4 text-pitch-600 shrink-0 ml-2" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

