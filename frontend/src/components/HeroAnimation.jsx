import { memo } from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import HeroMotion from '../assets/HeroMotion.lottie?url';

function HeroAnimation({ src = HeroMotion }) {
  return (
    <div className="flex h-80 w-full items-center justify-center">
      <DotLottieReact
        src={src}
        loop
        autoplay
        className="h-full w-full object-contain mix-blend-multiply"
      />
    </div>
  );
}

export default memo(HeroAnimation);