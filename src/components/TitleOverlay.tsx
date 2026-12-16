import { Crown, Play, Trophy } from 'lucide-react';
import { CHARACTER_SCHEMES } from '../game/constants';
import { CharacterId } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface TitleOverlayProps {
  selectedCharacter: CharacterId;
  highScore: number;
  bestRally: number;
  onSelectCharacter: (id: CharacterId) => void;
  onStart: () => void;
}

export function TitleOverlay({
  selectedCharacter,
  highScore,
  bestRally,
  onSelectCharacter,
  onStart,
}: TitleOverlayProps) {
  const scheme = CHARACTER_SCHEMES[selectedCharacter];

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 p-5 backdrop-blur-[2px]">
      <div
        className="w-full max-w-[330px] rounded-3xl border-4 border-white p-5 shadow-[0_10px_0_rgba(0,0,0,0.35)]"
        style={{ backgroundColor: scheme.uiBG }}
      >
        {/* Title */}
        <div className="text-center">
          <h1 className="font-display text-4xl font-bold tracking-tight text-white drop-shadow-[0_4px_0_rgba(0,0,0,0.35)]">
            PKTBALL
          </h1>
          <p className="mt-1 text-xs font-bold tracking-wide text-white/95">
            ENDLESS RALLY · VS PKTBOT
          </p>
        </div>

        {/* High Score & Best Rally strip (unboxed typographic metadata) */}
        {(highScore > 0 || bestRally > 0) && (
          <div className="mt-3 flex items-center justify-center gap-3 text-xs font-bold text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.3)]">
            <span className="flex items-center gap-1">
              <Crown className="h-3.5 w-3.5 text-[#F8C433]" fill="#F8C433" />
              <span className="font-mono-num">BEST {highScore}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Trophy className="h-3.5 w-3.5 text-white" />
              <span className="font-mono-num">{bestRally} RALLY</span>
            </span>
          </div>
        )}

        {/* 2 Character Selector */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {(['jake', 'jen'] as CharacterId[]).map((id) => {
            const char = CHARACTER_SCHEMES[id];
            const active = selectedCharacter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCharacter(id)}
                className={`flex flex-col items-center rounded-2xl border-[3px] p-3 transition-transform duration-150 cursor-pointer ${
                  active
                    ? 'border-white scale-[1.03] shadow-[0_5px_0_rgba(0,0,0,0.28)]'
                    : 'border-white/55 opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: active ? char.bg02 : char.bg01 }}
              >
                <div className={active ? 'animate-float-slow' : ''}>
                  <CharacterAvatar character={id} size={56} />
                </div>
                <span className="font-display mt-2 text-base font-bold text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.3)]">
                  {char.name}
                </span>
                <span className="mt-0.5 text-[10px] font-semibold text-white/90 text-center leading-tight">
                  {id === 'jake' ? 'Grass Court' : 'Mint Court'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Play CTA */}
        <button
          type="button"
          onClick={onStart}
          className="font-display mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-3 text-xl font-bold text-white shadow-[0_5px_0_rgba(0,0,0,0.32)] active:translate-y-1 active:shadow-[0_1px_0_rgba(0,0,0,0.32)] transition-all cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: '#F8C433', textShadow: '0 2px 0 rgba(112,47,4,0.85)' }}
        >
          <Play className="h-5 w-5 fill-white" />
          <span>PLAY ENDLESS</span>
        </button>

        {/* Crisp Controls Note */}
        <div className="mt-4 text-center text-[11px] font-semibold leading-relaxed text-white/95">
          <div>Hold &amp; drag to move · Release to swing</div>
          <div className="text-white/80">Desktop: Mouse drag or WASD / Arrows + Space</div>
        </div>
      </div>
    </div>
  );
}
