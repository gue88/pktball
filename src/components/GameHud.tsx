import { Crown, Pause, Play, Shield, Volume2, VolumeX } from 'lucide-react';
import { CHARACTER_SCHEMES, POWERUP_LABELS } from '../game/constants';
import { HudSnapshot, PowerUpType } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

export function GameHud({ hud, onTogglePause, onToggleMute }: GameHudProps) {
  const scheme = CHARACTER_SCHEMES[hud.character];
  const reserveBalls = Math.max(0, hud.lives - 1);
  const activeEntries = (Object.entries(hud.activePowerUps) as Array<[PowerUpType, number | undefined]>).filter(
    ([, v]) => v !== undefined && v > 0
  );

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar: Score + High Score left, Extra Balls + Controls right */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-2">
            <span
              className="font-display font-mono-num text-4xl font-bold leading-none tracking-tight text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.4)]"
            >
              {hud.score}
            </span>
            {hud.currentRally > 1 && (
              <span className="font-display text-xs font-bold text-white/90 drop-shadow-[0_2px_0_rgba(0,0,0,0.45)]">
                {hud.currentRally} RALLY
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-1.5 text-xs font-bold drop-shadow-[0_2px_0_rgba(0,0,0,0.45)]">
            <Crown className="h-3.5 w-3.5 text-[#F8C433]" fill="#F8C433" />
            <span className="font-mono-num text-[#F8C433]">{hud.highScore}</span>
            {hud.isNewHighScore && (
              <span className="text-[11px] font-extrabold text-white">NEW BEST</span>
            )}
          </div>
        </div>

        {/* Right: Extra balls & Pause / Mute */}
        <div className="flex items-center gap-2">
          {/* Reserve ball slots (maxExtraBalls = 2) */}
          <div className="flex items-center gap-1.5 mr-1" title="Extra Balls">
            {Array.from({ length: hud.maxExtraBalls }).map((_, idx) => {
              const filled = idx < reserveBalls;
              return (
                <div
                  key={idx}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white/80 shadow-sm transition-transform duration-150"
                  style={{
                    backgroundColor: filled ? '#D9F99D' : 'rgba(0,0,0,0.25)',
                    transform: filled ? 'scale(1)' : 'scale(0.85)',
                  }}
                >
                  {filled && <div className="h-2.5 w-2.5 rounded-full border border-white/80 bg-[#BEF264]" />}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-xl border-2 border-white text-white shadow-[0_3px_0_rgba(0,0,0,0.3)] active:translate-y-0.5 transition-transform cursor-pointer"
            style={{ backgroundColor: scheme.bg04 }}
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={hud.phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-xl border-2 border-white text-white shadow-[0_3px_0_rgba(0,0,0,0.3)] active:translate-y-0.5 transition-transform cursor-pointer"
              style={{ backgroundColor: scheme.bg04 }}
            >
              {hud.phase === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Left-edge Multiplier Bar (multiplierUI.lu) */}
      {hud.multiplier > 1 && hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute left-3 top-24 flex flex-col items-center gap-1">
          <div
            className="font-display font-mono-num flex h-9 w-9 items-center justify-center rounded-xl border-2 border-white text-sm font-bold text-white shadow-[0_3px_0_rgba(0,0,0,0.3)]"
            style={{ backgroundColor: scheme.bg04 }}
          >
            x{hud.multiplier}
          </div>
          <div className="h-20 w-2.5 overflow-hidden rounded-full border border-white/90 bg-black/30">
            <div
              className="w-full origin-bottom rounded-full transition-all duration-75"
              style={{
                height: `${Math.round(hud.multiplierProgress * 100)}%`,
                backgroundColor: '#F8C433',
              }}
            />
          </div>
        </div>
      )}

      {/* Active Power-Up Indicators */}
      {activeEntries.length > 0 && hud.phase === 'PLAYING' && (
        <div className="flex flex-wrap items-center justify-center gap-3 pb-1">
          {activeEntries.map(([type, remMs]) => {
            const meta = POWERUP_LABELS[type];
            return (
              <div
                key={type}
                className="flex items-center gap-1.5 rounded-lg border-2 border-white px-2.5 py-0.5 text-xs font-bold text-white shadow-sm"
                style={{ backgroundColor: meta.color }}
              >
                {type === 'safety' && <Shield className="h-3.5 w-3.5" />}
                <span className="whitespace-nowrap">{meta.title}</span>
                <span className="font-mono-num opacity-90">{Math.ceil((remMs || 0) / 1000)}s</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
