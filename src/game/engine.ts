import {
  ColliderBody,
  CollisionContext,
  CollisionWorld,
  createCourtColliders,
  enforceMinVerticalAngle,
} from './collision';
import {
  CENTER_X,
  CENTER_Y,
  COURT_H,
  COURT_W,
  GAME_SETTINGS,
  POWERUP_LABELS,
  getEndlessTableValue,
} from './constants';
import { sound } from './sound';
import {
  AIState,
  BallState,
  CharacterId,
  FloatingCallout,
  GamePhase,
  HudSnapshot,
  Particle,
  PlayerState,
  PowerUpPickup,
  PowerUpType,
} from './types';

const LS_HIGH_SCORE = 'pktball_endless_high_score_v1';
const LS_BEST_RALLY = 'pktball_endless_best_rally_v1';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

function smallestAngleDiff(targetDeg: number, sourceDeg: number): number {
  let diff = ((targetDeg - sourceDeg + 180) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export class PktballEngine {
  public phase: GamePhase = 'TITLE';
  public character: CharacterId = 'jake';

  public score = 0;
  public baseScore = 0;
  public highScore = 0;
  public bestRally = 0;
  public currentRally = 0;
  public lives = GAME_SETTINGS.initialLives;
  public lifeMultiplier = 1;
  public scoreMultiplier = 1;
  public multiplierTimerMs = 0;
  public isNewHighScore = false;
  public totalHits = 0;
  public goalsScored = 0;
  public firstHitDone = false;
  public practiceWallsActive = true;

  public nextLifeMilestoneIdx = 0;

  public hitPauseMs = 0;
  public screenFlashAlpha = 0;
  public cameraShakeX = 0;
  public cameraShakeY = 0;
  public cameraShakeMs = 0;
  public cameraShakeMag = 0;
  public goalFlashTimerMs = 0;
  public goalFlashSide: 1 | -1 = -1;

  // Collision & walls.lu / nubs.lu feedback state
  public bottomSafetyLives = 0;
  public wallShakeLeft = 0;
  public wallShakeRight = 0;
  public nubLeftScale = 1;
  public nubRightScale = 1;
  public shieldFlickerMs = 0;
  private collisionWorld = new CollisionWorld();
  private staticBodies: ColliderBody[] = [];
  private practiceTopIds: string[] = [];
  private practiceBottomIds: string[] = [];

  public ball!: BallState;
  public player!: PlayerState;
  public ai!: AIState;

  public particles: Particle[] = [];
  public callouts: FloatingCallout[] = [];
  public pickups: PowerUpPickup[] = [];
  public activePowerUps: Partial<Record<PowerUpType, number>> = {};

  private pickupSpawnTimerMs = 6500;
  private nextId = 1;

  // Input state
  private pointerActive = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private playerStartX = CENTER_X;
  private playerStartY = CENTER_Y + 120;
  private keysDown = new Set<string>();
  private keyCharging = false;

  // Background ambient sheen stripes
  public sheenOffset = 0;
  public scuffMarks: Array<{ x: number; y: number; r: number; rot: number; alpha: number }> = [];

  constructor() {
    this.highScore = Number(localStorage.getItem(LS_HIGH_SCORE) || '0') || 0;
    this.bestRally = Number(localStorage.getItem(LS_BEST_RALLY) || '0') || 0;
    this.initScuffMarks();
    this.initCollisionWorld();
    this.resetEntities();
  }

  private initCollisionWorld() {
    const { bodies, practiceTopIds, practiceBottomIds } = createCourtColliders({
      onWallFlicker: () => {
        this.shieldFlickerMs = 150;
      },
      onNubBounce: (side) => {
        if (side === 'left') this.nubLeftScale = 1.32;
        else this.nubRightScale = 1.32;
      },
    });
    this.staticBodies = bodies;
    this.practiceTopIds = practiceTopIds;
    this.practiceBottomIds = practiceBottomIds;
    this.collisionWorld.setStaticBodies(bodies);
    this.syncPracticeAndSafetyColliders();
  }

  private syncPracticeAndSafetyColliders() {
    const topEnabled = this.practiceWallsActive;
    const botEnabled = this.practiceWallsActive || Boolean(this.activePowerUps.safety);

    for (const body of this.staticBodies) {
      if (this.practiceTopIds.includes(body.id)) {
        body.active = topEnabled;
        body.isSensor = !topEnabled;
      } else if (this.practiceBottomIds.includes(body.id)) {
        body.active = botEnabled;
        body.isSensor = !botEnabled;
      }
    }
  }

  private initScuffMarks() {
    this.scuffMarks = [];
    for (let i = 0; i < 14; i++) {
      this.scuffMarks.push({
        x: 24 + Math.random() * (COURT_W - 48),
        y: 55 + Math.random() * (COURT_H - 110),
        r: 4 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        alpha: 0.08 + Math.random() * 0.08,
      });
    }
  }

  private resetEntities() {
    this.player = {
      x: CENTER_X,
      y: CENTER_Y + 125,
      targetX: CENTER_X,
      targetY: CENTER_Y + 125,
      aimEaseX: CENTER_X,
      prevX: CENTER_X,
      prevY: CENTER_Y + 125,
      vx: 0,
      vy: 0,
      scaleX: 1,
      scaleY: 1,
      charging: false,
      swingFrames: 0,
      swingAnimMs: 0,
      swingSide: 1,
      hitCooldownMs: 0,
      expression: 'normal',
      expressionTimerMs: 0,
      blinkTimerMs: 2200,
      isBlinking: false,
      blasterMode: false,
      aimAngleDeg: 270,
    };

    const startXP = getEndlessTableValue(GAME_SETTINGS.aiXP, 0);
    const startAISpeed = getEndlessTableValue(GAME_SETTINGS.aiSpeed, startXP);

    this.ai = {
      x: CENTER_X,
      y: 78,
      targetX: CENTER_X,
      targetY: 78,
      scaleX: 1,
      scaleY: 1,
      xp: startXP,
      maxSpeed: startAISpeed,
      charging: false,
      swingAnimMs: 0,
      hitCooldownMs: 0,
      expression: 'normal',
      expressionTimerMs: 0,
      blinkTimerMs: 1800,
      isBlinking: false,
      aimJitterX: 0,
      reactionDelayMs: 0,
      slower: false,
    };

    this.spawnBall(-1);
  }

  public startNewGame(char: CharacterId) {
    this.character = char;
    this.score = 0;
    this.baseScore = 0;
    this.currentRally = 0;
    this.lives = GAME_SETTINGS.initialLives;
    this.lifeMultiplier = 1;
    this.scoreMultiplier = 1;
    this.multiplierTimerMs = 0;
    this.isNewHighScore = false;
    this.totalHits = 0;
    this.goalsScored = 0;
    this.firstHitDone = false;
    this.practiceWallsActive = true;
    this.bottomSafetyLives = 999;
    this.nextLifeMilestoneIdx = 0;
    this.hitPauseMs = 0;
    this.screenFlashAlpha = 0;
    this.cameraShakeMs = 0;
    this.goalFlashTimerMs = 0;
    this.wallShakeLeft = 0;
    this.wallShakeRight = 0;
    this.nubLeftScale = 1;
    this.nubRightScale = 1;
    this.shieldFlickerMs = 0;
    this.particles = [];
    this.callouts = [];
    this.pickups = [];
    this.activePowerUps = {};
    this.pickupSpawnTimerMs = 5500;
    this.pointerActive = false;
    this.keyCharging = false;

    this.syncPracticeAndSafetyColliders();
    this.collisionWorld.setDynamicBodies([]);
    this.collisionWorld.resetContacts();
    this.resetEntities();
    this.phase = 'PLAYING';
  }

  public spawnBall(directionToSide: 1 | -1) {
    const baseSpeed = getEndlessTableValue(GAME_SETTINGS.ballStartSpeeds, this.baseScore);
    const radius = GAME_SETTINGS.ballSize * GAME_SETTINGS.ballScale;
    // Serve slightly angled from center toward the target side
    const baseDeg = directionToSide === 1 ? 90 : 270;
    const spread = (Math.random() * 2 - 1) * 16;
    const angleDeg = normalizeDeg(baseDeg + spread);
    const rad = degToRad(angleDeg);

    this.collisionWorld.resetContacts();
    this.ball = {
      active: true,
      x: CENTER_X + (Math.random() * 36 - 18),
      y: CENTER_Y,
      vx: Math.cos(rad) * baseSpeed,
      vy: Math.sin(rad) * baseSpeed,
      angleDeg,
      visualRotDeg: angleDeg - 90,
      speed: baseSpeed,
      baseSpeed,
      multiplier: 1,
      specialMultiplier: 1,
      hitMultiplier: 1,
      spin: 0,
      radius,
      baseRadius: radius,
      served: false,
      waitingToServe: true,
      serveTimerMs: 650,
      fromHuman: false,
      fromAI: false,
      perfect: false,
      perfectTracers: false,
      blaster: 1,
      hits: 0,
      canScore: true,
      flashTimerMs: 0,
      justCollidedMs: 0,
      squashX: 1,
      squashY: 1,
      height: 18.7,
      bounceTimerMs: 0,
      bounceDurationMs: 400,
      bouncePhase: 'down',
      trail: [],
    };
  }

  public startPointer(courtX: number, courtY: number) {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.pointerActive = true;
    this.pointerStartX = courtX;
    this.pointerStartY = courtY;
    this.playerStartX = this.player.x;
    this.playerStartY = this.player.y;
    this.player.charging = true;
  }

  public movePointer(courtX: number, courtY: number) {
    if (this.phase !== 'PLAYING' || !this.pointerActive) return;
    const dx = (courtX - this.pointerStartX) * GAME_SETTINGS.humanSensitivity;
    const dy = (courtY - this.pointerStartY) * GAME_SETTINGS.humanSensitivity;
    this.player.targetX = clamp(this.playerStartX + dx, 18, COURT_W - 18);
    this.player.targetY = clamp(this.playerStartY + dy, CENTER_Y + 26, COURT_H - 18);
  }

  public endPointer() {
    if (!this.pointerActive) return;
    this.pointerActive = false;
    if (this.phase !== 'PLAYING') return;
    this.triggerPlayerSwing();
  }

  public setKey(code: string, down: boolean) {
    if (down) {
      sound.unlock();
      this.keysDown.add(code);
      if ((code === 'Space' || code === 'Enter') && this.phase === 'PLAYING' && !this.keyCharging) {
        this.keyCharging = true;
        this.player.charging = true;
      }
    } else {
      this.keysDown.delete(code);
      if ((code === 'Space' || code === 'Enter') && this.keyCharging) {
        this.keyCharging = false;
        if (this.phase === 'PLAYING') {
          this.triggerPlayerSwing();
        }
      }
    }
  }

  public triggerPlayerSwing() {
    this.player.charging = false;
    this.player.swingFrames = GAME_SETTINGS.safetyFrames + 1;
    this.player.swingAnimMs = 170;
    this.player.swingSide = this.ball.x < this.player.x ? 1 : -1;
    sound.playSwoosh();
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
    }
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      character: this.character,
      score: this.score,
      highScore: this.highScore,
      bestRally: this.bestRally,
      currentRally: this.currentRally,
      lives: this.lives,
      maxExtraBalls: GAME_SETTINGS.maxExtraBalls,
      multiplier: this.scoreMultiplier,
      multiplierProgress:
        this.scoreMultiplier > 1 ? clamp(this.multiplierTimerMs / GAME_SETTINGS.multiplierDurationMs, 0, 1) : 0,
      isNewHighScore: this.isNewHighScore,
      activePowerUps: { ...this.activePowerUps },
      shieldsActive: Boolean(this.activePowerUps.safety),
      muted: sound.muted,
      totalHits: this.totalHits,
      goalsScored: this.goalsScored,
      firstHitDone: this.firstHitDone,
    };
  }

  public update(dtMs: number) {
    const dt = Math.min(dtMs, 34); // cap frame delta to avoid tunneling on tab switch
    this.sheenOffset = (this.sheenOffset + dt * 0.018) % (COURT_H * 2);

    if (this.phase !== 'PLAYING') {
      this.updateAmbientAnimations(dt);
      return;
    }

    // Update camera shake & screen flash even during hitstop!
    this.updateEffects(dt);

    // 45ms hitstop pause (hitPauseTime in gameSettings.lu)
    if (this.hitPauseMs > 0) {
      this.hitPauseMs -= dt;
      return;
    }

    const dtSec = dt / 1000;
    const frameScale = dt / 16.6667;

    // Power-up timers
    this.updatePowerUps(dt);

    // Multiplier decay timer
    if (this.scoreMultiplier > 1) {
      this.multiplierTimerMs -= dt;
      if (this.multiplierTimerMs <= 0) {
        this.scoreMultiplier = 1;
        this.multiplierTimerMs = 0;
      }
    }

    // Keyboard movement
    this.updateKeyboardMovement(dtSec);

    // Smooth player position (humanEase = 0.18)
    const pEase = 1 - Math.pow(1 - GAME_SETTINGS.humanEase, frameScale);
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.x += (this.player.targetX - this.player.x) * pEase;
    this.player.y += (this.player.targetY - this.player.y) * pEase;
    this.player.vx = this.player.x - this.player.prevX;
    this.player.vy = this.player.y - this.player.prevY;

    // Lagged aim arrow (energyBall.lu arrowEase = 0.2)
    const aEase = 1 - Math.pow(1 - GAME_SETTINGS.arrowEase, frameScale);
    this.player.aimEaseX += (this.player.x - this.player.aimEaseX) * aEase;
    const aimDx = this.player.x - this.player.aimEaseX;
    const rawAimDeg = normalizeDeg(radToDeg(Math.atan2(-55, aimDx * 1.45)));
    const diffFromUp = smallestAngleDiff(rawAimDeg, 270);
    this.player.aimAngleDeg = normalizeDeg(270 + clamp(diffFromUp, -52, 52));

    // Recover player scale & timers
    this.player.scaleX += (1 - this.player.scaleX) * 0.22 * frameScale;
    this.player.scaleY += (1 - this.player.scaleY) * 0.22 * frameScale;
    if (this.player.swingAnimMs > 0) this.player.swingAnimMs -= dt;
    if (this.player.hitCooldownMs > 0) this.player.hitCooldownMs -= dt;
    if (this.player.expressionTimerMs > 0) {
      this.player.expressionTimerMs -= dt;
      if (this.player.expressionTimerMs <= 0) this.player.expression = 'normal';
    }
    this.updateBlink(this.player, dt);

    // Update AI
    this.updateAI(dt, dtSec, frameScale);

    // Update Ball
    this.updateBall(dt, dtSec, frameScale);

    // Check player hit (either active swing frames OR fast forward swipe while charging)
    this.checkPlayerHit();

    // Update pickups
    this.updatePickups(dt);

    // Update particles & callouts
    this.updateParticles(dt);
    this.updateCallouts(dt);
  }

  private updateAmbientAnimations(dt: number) {
    this.updateEffects(dt);
    this.updateParticles(dt);
    this.updateCallouts(dt);
    this.updateBlink(this.player, dt);
    this.updateBlink(this.ai, dt);
  }

  private updateBlink(entity: { blinkTimerMs: number; isBlinking: boolean }, dt: number) {
    entity.blinkTimerMs -= dt;
    if (entity.blinkTimerMs <= 0) {
      if (entity.isBlinking) {
        entity.isBlinking = false;
        entity.blinkTimerMs = 1800 + Math.random() * 2400;
      } else {
        entity.isBlinking = true;
        entity.blinkTimerMs = 110;
      }
    }
  }

  private updateEffects(dt: number) {
    const decay = Math.min(1, dt / 16.6667);
    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 0.0032);
    }
    if (this.goalFlashTimerMs > 0) {
      this.goalFlashTimerMs = Math.max(0, this.goalFlashTimerMs - dt);
    }
    if (this.shieldFlickerMs > 0) {
      this.shieldFlickerMs = Math.max(0, this.shieldFlickerMs - dt);
    }
    this.wallShakeLeft *= Math.pow(0.72, decay);
    if (Math.abs(this.wallShakeLeft) < 0.05) this.wallShakeLeft = 0;
    this.wallShakeRight *= Math.pow(0.72, decay);
    if (Math.abs(this.wallShakeRight) < 0.05) this.wallShakeRight = 0;
    this.nubLeftScale += (1 - this.nubLeftScale) * 0.22 * decay;
    this.nubRightScale += (1 - this.nubRightScale) * 0.22 * decay;

    if (this.cameraShakeMs > 0) {
      this.cameraShakeMs -= dt;
      const ratio = clamp(this.cameraShakeMs / 180, 0, 1);
      this.cameraShakeX = (Math.random() * 2 - 1) * this.cameraShakeMag * ratio;
      this.cameraShakeY = (Math.random() * 2 - 1) * this.cameraShakeMag * ratio;
    } else {
      this.cameraShakeX = 0;
      this.cameraShakeY = 0;
    }
  }

  private updateKeyboardMovement(dtSec: number) {
    let kx = 0;
    let ky = 0;
    if (this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA')) kx -= 1;
    if (this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD')) kx += 1;
    if (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')) ky -= 1;
    if (this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      const speed = 340;
      this.player.targetX = clamp(this.player.targetX + (kx / len) * speed * dtSec, 18, COURT_W - 18);
      this.player.targetY = clamp(this.player.targetY + (ky / len) * speed * dtSec, CENTER_Y + 26, COURT_H - 18);
    }
  }

  private updatePowerUps(dt: number) {
    const keys = Object.keys(this.activePowerUps) as PowerUpType[];
    for (const k of keys) {
      const rem = this.activePowerUps[k];
      if (rem !== undefined) {
        const next = rem - dt;
        if (next <= 0) {
          delete this.activePowerUps[k];
          if (k === 'bigBall' && this.ball) {
            this.ball.radius = this.ball.baseRadius;
          }
          if (k === 'blaster') {
            this.player.blasterMode = false;
          }
          if (k === 'safety') {
            this.bottomSafetyLives = 0;
            this.syncPracticeAndSafetyColliders();
            sound.playShieldsDown();
          }
        } else {
          this.activePowerUps[k] = next;
        }
      }
    }

    // Spawn pickups periodically once rally has started
    if (this.firstHitDone && this.pickups.length < 1) {
      this.pickupSpawnTimerMs -= dt;
      if (this.pickupSpawnTimerMs <= 0) {
        this.spawnRandomPickup();
        this.pickupSpawnTimerMs = 8500 + Math.random() * 5500;
      }
    }
  }

  private spawnRandomPickup() {
    const pool: PowerUpType[] = ['bigBall', 'fast', 'curl', 'blaster', 'safety'];
    if (this.lives < GAME_SETTINGS.maxExtraBalls + 1 && Math.random() < 0.22) {
      pool.push('extraBall');
    }
    const type = pool[Math.floor(Math.random() * pool.length)];
    const x = 55 + Math.random() * (COURT_W - 110);
    const y = CENTER_Y + (Math.random() * 110 - 55);
    this.pickups.push({
      id: this.nextId++,
      type,
      label: POWERUP_LABELS[type].short,
      x,
      y,
      radius: 15,
      lifeMs: 9000,
      pulsePhase: 0,
    });
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.lifeMs -= dt;
      p.pulsePhase += dt * 0.006;

      if (p.lifeMs <= 0) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private syncPickupColliders() {
    if (!this.firstHitDone || this.pickups.length === 0) {
      this.collisionWorld.setDynamicBodies([]);
      return;
    }
    const bodies: ColliderBody[] = this.pickups.map((p) => ({
      id: `pickup-${p.id}`,
      active: true,
      isSensor: true,
      powerUp: true,
      shape: { kind: 'circle', x: p.x, y: p.y, radius: p.radius },
      get: () => {
        const idx = this.pickups.findIndex((item) => item.id === p.id);
        if (idx !== -1) {
          const [collected] = this.pickups.splice(idx, 1);
          this.activatePowerUp(collected);
        }
      },
    }));
    this.collisionWorld.setDynamicBodies(bodies);
  }

  private activatePowerUp(p: PowerUpPickup) {
    sound.playPowerUp();
    const meta = POWERUP_LABELS[p.type];
    this.addCallout(meta.title, undefined, p.x, p.y - 10, '#FFFFFF', meta.color, 1.05);
    this.spawnRing(p.x, p.y, meta.color);

    if (p.type === 'extraBall') {
      if (this.lives < GAME_SETTINGS.maxExtraBalls + 1) {
        this.lives += 1;
      } else {
        this.addScore(15);
      }
      return;
    }

    this.activePowerUps[p.type] = 6500;
    if (p.type === 'bigBall') {
      this.ball.radius = this.ball.baseRadius * 1.75;
    } else if (p.type === 'blaster') {
      this.player.blasterMode = true;
    } else if (p.type === 'safety') {
      this.bottomSafetyLives = 999;
      this.syncPracticeAndSafetyColliders();
      sound.playShieldsUp();
    }
  }

  private updateAI(dt: number, dtSec: number, frameScale: number) {
    this.ai.scaleX += (1 - this.ai.scaleX) * 0.22 * frameScale;
    this.ai.scaleY += (1 - this.ai.scaleY) * 0.22 * frameScale;
    if (this.ai.swingAnimMs > 0) this.ai.swingAnimMs -= dt;
    if (this.ai.hitCooldownMs > 0) this.ai.hitCooldownMs -= dt;
    if (this.ai.expressionTimerMs > 0) {
      this.ai.expressionTimerMs -= dt;
      if (this.ai.expressionTimerMs <= 0) this.ai.expression = 'normal';
    }
    this.updateBlink(this.ai, dt);

    // Update AI XP dynamically from gameSettings.aiXP
    this.ai.xp = getEndlessTableValue(GAME_SETTINGS.aiXP, this.baseScore);
    let aiSpeedScale = getEndlessTableValue(GAME_SETTINGS.aiSpeed, this.ai.xp);
    if (this.activePowerUps.bigBall || this.activePowerUps.fast || this.activePowerUps.curl) {
      aiSpeedScale *= 0.65;
    }
    if (this.ai.slower) {
      aiSpeedScale *= 0.72;
    }

    const maxPxPerSec = aiSpeedScale * 26;

    if (this.ball.active && !this.ball.waitingToServe) {
      const ballGoingUp = this.ball.vy < 0;
      const inTopHalf = this.ball.y < CENTER_Y + 45;

      if (ballGoingUp && inTopHalf) {
        this.ai.charging = this.ball.y < CENTER_Y - 15;
        // Predict X slightly ahead
        const timeToReach = Math.max(0, (this.ai.y - this.ball.y) / Math.min(-30, this.ball.vy));
        let predictedX = this.ball.x + this.ball.vx * Math.min(0.32, timeToReach * 0.55) + this.ai.aimJitterX;
        predictedX = clamp(predictedX, 26, COURT_W - 26);
        this.ai.targetX = predictedX;

        // Step forward or back depending on ball speed
        const desiredY = this.ball.y < 140 ? clamp(this.ball.y - 26, 48, 125) : 78;
        this.ai.targetY = desiredY;
      } else {
        this.ai.charging = false;
        // Return toward center court waiting stance
        this.ai.targetX = CENTER_X + (this.ball.x - CENTER_X) * 0.25;
        this.ai.targetY = 74;
      }
    } else {
      this.ai.charging = false;
      this.ai.targetX = CENTER_X;
      this.ai.targetY = 74;
    }

    const dx = this.ai.targetX - this.ai.x;
    const dy = this.ai.targetY - this.ai.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.5) {
      const step = Math.min(dist, maxPxPerSec * dtSec);
      this.ai.x += (dx / dist) * step;
      this.ai.y += (dy / dist) * step;
    }
    this.ai.x = clamp(this.ai.x, 22, COURT_W - 22);
    this.ai.y = clamp(this.ai.y, 44, CENTER_Y - 36);

    // AI hit check
    if (
      this.ball.active &&
      !this.ball.waitingToServe &&
      this.ai.hitCooldownMs <= 0 &&
      this.ball.vy < 0 &&
      this.ball.y < CENTER_Y - 10
    ) {
      const hitDist = Math.hypot(this.ball.x - this.ai.x, this.ball.y - (this.ai.y + 10));
      const strikeRange = 28 + this.ball.radius;
      if (hitDist <= strikeRange) {
        this.performAIHit();
      }
    }
  }

  private performAIHit() {
    this.ai.hitCooldownMs = 260;
    this.ai.swingAnimMs = 170;
    this.ai.charging = false;
    this.ai.scaleX = 1.28;
    this.ai.scaleY = 0.78;
    this.ai.aimJitterX = (Math.random() * 2 - 1) * (20 - Math.min(14, this.ai.xp * 8));

    // Aim downward toward player's half (90 deg = straight down)
    const maxSpread = 32 + Math.min(20, this.ai.xp * 10);
    // Slightly aim away from player's current X at higher XP
    const awayFromPlayer = this.player.x < CENTER_X ? 1 : -1;
    const tacticalBias = Math.random() < 0.65 ? awayFromPlayer * (10 + Math.random() * 22) : (Math.random() * 2 - 1) * maxSpread;
    const returnAngle = clamp(90 + tacticalBias, 48, 132);

    const isPerfect = this.ai.xp >= 1.2 && Math.random() < 0.18;
    this.applyBallHit(returnAngle, false, isPerfect, this.ai.x, this.ai.y + 12);
  }

  private checkPlayerHit() {
    if (!this.ball.active || this.player.hitCooldownMs > 0) return;

    const hitCenterY = this.player.y - 12;
    const dist = Math.hypot(this.ball.x - this.player.x, this.ball.y - hitCenterY);
    const strikeRange = 32 + this.ball.radius;

    // Allow hit if player has active swingFrames OR player moves fast upward into ball
    const playerSpeed = Math.hypot(this.player.vx, this.player.vy);
    const swipingUp = this.player.charging && playerSpeed > 5.5 && this.player.vy < -1.5;

    if (dist <= strikeRange && (this.player.swingFrames > 0 || swipingUp)) {
      // Determine if shot is a Power Smash (perfectSpeed or Blaster power-up)
      const isPerfect = playerSpeed > GAME_SETTINGS.perfectSpeed * 0.45 || this.player.blasterMode;
      // Blend player's drag aim angle with subtle contact offset for great feel
      const contactOffset = clamp((this.ball.x - this.player.x) * 0.75, -20, 20);
      const finalAngle = normalizeDeg(270 + clamp(smallestAngleDiff(this.player.aimAngleDeg, 270) + contactOffset, -54, 54));

      this.player.swingFrames = 0;
      this.player.hitCooldownMs = 230;
      this.player.scaleX = 1.28;
      this.player.scaleY = 0.78;
      this.player.expression = 'happy';
      this.player.expressionTimerMs = 450;

      if (!this.firstHitDone) {
        this.firstHitDone = true;
        this.practiceWallsActive = false;
        if (!this.activePowerUps.safety) {
          this.bottomSafetyLives = 0;
          sound.playShieldsDown();
        }
        this.syncPracticeAndSafetyColliders();
      }

      this.applyBallHit(finalAngle, true, isPerfect, this.player.x, hitCenterY);
    }

    if (this.player.swingFrames > 0) {
      this.player.swingFrames -= 1;
    }
  }

  private applyBallHit(angleDeg: number, fromHuman: boolean, isPerfect: boolean, hitX: number, hitY: number) {
    this.ball.waitingToServe = false;
    this.ball.served = true;
    this.ball.fromHuman = fromHuman;
    this.ball.fromAI = !fromHuman;
    this.ball.angleDeg = angleDeg;
    this.ball.visualRotDeg = angleDeg - 90;
    this.ball.perfect = isPerfect;
    this.ball.hits += 1;
    this.ball.hitMultiplier = 1;
    this.ball.flashTimerMs = 110;
    this.ball.squashX = 1.3;
    this.ball.squashY = 0.76;

    // Spin curve: curve ball power-up or angled perfect smash
    if (this.activePowerUps.curl) {
      this.ball.spin = (Math.random() < 0.5 ? -1 : 1) * 0.95;
    } else if (isPerfect && Math.abs(smallestAngleDiff(angleDeg, fromHuman ? 270 : 90)) > 12) {
      this.ball.spin = Math.sign(smallestAngleDiff(angleDeg, fromHuman ? 270 : 90)) * 0.25;
    } else {
      this.ball.spin = 0;
    }

    // Ball multiplier progression from ball.lu & gameSettings.lu
    if (this.ball.multiplier < 1.2) {
      this.ball.multiplier += 0.08;
    } else {
      this.ball.multiplier += isPerfect ? 0.1 : 0.05;
    }
    this.ball.multiplier = Math.min(GAME_SETTINGS.maxBallMultiplier, this.ball.multiplier);
    this.ball.perfectTracers = this.ball.multiplier >= 1.85 || isPerfect;

    this.ball.specialMultiplier = isPerfect ? (this.player.blasterMode && fromHuman ? GAME_SETTINGS.blasterMultiplier : 1.32) : 1;

    // 2.5D bounce arc reset
    this.ball.height = 6;
    this.ball.bouncePhase = 'up';
    this.ball.bounceTimerMs = 0;
    this.ball.bounceDurationMs = Math.max(180, 380 / this.ball.multiplier);

    // Hitstop + camera shake + particles + SFX
    this.hitPauseMs = GAME_SETTINGS.hitPauseTimeMs;
    this.spawnHitDust(hitX, hitY, angleDeg, isPerfect);
    this.spawnRing(hitX, hitY, isPerfect ? '#FF5147' : '#FFFFFF');

    if (isPerfect) {
      this.screenFlashAlpha = 0.28;
      this.triggerCameraShake(5.5, 160);
      sound.playHit(this.ball.multiplier, true);
    } else {
      this.triggerCameraShake(2.4, 90);
      sound.playHit(this.ball.multiplier, false);
    }

    if (fromHuman) {
      this.totalHits += 1;
      this.currentRally += 1;
      if (this.currentRally > this.bestRally) {
        this.bestRally = this.currentRally;
        localStorage.setItem(LS_BEST_RALLY, String(this.bestRally));
      }
      this.addScore(GAME_SETTINGS.hitPointsPerMode * this.scoreMultiplier);
    }
  }

  private addScore(points: number) {
    const prevScore = this.score;
    this.score += points;
    this.baseScore += points;

    // Check milestone extra life from gameSettings.livesAt
    while (
      this.nextLifeMilestoneIdx < GAME_SETTINGS.livesAt.length &&
      this.score >= GAME_SETTINGS.livesAt[this.nextLifeMilestoneIdx]
    ) {
      this.nextLifeMilestoneIdx += 1;
      if (this.lives < GAME_SETTINGS.maxExtraBalls + 1) {
        this.lives += 1;
        sound.playPowerUp();
        this.addCallout('+1 EXTRA BALL!', `${this.score} PTS`, CENTER_X, CENTER_Y - 30, '#FFFFFF', '#1F5A20', 1.15);
      }
    }

    if (this.score > this.highScore) {
      const justBrokeRecord = !this.isNewHighScore && prevScore > 0 && this.highScore > 0;
      this.highScore = this.score;
      this.isNewHighScore = true;
      localStorage.setItem(LS_HIGH_SCORE, String(this.highScore));
      if (justBrokeRecord) {
        sound.playNewHighScore();
        this.addCallout('NEW HIGH SCORE!', undefined, CENTER_X, CENTER_Y - 50, '#F8C433', '#702F04', 1.2);
      }
    }
  }

  private updateBall(dt: number, dtSec: number, frameScale: number) {
    if (!this.ball.active) return;

    if (this.ball.flashTimerMs > 0) this.ball.flashTimerMs -= dt;
    if (this.ball.justCollidedMs > 0) this.ball.justCollidedMs -= dt;
    this.ball.squashX += (1 - this.ball.squashX) * 0.25 * frameScale;
    this.ball.squashY += (1 - this.ball.squashY) * 0.25 * frameScale;

    if (this.ball.waitingToServe) {
      this.ball.serveTimerMs -= dt;
      if (this.ball.serveTimerMs <= 0) {
        this.ball.waitingToServe = false;
      } else {
        return;
      }
    }

    // Apply curve spin
    if (this.ball.spin !== 0) {
      this.ball.angleDeg = normalizeDeg(this.ball.angleDeg + this.ball.spin * frameScale);
      this.ball.visualRotDeg = this.ball.angleDeg - 90;
    }

    // Compute current effective speed
    let effectiveSpeed =
      this.ball.baseSpeed *
      this.ball.multiplier *
      this.ball.specialMultiplier *
      this.ball.hitMultiplier *
      this.lifeMultiplier;
    if (this.activePowerUps.fast) {
      effectiveSpeed *= GAME_SETTINGS.slowModeSpeed;
    }
    effectiveSpeed = Math.min(GAME_SETTINGS.maxSpeed, effectiveSpeed);
    this.ball.speed = effectiveSpeed;

    const rad = degToRad(this.ball.angleDeg);
    this.ball.vx = Math.cos(rad) * effectiveSpeed;
    this.ball.vy = Math.sin(rad) * effectiveSpeed;
    enforceMinVerticalAngle(this.ball);
    this.ball.angleDeg = normalizeDeg(radToDeg(Math.atan2(this.ball.vy, this.ball.vx)));
    this.ball.visualRotDeg = this.ball.angleDeg - 90;

    // Sync pickup colliders & step ball through collision.lu solver (sub-stepped to prevent tunneling)
    this.syncPickupColliders();
    const travelDist = effectiveSpeed * dtSec;
    const subSteps = Math.max(1, Math.ceil(travelDist / 6));
    const subDt = dtSec / subSteps;

    const ctx: CollisionContext = {
      ball: this.ball,
      canScore: this.ball.canScore,
      inPlay: this.ball.active,
      bottomSafetyLives: this.bottomSafetyLives,
      screenFlash: () => {
        this.screenFlashAlpha = Math.max(this.screenFlashAlpha, 0.16);
      },
      disableSafetyWalls: (side) => {
        if (side === 'bottom') {
          delete this.activePowerUps.safety;
          this.practiceWallsActive = false;
          this.bottomSafetyLives = 0;
          this.syncPracticeAndSafetyColliders();
          sound.playShieldsDown();
        }
      },
      ballCollide: (isPracticeWall, _nx, _ny, wallSide) => {
        if (this.ball.justCollidedMs <= 0) {
          this.ball.justCollidedMs = 100; // ball.lu collideTimer
          this.ball.hitMultiplier = Math.max(0.72, this.ball.hitMultiplier * 0.85);
          this.ball.flashTimerMs = 80;
          this.ball.squashX = 0.76;
          this.ball.squashY = 1.24;
          if (wallSide === 'left') this.wallShakeLeft = -4.5;
          if (wallSide === 'right') this.wallShakeRight = 4.5;

          if (isPracticeWall) {
            sound.playShieldBounce();
            this.spawnRing(this.ball.x, this.ball.y, '#3EA9F5');
          } else {
            sound.playWallHit();
            this.spawnRing(this.ball.x, this.ball.y, '#FFFFFF');
          }
        }
      },
      setScore: (delta) => {
        if (delta === 1) {
          this.onPlayerScored();
        } else {
          this.onAIScored();
        }
      },
      killBallOutOfBounds: () => {
        const onPlayerSide = this.ball.y >= CENTER_Y;
        if (onPlayerSide) {
          this.onAIScored();
        } else {
          this.onPlayerScored();
        }
      },
    };

    for (let step = 0; step < subSteps; step++) {
      if (!this.ball.active) break;
      this.ball.x += this.ball.vx * subDt;
      this.ball.y += this.ball.vy * subDt;
      this.collisionWorld.stepBall(ctx);
      this.bottomSafetyLives = ctx.bottomSafetyLives;
    }

    if (!this.ball.active) return;

    // 2.5D height bounce arc
    this.ball.bounceTimerMs += dt;
    const halfDur = this.ball.bounceDurationMs * 0.5;
    if (this.ball.bouncePhase === 'up') {
      const t = clamp(this.ball.bounceTimerMs / halfDur, 0, 1);
      // outQuad
      this.ball.height = 35.7 * (1 - (1 - t) * (1 - t));
      if (t >= 1) {
        this.ball.bouncePhase = 'down';
        this.ball.bounceTimerMs = 0;
      }
    } else if (this.ball.bouncePhase === 'down') {
      const t = clamp(this.ball.bounceTimerMs / halfDur, 0, 1);
      // inQuad
      this.ball.height = 35.7 * (1 - t * t);
      if (t >= 1) {
        this.ball.height = 0;
        this.ball.bounceTimerMs = 0;
        this.ball.bouncePhase = 'up';
        // Turf bounce mark & soft thud
        if (this.ball.x > 16 && this.ball.x < COURT_W - 16 && this.ball.y > 24 && this.ball.y < COURT_H - 24) {
          sound.playBounce();
          this.particles.push({
            x: this.ball.x,
            y: this.ball.y,
            vx: 0,
            vy: 0,
            size: this.ball.radius * 0.85,
            alpha: 0.25,
            lifeMs: 1400,
            maxLifeMs: 1400,
            color: '#000000',
            kind: 'scuff',
          });
        }
      }
    }

    // Motion trail
    if (this.ball.multiplier >= 1.2 || this.ball.perfectTracers) {
      this.ball.trail.unshift({
        x: this.ball.x,
        y: this.ball.y - this.ball.height * 0.35,
        r: this.ball.radius * (this.ball.perfect ? 1.05 : 0.85),
        alpha: this.ball.perfect ? 0.55 : 0.35,
        color: this.ball.perfect || this.ball.multiplier >= 1.85 ? '#FF5147' : '#FFFFFF',
      });
      if (this.ball.trail.length > 10) this.ball.trail.pop();
    } else if (this.ball.trail.length > 0) {
      this.ball.trail.pop();
    }
    for (const tr of this.ball.trail) {
      tr.alpha *= 0.84;
      tr.r *= 0.94;
    }
  }

  private onPlayerScored() {
    this.goalsScored += 1;
    this.scoreMultiplier = Math.min(GAME_SETTINGS.maxMultiplier, this.scoreMultiplier + 1);
    this.multiplierTimerMs = GAME_SETTINGS.multiplierDurationMs;

    const pts = GAME_SETTINGS.goalPointsPerMode * this.scoreMultiplier;
    this.addScore(pts);

    this.lifeMultiplier = Math.min(1, this.lifeMultiplier + GAME_SETTINGS.increaseLifeMultiplierBy);
    this.goalFlashSide = -1;
    this.goalFlashTimerMs = 650;
    this.screenFlashAlpha = 0.22;
    this.triggerCameraShake(6, 200);

    sound.playGoal(this.scoreMultiplier);
    sound.playVoiceChirp(true);

    this.player.expression = 'happy';
    this.player.expressionTimerMs = 900;
    this.ai.expression = 'lose';
    this.ai.expressionTimerMs = 900;

    this.addCallout('GOAL!', `+${pts}${this.scoreMultiplier > 1 ? ` (x${this.scoreMultiplier})` : ''}`, CENTER_X, CENTER_Y - 12, '#FFFFFF', '#1F5A20', 1.3);
    this.spawnGoalExplosion(clamp(this.ball.x, 30, COURT_W - 30), 22);

    // Respawn ball toward AI
    setTimeout(() => {
      if (this.phase === 'PLAYING') {
        this.spawnBall(-1);
      }
    }, 650);
  }

  private onAIScored() {
    this.lives -= 1;
    this.currentRally = 0;
    this.scoreMultiplier = 1;
    this.multiplierTimerMs = 0;
    this.lifeMultiplier = GAME_SETTINGS.reduceLifeMultiplierTo;

    this.goalFlashSide = 1;
    this.goalFlashTimerMs = 650;
    this.screenFlashAlpha = 0.32;
    this.triggerCameraShake(7.5, 240);

    sound.playLoseLife();
    sound.playVoiceChirp(false);

    this.player.expression = 'shock';
    this.player.expressionTimerMs = 950;
    this.ai.expression = 'happy';
    this.ai.expressionTimerMs = 950;

    this.spawnGoalExplosion(clamp(this.ball.x, 30, COURT_W - 30), COURT_H - 22);

    if (this.lives <= 0) {
      this.addCallout('OUT!', 'GAME OVER', CENTER_X, CENTER_Y, '#FFFFFF', '#8E2D2E', 1.25);
      setTimeout(() => {
        if (this.phase === 'PLAYING') {
          this.phase = 'GAMEOVER';
        }
      }, 700);
    } else {
      this.addCallout('POINT LOST', `${this.lives} ${this.lives === 1 ? 'BALL' : 'BALLS'} LEFT`, CENTER_X, CENTER_Y, '#FFFFFF', '#8E2D2E', 1.1);
      setTimeout(() => {
        if (this.phase === 'PLAYING') {
          this.spawnBall(1);
        }
      }, 750);
    }
  }

  private triggerCameraShake(mag: number, durationMs: number) {
    this.cameraShakeMag = Math.max(this.cameraShakeMag, mag);
    this.cameraShakeMs = Math.max(this.cameraShakeMs, durationMs);
  }

  private spawnHitDust(x: number, y: number, angleDeg: number, isPerfect: boolean) {
    const count = isPerfect ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() * 2 - 1) * 55;
      const a = degToRad(angleDeg + 180 + spread);
      const spd = 40 + Math.random() * (isPerfect ? 150 : 90);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * (isPerfect ? 6 : 4),
        alpha: 0.9,
        lifeMs: 260 + Math.random() * 240,
        maxLifeMs: 500,
        color: isPerfect && i % 2 === 0 ? '#FF5147' : '#FFFFFF',
        kind: 'dust',
      });
    }
  }

  private spawnGoalExplosion(x: number, y: number) {
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 6,
        alpha: 1,
        lifeMs: 320 + Math.random() * 280,
        maxLifeMs: 600,
        color: i % 3 === 0 ? '#F8C433' : '#FFFFFF',
        kind: 'line',
        rotation: a,
        length: 10 + Math.random() * 14,
      });
    }
    this.spawnRing(x, y, '#F8C433');
  }

  private spawnRing(x: number, y: number, color: string) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 10,
      alpha: 0.85,
      lifeMs: 240,
      maxLifeMs: 240,
      color,
      kind: 'ring',
    });
  }

  private addCallout(
    text: string,
    subtext: string | undefined,
    x: number,
    y: number,
    color: string,
    stroke: string,
    scale: number
  ) {
    this.callouts.push({
      id: this.nextId++,
      text,
      subtext,
      x,
      y,
      color,
      stroke,
      scale,
      lifeMs: 950,
      maxLifeMs: 950,
    });
  }

  private updateParticles(dt: number) {
    const dtSec = dt / 1000;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.lifeMs -= dt;
      if (p.lifeMs <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.size += dt * 0.16;
        p.alpha = clamp(p.lifeMs / p.maxLifeMs, 0, 1) * 0.8;
      } else if (p.kind === 'scuff') {
        p.alpha = (p.lifeMs / p.maxLifeMs) * 0.22;
      } else {
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.alpha = clamp(p.lifeMs / p.maxLifeMs, 0, 1);
      }
    }
  }

  private updateCallouts(dt: number) {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.lifeMs -= dt;
      c.y -= dt * 0.022;
      if (c.lifeMs <= 0) {
        this.callouts.splice(i, 1);
      }
    }
  }
}
