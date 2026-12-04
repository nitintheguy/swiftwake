import { memo } from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';

function HeroAnimation({ src = null }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex h-72 items-center justify-center rounded-xl bg-slate-50 p-4">
        {src ? (
          <DotLottieReact
            src={src}
            loop
            autoplay
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="text-center">
            <svg
              viewBox="0 0 240 110"
              className="mx-auto h-28 w-56 text-slate-800"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <line
                x1="28"
                y1="55"
                x2="212"
                y2="55"
                stroke="#cbd5e1"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <line
                x1="28"
                y1="55"
                x2="140"
                y2="55"
                stroke="#059669"
                strokeWidth="2.5"
              />
              <circle cx="28" cy="55" r="6" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
              <circle cx="140" cy="55" r="7" fill="#059669" />
              <circle cx="212" cy="55" r="6" fill="#ffffff" stroke="#64748b" strokeWidth="2" />
            </svg>
            <p className="mt-2 text-xs text-slate-500">
              Place your <span className="font-mono text-slate-700">.lottie</span> file in{' '}
              <span className="font-mono text-slate-700">src/assets/</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(HeroAnimation);