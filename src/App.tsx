import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Users } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GameOverModal } from './components/GameOverModal';
import { TitleOverlay } from './components/TitleOverlay';
import { CHARACTER_SCHEMES, COURT_H, COURT_W } from './game/constants';
import { PktballEngine } from './game/engine';
import { renderGame } from './game/renderer';
import { sound } from './game/sound';
import { CharacterId, HudSnapshot } from './game/types';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PktballEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new PktballEngine();
  }

  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('jake');
  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());

  // Sync HUD at ~20Hz or on state transitions without causing React churn at 60fps
  useEffect(() => {
    const engine = engineRef.current!;
    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const loop = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      engine.update(dt);

      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (canvas && stage) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = stage.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderGame(ctx, engine, rect.width, rect.height);
        }
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 50) {
        hudSyncAccum = 0;
        setHud(engine.getHudSnapshot());
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Keyboard support
  useEffect(() => {
    const engine = engineRef.current!;
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (engine.phase === 'PLAYING' || engine.phase === 'PAUSED') {
          engine.togglePause();
          setHud(engine.getHudSnapshot());
        }
        return;
      }
      engine.setKey(e.code, true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      engine.setKey(e.code, false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const toCourtCoords = useCallback((clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return { x: COURT_W / 2, y: COURT_H / 2 };
    const rect = stage.getBoundingClientRect();
    const scale = Math.min(rect.width / COURT_W, rect.height / COURT_H);
    const offsetX = (rect.width - COURT_W * scale) / 2;
    const offsetY = (rect.height - COURT_H * scale) / 2;
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (engineRef.current!.phase !== 'PLAYING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCourtCoords(e.clientX, e.clientY);
    engineRef.current!.startPointer(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (engineRef.current!.phase !== 'PLAYING') return;
    const pt = toCourtCoords(e.clientX, e.clientY);
    engineRef.current!.movePointer(pt.x, pt.y);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    engineRef.current!.endPointer();
  };

  const handleSelectCharacter = (id: CharacterId) => {
    sound.unlock();
    sound.playClick();
    setSelectedCharacter(id);
    engineRef.current!.character = id;
    setHud(engineRef.current!.getHudSnapshot());
  };

  const handleStart = () => {
    sound.unlock();
    sound.playClick();
    engineRef.current!.startNewGame(selectedCharacter);
    setHud(engineRef.current!.getHudSnapshot());
  };

  const handleTogglePause = () => {
    sound.playClick();
    engineRef.current!.togglePause();
    setHud(engineRef.current!.getHudSnapshot());
  };

  const handleToggleMute = () => {
    sound.muted = !sound.muted;
    if (!sound.muted) {
      sound.unlock();
      sound.playClick();
    }
    setHud(engineRef.current!.getHudSnapshot());
  };

  const handleBackToMenu = () => {
    sound.playClick();
    engineRef.current!.phase = 'TITLE';
    setHud(engineRef.current!.getHudSnapshot());
  };

  const scheme = CHARACTER_SCHEMES[hud.character];

  return (
    <main
      className="relative flex h-dvh w-screen items-center justify-center overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: scheme.bg01 }}
    >
      {/* Subtle outer turf stripe pattern on wide desktop screens */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: `repeating-linear-gradient(0deg, ${scheme.bg03} 0px, ${scheme.bg03} 44px, transparent 44px, transparent 88px)`,
        }}
      />

      {/* Centered Portrait Arcade Court Stage (2:3 aspect ratio matching 320x480) */}
      <div
        ref={stageRef}
        className="relative h-full w-full max-w-[540px] sm:h-[94dvh] sm:max-h-[860px] sm:w-auto sm:aspect-[2/3] sm:rounded-3xl sm:border-4 sm:border-white/85 sm:shadow-[0_18px_50px_rgba(0,0,0,0.38)] overflow-hidden"
        style={{ backgroundColor: scheme.bg02 }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full touch-none cursor-crosshair"
        />

        {/* In-game HUD */}
        {hud.phase !== 'TITLE' && (
          <GameHud hud={hud} onTogglePause={handleTogglePause} onToggleMute={handleToggleMute} />
        )}

        {/* Title / 2-Character Select */}
        {hud.phase === 'TITLE' && (
          <TitleOverlay
            selectedCharacter={selectedCharacter}
            highScore={hud.highScore}
            bestRally={hud.bestRally}
            onSelectCharacter={handleSelectCharacter}
            onStart={handleStart}
          />
        )}

        {/* Pause Overlay */}
        {hud.phase === 'PAUSED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-5 backdrop-blur-[2px]">
            <div
              className="w-full max-w-[290px] rounded-3xl border-4 border-white p-5 text-center shadow-[0_10px_0_rgba(0,0,0,0.38)]"
              style={{ backgroundColor: scheme.uiBG }}
            >
              <h2 className="font-display text-3xl font-bold text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.35)]">
                PAUSED
              </h2>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="font-display flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-3 text-lg font-bold text-white shadow-[0_5px_0_rgba(0,0,0,0.32)] active:translate-y-1 transition-all cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: '#F8C433', textShadow: '0 2px 0 rgba(112,47,4,0.85)' }}
                >
                  <Play className="h-5 w-5 fill-white" />
                  <span>RESUME</span>
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  className="font-display flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-2.5 text-sm font-bold text-white shadow-[0_4px_0_rgba(0,0,0,0.28)] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: scheme.bg04 }}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>RESTART</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackToMenu}
                  className="font-display flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-white py-2.5 text-sm font-bold text-white shadow-[0_4px_0_rgba(0,0,0,0.28)] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: scheme.bg01 }}
                >
                  <Users className="h-4 w-4" />
                  <span>CHARACTERS</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {hud.phase === 'GAMEOVER' && (
          <GameOverModal hud={hud} onRestart={handleStart} onBackToMenu={handleBackToMenu} />
        )}
      </div>
    </main>
  );
}

export default App;
