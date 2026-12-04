import { memo } from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { Activity, Cpu, Radio } from 'lucide-react';

// Once you download a .lottie or .json from LottieFiles into src/assets/,
// uncomment the line below and pass `src={heroLottie}` to <DotLottieReact />:
// import heroLottie from '../assets/logistics-hero.lottie';

function HeroAnimation({ src = null }) {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-blue-600/20 via-cyan-500/10 to-emerald-500/15 blur-2xl" />

      <div className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/70 p-6 shadow-2xl backdrop-blur-sm">
        <div className="mb-4 flex items-center justify-between border-b border-slate-800/80 pb-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-2 font-medium text-emerald-400">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Redis Stream Active
          </span>
          <span className="font-mono text-[11px] text-slate-500">swiftwake:scan-events</span>
        </div>

        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800/60 bg-slate-950/60 p-4">
          {src ? (
            <DotLottieReact
              src={src}
              loop
              autoplay
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="animate-float-slow flex flex-col items-center text-center">
              <svg
                viewBox="0 0 240 140"
                className="h-36 w-60 text-blue-400"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M24 102 C 70 30, 170 30, 216 102"
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <path
                  d="M24 102 C 70 30, 130 35, 162 62"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="24" cy="102" r="7" fill="#0f172a" stroke="#3b82f6" strokeWidth="2.5" />
                <circle cx="162" cy="62" r="12" fill="#38bdf8" fillOpacity="0.18" />
                <circle cx="162" cy="62" r="6" fill="#38bdf8" />
                <circle cx="216" cy="102" r="7" fill="#0f172a" stroke="#10b981" strokeWidth="2.5" />
              </svg>
              <p className="mt-1 text-xs font-medium text-slate-300">
                Drop your <span className="font-mono text-blue-400">.lottie</span> file into{' '}
                <span className="font-mono text-slate-400">src/assets/</span>
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-blue-400" />
              <span>Cache</span>
            </div>
            <p className="mt-1 font-semibold text-slate-200">60s TTL</p>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Radio className="h-3.5 w-3.5 text-cyan-400" />
              <span>Worker</span>
            </div>
            <p className="mt-1 font-semibold text-slate-200">XAUTOCLAIM</p>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>Audit</span>
            </div>
            <p className="mt-1 font-semibold text-slate-200">Postgres</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(HeroAnimation);