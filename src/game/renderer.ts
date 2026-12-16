import { CENTER_X, CENTER_Y, CHARACTER_SCHEMES, COURT_H, COURT_W, GAME_SETTINGS, POWERUP_LABELS } from './constants';
import { PktballEngine } from './engine';
import { ColorScheme } from './types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function renderGame(ctx: CanvasRenderingContext2D, engine: PktballEngine, width: number, height: number) {
  const scheme = CHARACTER_SCHEMES[engine.character];
  const scale = Math.min(width / COURT_W, height / COURT_H);
  const offsetX = (width - COURT_W * scale) / 2;
  const offsetY = (height - COURT_H * scale) / 2;

  ctx.save();
  // Outer surround matching bg01
  ctx.fillStyle = scheme.bg01;
  ctx.fillRect(0, 0, width, height);

  ctx.translate(offsetX + engine.cameraShakeX * scale, offsetY + engine.cameraShakeY * scale);
  ctx.scale(scale, scale);

  // Clip to court bounds
  ctx.beginPath();
  ctx.rect(0, 0, COURT_W, COURT_H);
  ctx.clip();

  // 1. Court turf & stripes
  drawCourt(ctx, engine, scheme);

  // 2. Scuffs & bounce marks
  drawScuffsAndParticles(ctx, engine, 'ground');

  // 3. Practice / Safety shields
  drawShieldWalls(ctx, engine);

  // 4. Middle side walls & midpoint triangular nubs
  drawWallsAndNubs(ctx, engine, scheme);

  // 5. Power-up pickups
  drawPickups(ctx, engine);

  // 6. Goal flash cascade
  if (engine.goalFlashTimerMs > 0) {
    drawGoalFlash(ctx, engine, scheme);
  }

  // 7. Player aim ring & directional arrow (energyBall.lu)
  if (engine.phase === 'PLAYING' && engine.player.charging) {
    drawAimIndicator(ctx, engine, scheme);
  }

  // 8. Characters (AI top, Player bottom)
  drawPKTBot(ctx, engine);
  drawHumanCharacter(ctx, engine, scheme);

  // 9. Ball trail & ball + 2.5D shadow
  drawBall(ctx, engine, scheme);

  // 10. Foreground particles & floating callouts
  drawScuffsAndParticles(ctx, engine, 'air');
  drawCallouts(ctx, engine);

  // 11. Subtle opening serve prompt before first hit
  if (engine.phase === 'PLAYING' && !engine.firstHitDone) {
    drawServePrompt(ctx, engine, scheme);
  }

  // 12. Screen flash on big hit / goal
  if (engine.screenFlashAlpha > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${engine.screenFlashAlpha})`;
    ctx.fillRect(0, 0, COURT_W, COURT_H);
  }

  ctx.restore();
}

function drawCourt(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  // Base court color
  ctx.fillStyle = scheme.bg02;
  ctx.fillRect(0, 0, COURT_W, COURT_H);

  // Alternating horizontal lawn stripes (classic grass court look)
  const stripeCount = 12;
  const stripeH = COURT_H / stripeCount;
  ctx.fillStyle = scheme.bg03;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < stripeCount; i += 2) {
    ctx.fillRect(0, i * stripeH, COURT_W, stripeH);
  }
  ctx.globalAlpha = 1;

  // Outer edge bands at top and bottom (goal zones)
  ctx.fillStyle = scheme.goalline;
  ctx.globalAlpha = 0.32;
  ctx.fillRect(0, 0, COURT_W, 30);
  ctx.fillRect(0, COURT_H - 30, COURT_W, 30);
  ctx.globalAlpha = 1;

  // Ambient diagonal light sheen (boards.grass.lu)
  ctx.save();
  ctx.translate(CENTER_X, CENTER_Y);
  ctx.rotate((45 * Math.PI) / 180);
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.045;
  const sheenY1 = ((engine.sheenOffset % (COURT_H * 1.6)) - COURT_H * 0.8);
  ctx.fillRect(-COURT_H, sheenY1, COURT_H * 2, 34);
  ctx.fillRect(-COURT_H, sheenY1 - 120, COURT_H * 2, 16);
  ctx.restore();

  // Persistent court scuffs
  for (const s of engine.scuffMarks) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = scheme.bg04;
    ctx.globalAlpha = s.alpha;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.r, s.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Court lines (boardLines.lu: service lines at CENTER_Y ± 60, broken dashes + center line)
  ctx.fillStyle = scheme.lines;
  const lineW = COURT_W - GAME_SETTINGS.wallThickness * 2;
  const xStart = GAME_SETTINGS.wallThickness;

  // Center net line (subtle dashed)
  ctx.globalAlpha = 0.55;
  for (let x = xStart + 6; x < COURT_W - xStart - 10; x += 18) {
    drawRoundedRect(ctx, x, CENTER_Y - 1, 10, 2, 1);
    ctx.fill();
  }

  // Top & Bottom service lines at CENTER_Y ± 60
  ctx.globalAlpha = 0.9;
  const drawBrokenLine = (y: number) => {
    const gaps = [0.22, 0.54, 0.78];
    let cursor = xStart;
    for (const g of gaps) {
      const end = xStart + lineW * g - 6;
      if (end > cursor) {
        drawRoundedRect(ctx, cursor, y - 1.2, end - cursor, 2.4, 1.2);
        ctx.fill();
      }
      cursor = xStart + lineW * g + 6;
    }
    drawRoundedRect(ctx, cursor, y - 1.2, xStart + lineW - cursor, 2.4, 1.2);
    ctx.fill();
  };
  drawBrokenLine(CENTER_Y - GAME_SETTINGS.linesAt);
  drawBrokenLine(CENTER_Y + GAME_SETTINGS.linesAt);

  // Center service indicator triangles (scoreIndicatorArrow)
  const drawArrow = (x: number, y: number, dir: 1 | -1) => {
    ctx.beginPath();
    ctx.moveTo(x - 7, y);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 8 * dir);
    ctx.closePath();
    ctx.fill();
  };
  drawArrow(CENTER_X, CENTER_Y - GAME_SETTINGS.linesAt + 1.5, 1);
  drawArrow(CENTER_X, CENTER_Y + GAME_SETTINGS.linesAt - 1.5, -1);

  // Subtle side boundary markers in top/bottom open zones
  ctx.globalAlpha = 0.35;
  ctx.fillRect(GAME_SETTINGS.wallThickness - 1, 30, 2, 110);
  ctx.fillRect(COURT_W - GAME_SETTINGS.wallThickness - 1, 30, 2, 110);
  ctx.fillRect(GAME_SETTINGS.wallThickness - 1, COURT_H - 140, 2, 110);
  ctx.fillRect(COURT_W - GAME_SETTINGS.wallThickness - 1, COURT_H - 140, 2, 110);
  ctx.globalAlpha = 1;
}

function drawShieldWalls(ctx: CanvasRenderingContext2D, engine: PktballEngine) {
  const bottomShield = engine.practiceWallsActive || Boolean(engine.activePowerUps.safety);
  const topPractice = engine.practiceWallsActive;
  const flickering = engine.shieldFlickerMs > 0;

  if (bottomShield) {
    const isPowerShield = Boolean(engine.activePowerUps.safety);
    ctx.save();
    ctx.strokeStyle = flickering ? '#FFFFFF' : isPowerShield ? '#3EA9F5' : '#FFFFFF';
    ctx.lineWidth = flickering ? 6 : isPowerShield ? 4 : 2.5;
    ctx.globalAlpha = flickering ? 0.95 : isPowerShield ? 0.85 : 0.42;
    if (!isPowerShield) ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(GAME_SETTINGS.wallThickness, CENTER_Y + GAME_SETTINGS.wallLength * 0.5);
    ctx.lineTo(GAME_SETTINGS.wallThickness, COURT_H - 16);
    ctx.lineTo(COURT_W - GAME_SETTINGS.wallThickness, COURT_H - 16);
    ctx.lineTo(COURT_W - GAME_SETTINGS.wallThickness, CENTER_Y + GAME_SETTINGS.wallLength * 0.5);
    ctx.stroke();

    // Inner bright laser filament (walls.lu dual-stroke laser look)
    if (isPowerShield) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = flickering ? 1 : 0.75;
      ctx.stroke();
    }
    ctx.restore();
  }

  if (topPractice) {
    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = flickering ? 4 : 2;
    ctx.globalAlpha = flickering ? 0.85 : 0.28;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(GAME_SETTINGS.wallThickness, CENTER_Y - GAME_SETTINGS.wallLength * 0.5);
    ctx.lineTo(GAME_SETTINGS.wallThickness, 16);
    ctx.lineTo(COURT_W - GAME_SETTINGS.wallThickness, 16);
    ctx.lineTo(COURT_W - GAME_SETTINGS.wallThickness, CENTER_Y - GAME_SETTINGS.wallLength * 0.5);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWallsAndNubs(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const t = GAME_SETTINGS.wallThickness; // 10
  const halfLen = GAME_SETTINGS.wallLength * 0.5; // 95
  const topY = CENTER_Y - halfLen;
  const botY = CENTER_Y + halfLen;

  const drawSideWall = (isLeft: boolean) => {
    ctx.save();
    const shake = isLeft ? engine.wallShakeLeft : engine.wallShakeRight;
    ctx.translate(shake, 0);
    const xOuter = isLeft ? 0 : COURT_W;
    const xInner = isLeft ? t : COURT_W - t;
    const xCapTip = isLeft ? 4 : COURT_W - 4;
    const dir = isLeft ? 1 : -1;

    // Drop shadow
    ctx.fillStyle = scheme.shadow;
    ctx.beginPath();
    ctx.moveTo(xOuter, topY - 12);
    ctx.lineTo(xCapTip + 2 * dir, topY - 10);
    ctx.lineTo(xInner + 3 * dir, topY + 2);
    ctx.lineTo(xInner + 3 * dir, botY + 2);
    ctx.lineTo(xCapTip + 2 * dir, botY + 14);
    ctx.lineTo(xOuter, botY + 14);
    ctx.closePath();
    ctx.fill();

    // Main wall body (gentle tapered caps matching collision.ts)
    ctx.fillStyle = scheme.borders;
    ctx.beginPath();
    ctx.moveTo(xOuter, topY - 12);
    ctx.lineTo(xCapTip, topY - 12);
    ctx.lineTo(xInner, topY);
    ctx.lineTo(xInner, botY);
    ctx.lineTo(xCapTip, botY + 12);
    ctx.lineTo(xOuter, botY + 12);
    ctx.closePath();
    ctx.fill();

    // Inner accent bevel
    ctx.fillStyle = scheme.bg04;
    ctx.fillRect(isLeft ? 0 : COURT_W - 4, topY, 4, GAME_SETTINGS.wallLength);
    ctx.restore();
  };

  drawSideWall(true);
  drawSideWall(false);

  // Subtle midpoint triangular bumper nubs (matching compact 4px protrusion in collision.ts)
  const drawNub = (isLeft: boolean) => {
    ctx.save();
    const xBase = isLeft ? 0 : COURT_W;
    const scale = isLeft ? engine.nubLeftScale : engine.nubRightScale;
    const xTip = isLeft ? 14 * scale : COURT_W - 14 * scale;

    ctx.fillStyle = scheme.shadow;
    ctx.beginPath();
    ctx.moveTo(xBase, CENTER_Y - 9 * scale);
    ctx.lineTo(xTip, CENTER_Y + 2);
    ctx.lineTo(xBase, CENTER_Y + 13 * scale);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = scheme.borders;
    ctx.beginPath();
    ctx.moveTo(xBase, CENTER_Y - 10 * scale);
    ctx.lineTo(xTip, CENTER_Y);
    ctx.lineTo(xBase, CENTER_Y + 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawNub(true);
  drawNub(false);
}

function drawPickups(ctx: CanvasRenderingContext2D, engine: PktballEngine) {
  for (const p of engine.pickups) {
    const meta = POWERUP_LABELS[p.type];
    const pulse = 1 + Math.sin(p.pulsePhase) * 0.08;
    const fadeAlpha = p.lifeMs < 1500 ? Math.max(0.25, (Math.sin(p.lifeMs * 0.03) + 1) * 0.5) : 1;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.globalAlpha = fadeAlpha;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.arc(0, 4, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Outer white ring
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Colored core
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius - 3, 0, Math.PI * 2);
    ctx.fill();

    // Short label
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 7.5px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.short, 0, 0.5);

    ctx.restore();
  }
}

function drawGoalFlash(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const progress = 1 - engine.goalFlashTimerMs / 650;
  ctx.save();
  ctx.fillStyle = engine.goalFlashSide === -1 ? scheme.borders : scheme.ballFast;
  for (let i = 0; i < 6; i++) {
    const bandT = progress - i * 0.08;
    if (bandT > 0 && bandT < 0.6) {
      const alpha = (1 - bandT / 0.6) * 0.38;
      ctx.globalAlpha = alpha;
      const y = engine.goalFlashSide === -1 ? 16 + i * 26 : COURT_H - 36 - i * 26;
      ctx.fillRect(GAME_SETTINGS.wallThickness, y, COURT_W - GAME_SETTINGS.wallThickness * 2, 16);
    }
  }
  ctx.restore();
}

function drawAimIndicator(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const p = engine.player;
  const rad = (p.aimAngleDeg * Math.PI) / 180;
  const ringColor = p.blasterMode ? scheme.ballFast : '#FFFFFF';

  ctx.save();
  // Pulsing energy ring around player
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 6, 30, 0, Math.PI * 2);
  ctx.stroke();

  // Trailing directional aim arrow ahead of player
  const arrowDist = 42;
  const ax = p.x + Math.cos(rad) * arrowDist;
  const ay = p.y - 8 + Math.sin(rad) * arrowDist;

  ctx.translate(ax, ay);
  ctx.rotate(rad + Math.PI / 2);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ringColor;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(8, 5);
  ctx.lineTo(0, 1);
  ctx.lineTo(-8, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHumanCharacter(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const p = engine.player;
  const isJen = engine.character === 'jen';

  ctx.save();
  ctx.translate(p.x, p.y);

  // Soft shadow
  ctx.fillStyle = scheme.shadow;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.ellipse(0, 11, 18 * p.scaleX, 8 * p.scaleY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.scale(p.scaleX, p.scaleY);

  // Racket / Paddle arm
  const swingProgress = p.swingAnimMs > 0 ? 1 - p.swingAnimMs / 170 : 0;
  const paddleAngle = p.charging
    ? -0.85
    : p.swingAnimMs > 0
      ? -0.85 + swingProgress * 2.1 * p.swingSide
      : 0.45;

  ctx.save();
  ctx.translate(15 * p.swingSide, -4);
  ctx.rotate(paddleAngle);
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -4, -22, 12, 16, 6);
  ctx.fill();
  ctx.fillStyle = p.blasterMode ? scheme.ballFast : scheme.characterAccent;
  drawRoundedRect(ctx, -2, -20, 8, 12, 4);
  ctx.fill();
  ctx.restore();

  // Body / Head (chunky PKTBALL outline style)
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = scheme.characterMain;
  ctx.beginPath();
  ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
  ctx.fill();

  if (isJen) {
    // Jen's pink hair bangs & sporty visor band
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(0, -3, 14.5, Math.PI, Math.PI * 2);
    ctx.fill();
    // Visor / headband
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, -13, -7, 26, 4.5, 2.2);
    ctx.fill();
  } else {
    // Jake's sporty headband & hair tuft
    ctx.fillStyle = '#FF534D';
    drawRoundedRect(ctx, -14, -8, 28, 5.5, 2.5);
    ctx.fill();
    // Little hair tuft on top
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.moveTo(-6, -13);
    ctx.lineTo(0, -21);
    ctx.lineTo(6, -13);
    ctx.closePath();
    ctx.fill();
  }

  // Face & ball-tracking eyes
  const lookAngle = Math.atan2(engine.ball.y - p.y, engine.ball.x - p.x);
  const eyeOffX = Math.cos(lookAngle) * 1.8;
  const eyeOffY = Math.sin(lookAngle) * 1.8;

  if (p.isBlinking) {
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -1);
    ctx.lineTo(-3, -1);
    ctx.moveTo(3, -1);
    ctx.lineTo(7, -1);
    ctx.stroke();
  } else {
    // Eye whites
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5, -1, 3.6, 0, Math.PI * 2);
    ctx.arc(5, -1, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Pupils tracking ball
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(-5 + eyeOffX, -1 + eyeOffY, 1.9, 0, Math.PI * 2);
    ctx.arc(5 + eyeOffX, -1 + eyeOffY, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth expression
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (p.expression === 'happy') {
    ctx.arc(0, 4, 4.5, 0.1 * Math.PI, 0.9 * Math.PI);
  } else if (p.expression === 'shock') {
    ctx.fillStyle = '#1E293B';
    ctx.arc(0, 6, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(-3.5, 5.5);
    ctx.quadraticCurveTo(0, 7.5, 3.5, 5.5);
  }
  ctx.stroke();

  ctx.restore();
}

function drawPKTBot(ctx: CanvasRenderingContext2D, engine: PktballEngine) {
  const ai = engine.ai;
  const scheme = CHARACTER_SCHEMES[engine.character];

  ctx.save();
  ctx.translate(ai.x, ai.y);

  // Soft shadow
  ctx.fillStyle = scheme.shadow;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.ellipse(0, 11, 19 * ai.scaleX, 8 * ai.scaleY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.scale(ai.scaleX, ai.scaleY);

  // Antenna
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(0, -23);
  ctx.stroke();
  ctx.fillStyle = ai.charging ? '#FF5147' : '#38BDF8';
  ctx.beginPath();
  ctx.arc(0, -24, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Paddle arm
  const swingProgress = ai.swingAnimMs > 0 ? 1 - ai.swingAnimMs / 170 : 0;
  const paddleAngle = ai.swingAnimMs > 0 ? 0.8 - swingProgress * 2.0 : -0.4;
  ctx.save();
  ctx.translate(-16, 4);
  ctx.rotate(paddleAngle);
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -6, 4, 12, 16, 6);
  ctx.fill();
  ctx.fillStyle = '#EF4444';
  drawRoundedRect(ctx, -4, 6, 8, 12, 4);
  ctx.fill();
  ctx.restore();

  // Robot square-rounded chassis
  ctx.fillStyle = '#1E293B';
  drawRoundedRect(ctx, -18.5, -16.5, 37, 33, 10);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, -16.5, -14.5, 33, 29, 8.5);
  ctx.fill();

  ctx.fillStyle = '#CBD5E1';
  drawRoundedRect(ctx, -14.5, -12.5, 29, 25, 7);
  ctx.fill();

  // Dark visor screen
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(ctx, -11.5, -6, 23, 12, 4);
  ctx.fill();

  // LED eyes tracking ball
  const lookAngle = Math.atan2(engine.ball.y - ai.y, engine.ball.x - ai.x);
  const eyeOffX = Math.cos(lookAngle) * 1.8;
  const eyeOffY = Math.sin(lookAngle) * 1.5;

  ctx.fillStyle = ai.expression === 'lose' ? '#F87171' : ai.expression === 'happy' ? '#34D399' : '#38BDF8';
  if (ai.isBlinking) {
    ctx.fillRect(-8, -0.5, 5, 1.5);
    ctx.fillRect(3, -0.5, 5, 1.5);
  } else if (ai.expression === 'lose') {
    ctx.font = '800 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('X', -5, 0);
    ctx.fillText('X', 5, 0);
  } else {
    ctx.beginPath();
    ctx.arc(-5 + eyeOffX, 0 + eyeOffY, 2.7, 0, Math.PI * 2);
    ctx.arc(5 + eyeOffX, 0 + eyeOffY, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const b = engine.ball;
  if (!b.active) return;

  // Motion trail
  for (let i = b.trail.length - 1; i >= 0; i--) {
    const tr = b.trail[i];
    ctx.save();
    ctx.globalAlpha = tr.alpha;
    ctx.fillStyle = tr.color;
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2.5D Shadow on court surface
  const shadowScale = Math.max(0.55, 1 - b.height * 0.008);
  ctx.save();
  ctx.translate(b.x, b.y + 8 + b.height * 0.25);
  ctx.scale(shadowScale, shadowScale * 0.7);
  ctx.fillStyle = scheme.shadow;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Ball visual position lifted by 2.5D height
  const drawY = b.y - b.height * 0.45;
  ctx.save();
  ctx.translate(b.x, drawY);
  ctx.rotate((b.visualRotDeg * Math.PI) / 180);
  ctx.scale(b.squashX, b.squashY);

  // Outer outline
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, 0, b.radius + 2, 0, Math.PI * 2);
  ctx.fill();

  // Ball fill (flash white on hit, fast red on perfect/high speed, yellow-lime tennis ball otherwise)
  if (b.flashTimerMs > 0) {
    ctx.fillStyle = '#FFFFFF';
  } else if (b.perfect || b.multiplier >= 1.85) {
    ctx.fillStyle = scheme.ballFast;
  } else if (engine.activePowerUps.fast) {
    ctx.fillStyle = '#A1DD6F';
  } else {
    ctx.fillStyle = '#D9F99D';
  }
  ctx.beginPath();
  ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
  ctx.fill();

  // Tennis ball seam
  if (b.flashTimerMs <= 0) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-b.radius * 0.55, 0, b.radius * 0.65, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.radius * 0.55, 0, b.radius * 0.65, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
  }

  ctx.restore();
}

function drawScuffsAndParticles(ctx: CanvasRenderingContext2D, engine: PktballEngine, layer: 'ground' | 'air') {
  for (const p of engine.particles) {
    const isGround = p.kind === 'scuff' || p.kind === 'ring';
    if ((layer === 'ground' && !isGround) || (layer === 'air' && isGround)) continue;

    ctx.save();
    ctx.globalAlpha = p.alpha;
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'scuff') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size, p.size * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'line') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation || 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(0, -1.5, p.length || 12, 3);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawCallouts(ctx: CanvasRenderingContext2D, engine: PktballEngine) {
  for (const c of engine.callouts) {
    const t = c.lifeMs / c.maxLifeMs;
    const alpha = t < 0.25 ? t / 0.25 : 1;
    const pop = t > 0.85 ? 1 + (1 - t) * 2.2 : 1;

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.scale * pop, c.scale * pop);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 18px "Fredoka", sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = c.stroke;
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);

    if (c.subtext) {
      ctx.font = '700 10px "Fredoka", sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeText(c.subtext, 0, 16);
      ctx.fillStyle = '#F8C433';
      ctx.fillText(c.subtext, 0, 16);
    }
    ctx.restore();
  }
}

function drawServePrompt(ctx: CanvasRenderingContext2D, engine: PktballEngine, scheme: ColorScheme) {
  const pulse = 0.65 + Math.sin(performance.now() * 0.005) * 0.3;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.font = '700 11px "Fredoka", sans-serif';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = scheme.bg04;
  const msg = engine.player.charging ? 'RELEASE TO SWING!' : 'DRAG TO MOVE · RELEASE TO HIT';
  ctx.strokeText(msg, CENTER_X, CENTER_Y + 72);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(msg, CENTER_X, CENTER_Y + 72);
  ctx.restore();
}
