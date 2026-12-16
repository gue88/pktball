import { Crown, RotateCcw, Users } from 'lucide-react';
import { CHARACTER_SCHEMES } from '../game/constants';
import { HudSnapshot } from '../game/types';

interface GameOverModalProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onBackToMenu: () => void;
}

export function GameOverModal({ hud, onRestart, onBackToMenu }: GameOverModalProps) {
  const scheme = CHARACTER_SCHEMES[hud.character];

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-5 backdrop-blur-[2px]">
      <div
        className="w-full max-w-[320px] rounded-3xl border-4 border-white p-5 text-center shadow-[0_10px_0_rgba(0,0,0,0.38)]"
        style={{ backgroundColor: scheme.uiBG }}
      >
        <h2 className="font-display text-3xl font-bold text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.35)]">
          GAME OVER
        </h2>

        {hud.isNewHighScore && (
          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#F8C433] drop-shadow-[0_2px_0_rgba(0,0,0,0.4)]">
            <Crown className="h-4 w-4 fill-[#F8C433]" />
            <span>NEW HIGH SCORE!</span>
          </div>
        )}

        {/* Primary Score Display */}
        <div
          className="mt-4 rounded-2xl border-[3px] border-white py-3 px-4"
          style={{ backgroundColor: scheme.bg04 }}
        >
          <div className="text-[11px] font-bold tracking-wider text-white/75">FINAL SCORE</div>
          <div className="font-display font-mono-num mt-0.5 text-5xl font-bold text-white">
            {hud.score}
          </div>
          <div className="mt-2 flex items-center justify-center gap-3 text-xs font-bold text-white/90">
            <span className="font-mono-num">Best {hud.highScore}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">Rally {hud.bestRally}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{hud.goalsScored} Goals</span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="font-display flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-3 text-lg font-bold text-white shadow-[0_5px_0_rgba(0,0,0,0.32)] active:translate-y-1 active:shadow-[0_1px_0_rgba(0,0,0,0.32)] transition-all cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: '#F8C433', textShadow: '0 2px 0 rgba(112,47,4,0.85)' }}
          >
            <RotateCcw className="h-5 w-5" />
            <span>PLAY AGAIN</span>
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="font-display flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-2.5 text-sm font-bold text-white shadow-[0_4px_0_rgba(0,0,0,0.28)] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: scheme.bg04 }}
          >
            <Users className="h-4 w-4" />
            <span>CHANGE CHARACTER</span>
          </button>
        </div>
      </div>
    </div>
  );
}
