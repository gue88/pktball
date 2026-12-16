export type CharacterId = 'jake' | 'jen';

export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export type PowerUpType =
  | 'bigBall'
  | 'fast' // Snail Ball (slow-mo)
  | 'curl' // Curve Ball
  | 'blaster'
  | 'safety' // Shields
  | 'extraBall';

export interface ColorScheme {
  id: CharacterId;
  name: string;
  tagline: string;
  uiBG: string;
  bg01: string; // Outer turf / surround
  bg02: string; // Inner court light stripe
  bg03: string; // Inner court dark stripe
  bg04: string; // Deep accent / UI shadow
  goalline: string;
  shadow: string;
  lines: string;
  borders: string;
  highScore: string;
  ballFast: string;
  thumbpeg: string;
  buttonPrimary: string;
  buttonPrimaryShadow: string;
  characterMain: string;
  characterSecondary: string;
  characterAccent: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface BallState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angleDeg: number; // Movement direction in degrees (0 = right, 90 = down, 270 = up)
  visualRotDeg: number;
  speed: number;
  baseSpeed: number;
  multiplier: number;
  specialMultiplier: number;
  hitMultiplier: number;
  spin: number; // Degrees/frame curve
  radius: number;
  baseRadius: number;
  served: boolean;
  waitingToServe: boolean;
  serveTimerMs: number;
  fromHuman: boolean;
  fromAI: boolean;
  perfect: boolean;
  perfectTracers: boolean;
  blaster: number;
  hits: number;
  canScore: boolean;
  flashTimerMs: number;
  justCollidedMs: number;
  squashX: number;
  squashY: number;
  // 2.5D height bounce arc
  height: number; // 0 = ground, up to ~50
  bounceTimerMs: number;
  bounceDurationMs: number;
  bouncePhase: 'up' | 'down' | 'none';
  trail: Array<{ x: number; y: number; r: number; alpha: number; color: string }>;
}

export interface PlayerState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  aimEaseX: number; // Lagged x for aim arrow (energyBall.lu)
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  scaleX: number;
  scaleY: number;
  charging: boolean;
  swingFrames: number; // safetyFrames = 5
  swingAnimMs: number;
  swingSide: 1 | -1;
  hitCooldownMs: number;
  expression: 'normal' | 'happy' | 'shock';
  expressionTimerMs: number;
  blinkTimerMs: number;
  isBlinking: boolean;
  blasterMode: boolean;
  aimAngleDeg: number;
}

export interface AIState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  scaleX: number;
  scaleY: number;
  xp: number;
  maxSpeed: number;
  charging: boolean;
  swingAnimMs: number;
  hitCooldownMs: number;
  expression: 'normal' | 'happy' | 'lose';
  expressionTimerMs: number;
  blinkTimerMs: number;
  isBlinking: boolean;
  aimJitterX: number;
  reactionDelayMs: number;
  slower: boolean;
}

export interface PowerUpPickup {
  id: number;
  type: PowerUpType;
  label: string;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  pulsePhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
  kind: 'dust' | 'spark' | 'ring' | 'scuff' | 'line';
  rotation?: number;
  length?: number;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  color: string;
  stroke: string;
  scale: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  character: CharacterId;
  score: number;
  highScore: number;
  bestRally: number;
  currentRally: number;
  lives: number;
  maxExtraBalls: number;
  multiplier: number;
  multiplierProgress: number; // 0..1 remaining time
  isNewHighScore: boolean;
  activePowerUps: Partial<Record<PowerUpType, number>>; // remaining ms
  shieldsActive: boolean;
  muted: boolean;
  totalHits: number;
  goalsScored: number;
  firstHitDone: boolean;
}
