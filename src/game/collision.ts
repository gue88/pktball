import { CENTER_X, CENTER_Y, COURT_H, COURT_W, GAME_SETTINGS } from './constants';
import { BallState, Vec2 } from './types';

export type ColliderShape =
  | { kind: 'polygon'; vertices: Vec2[]; minX: number; maxX: number; minY: number; maxY: number }
  | { kind: 'circle'; x: number; y: number; radius: number };

export interface ColliderBody {
  id: string;
  active: boolean;
  isSensor: boolean;
  shape: ColliderShape;
  // Original collision.lu flags
  isBall?: boolean;
  collideWithBall?: boolean;
  isPracticeWall?: boolean;
  bottomSafety?: boolean;
  killsBall?: boolean;
  isTop?: boolean;
  isBottom?: boolean;
  powerUp?: boolean;
  // Extra metadata for visual reactions
  wallSide?: 'left' | 'right';
  nubSide?: 'left' | 'right';
  // Original collision.lu hooks
  ficker?: () => void;
  bounce?: () => void;
  get?: () => void;
  ballHit?: () => void;
}

export interface CollisionHit {
  nx: number;
  ny: number;
  depth: number;
}

export interface CollisionContext {
  ball: BallState;
  canScore: boolean;
  inPlay: boolean;
  bottomSafetyLives: number;
  screenFlash: () => void;
  disableSafetyWalls: (side: 'top' | 'bottom') => void;
  ballCollide: (isPracticeWall: boolean, nx: number, ny: number, wallSide?: 'left' | 'right') => void;
  setScore: (delta: 1 | -1) => void;
  killBallOutOfBounds: () => void;
}

export function makePolygonShape(vertices: Vec2[]): ColliderShape {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }
  return { kind: 'polygon', vertices, minX, maxX, minY, maxY };
}

export function rectToPolygon(
  x: number,
  y: number,
  w: number,
  h: number,
  anchorX = 0.5,
  anchorY = 0.5,
  rotationDeg = 0
): ColliderShape {
  const left = -anchorX * w;
  const right = (1 - anchorX) * w;
  const top = -anchorY * h;
  const bottom = (1 - anchorY) * h;

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const localPts: Vec2[] = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];

  const worldPts = localPts.map((p) => ({
    x: x + p.x * cos - p.y * sin,
    y: y + p.x * sin + p.y * cos,
  }));

  return makePolygonShape(worldPts);
}

function pointInConvexPolygon(px: number, py: number, verts: Vec2[]): boolean {
  let sign = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (Math.abs(cross) > 1e-6) {
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return false;
    }
  }
  return true;
}

export function testCirclePolygon(
  cx: number,
  cy: number,
  r: number,
  poly: Extract<ColliderShape, { kind: 'polygon' }>
): CollisionHit | null {
  if (cx + r < poly.minX || cx - r > poly.maxX || cy + r < poly.minY || cy - r > poly.maxY) {
    return null;
  }

  const verts = poly.vertices;
  const n = verts.length;
  let minDistSq = Infinity;
  let bestQx = cx;
  let bestQy = cy;
  let bestEdgeNx = 0;
  let bestEdgeNy = -1;

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 1e-8) continue;

    const t = Math.max(0, Math.min(1, ((cx - a.x) * abx + (cy - a.y) * aby) / abLenSq));
    const qx = a.x + abx * t;
    const qy = a.y + aby * t;
    const dx = cx - qx;
    const dy = cy - qy;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDistSq) {
      minDistSq = distSq;
      bestQx = qx;
      bestQy = qy;
      const edgeLen = Math.sqrt(abLenSq);
      // Clockwise winding in Y-down screen coordinates -> outward normal is (aby, -abx)
      bestEdgeNx = aby / edgeLen;
      bestEdgeNy = -abx / edgeLen;
    }
  }

  const inside = pointInConvexPolygon(cx, cy, verts);
  const dist = Math.sqrt(minDistSq);

  if (inside) {
    return {
      nx: bestEdgeNx,
      ny: bestEdgeNy,
      depth: r + dist,
    };
  }

  if (dist > r) {
    return null;
  }

  if (dist > 1e-5) {
    return {
      nx: (cx - bestQx) / dist,
      ny: (cy - bestQy) / dist,
      depth: r - dist,
    };
  }

  return {
    nx: bestEdgeNx,
    ny: bestEdgeNy,
    depth: r,
  };
}

export function testCircleCircle(
  cx: number,
  cy: number,
  r: number,
  circle: Extract<ColliderShape, { kind: 'circle' }>
): CollisionHit | null {
  const dx = cx - circle.x;
  const dy = cy - circle.y;
  const sumR = r + circle.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq > sumR * sumR) return null;

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    return { nx: dx / dist, ny: dy / dist, depth: sumR - dist };
  }
  return { nx: 0, ny: -1, depth: sumR };
}

function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

const MIN_VERTICAL_RATIO = 0.42; // ~24.8 deg minimum vertical pitch

export function enforceMinVerticalAngle(ball: BallState) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 1e-4) return;
  const minVy = speed * MIN_VERTICAL_RATIO;
  if (Math.abs(ball.vy) < minVy) {
    const signX = Math.sign(ball.vx) || 1;
    const signY = Math.abs(ball.vy) > 1e-2 ? Math.sign(ball.vy) : ball.y >= CENTER_Y ? -1 : 1;
    ball.vy = signY * minVy;
    ball.vx = signX * Math.sqrt(Math.max(0, speed * speed - minVy * minVy));
  }
}

/**
 * Direct TypeScript implementation of PKTBALL's `collision.lu` event router
 * paired with exact 2D polygon / OBB / circle collision tests from `walls.lu` and `nubs.lu`.
 */
export class CollisionWorld {
  private staticBodies: ColliderBody[] = [];
  private dynamicBodies: ColliderBody[] = [];
  private activeContacts = new Set<string>();

  public setStaticBodies(bodies: ColliderBody[]) {
    this.staticBodies = bodies;
  }

  public setDynamicBodies(bodies: ColliderBody[]) {
    this.dynamicBodies = bodies;
  }

  public resetContacts() {
    this.activeContacts.clear();
  }

  public stepBall(ctx: CollisionContext) {
    const ball = ctx.ball;
    if (!ball.active) return;

    const allBodies = [...this.staticBodies, ...this.dynamicBodies];
    const hitThisStep = new Set<string>();

    for (const body of allBodies) {
      if (!body.active) continue;

      const hit =
        body.shape.kind === 'polygon'
          ? testCirclePolygon(ball.x, ball.y, ball.radius, body.shape)
          : testCircleCircle(ball.x, ball.y, ball.radius, body.shape);

      if (!hit) continue;

      hitThisStep.add(body.id);
      const isBegan = !this.activeContacts.has(body.id);
      if (isBegan) {
        this.activeContacts.add(body.id);
        this.dispatchCollisionBegan(body, hit, ctx);
        if (!ball.active) return;
      }

      // Physical separation & velocity reflection for solid bodies (collideWithBall && !isSensor)
      if (body.collideWithBall && !body.isSensor) {
        ball.x += hit.nx * (hit.depth + 0.05);
        ball.y += hit.ny * (hit.depth + 0.05);

        const dot = ball.vx * hit.nx + ball.vy * hit.ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * hit.nx;
          ball.vy -= 2 * dot * hit.ny;
          enforceMinVerticalAngle(ball);
          ball.angleDeg = normalizeDeg((Math.atan2(ball.vy, ball.vx) * 180) / Math.PI);
          ball.visualRotDeg = ball.angleDeg - 90;
        }
      }
    }

    // Fire 'ended' phase cleanup for bodies no longer overlapping
    for (const id of Array.from(this.activeContacts)) {
      if (!hitThisStep.has(id)) {
        this.activeContacts.delete(id);
      }
    }
  }

  /**
   * Exact routing order from `collision.lu` `fn_0.0.0` (phase == 'began')
   */
  private dispatchCollisionBegan(other: ColliderBody, hit: CollisionHit, ctx: CollisionContext) {
    if (other.isPracticeWall) {
      ctx.screenFlash();
      other.ficker?.();
    }

    if (other.bottomSafety && ctx.bottomSafetyLives > 0) {
      ctx.bottomSafetyLives -= 1;
      if (ctx.bottomSafetyLives <= 0) {
        ctx.disableSafetyWalls('bottom');
      }
    }

    if (other.powerUp && other.active) {
      other.get?.();
    }

    if (other.collideWithBall && !other.isSensor) {
      ctx.ballCollide(Boolean(other.isPracticeWall), hit.nx, hit.ny, other.wallSide);
    }

    if (other.killsBall && ctx.canScore) {
      ctx.canScore = false;
      ctx.inPlay = false;
      ctx.ball.canScore = false;
      ctx.ball.active = false;
      if (!other.isTop && !other.isBottom) {
        ctx.killBallOutOfBounds();
      }
    }

    if (other.bounce) {
      other.bounce();
    }

    if (other.isTop) {
      ctx.inPlay = false;
      ctx.ball.canScore = false;
      ctx.ball.active = false;
      ctx.setScore(1);
    }

    if (other.ballHit) {
      other.ballHit();
    }

    if (other.isBottom) {
      ctx.inPlay = false;
      ctx.ball.canScore = false;
      ctx.ball.active = false;
      ctx.setScore(-1);
    }
  }
}

export interface CourtColliderHooks {
  onWallFlicker: (id: string) => void;
  onNubBounce: (side: 'left' | 'right') => void;
}

/**
 * Builds the exact static walls, 45° beveled caps, midpoint triangular nubs,
 * practice/safety laser barriers, and goal/out-of-bounds sensors from `walls.lu` & `nubs.lu`.
 */
export function createCourtColliders(hooks: CourtColliderHooks): {
  bodies: ColliderBody[];
  practiceTopIds: string[];
  practiceBottomIds: string[];
} {
  const t = GAME_SETTINGS.wallThickness; // 10
  const hidden = GAME_SETTINGS.hiddenThickness; // 100
  const halfLen = GAME_SETTINGS.wallLength * 0.5; // 95
  const topY = CENTER_Y - halfLen; // 145
  const botY = CENTER_Y + halfLen; // 335

  const bodies: ColliderBody[] = [
    // --- Middle Side Walls (gentle inward-guiding end caps so edge hits stay in play) ---
    {
      id: 'wall-left',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'left',
      shape: makePolygonShape([
        { x: t - hidden, y: topY },
        { x: t, y: topY },
        { x: t, y: botY },
        { x: t - hidden, y: botY },
      ]),
    },
    {
      id: 'wall-left-cap-top',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'left',
      shape: makePolygonShape([
        { x: t - hidden, y: topY - 12 },
        { x: 4, y: topY - 12 },
        { x: t, y: topY },
        { x: t - hidden, y: topY },
      ]),
    },
    {
      id: 'wall-left-cap-bot',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'left',
      shape: makePolygonShape([
        { x: t - hidden, y: botY },
        { x: t, y: botY },
        { x: 4, y: botY + 12 },
        { x: t - hidden, y: botY + 12 },
      ]),
    },
    {
      id: 'wall-right',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'right',
      shape: makePolygonShape([
        { x: COURT_W - t, y: topY },
        { x: COURT_W - t + hidden, y: topY },
        { x: COURT_W - t + hidden, y: botY },
        { x: COURT_W - t, y: botY },
      ]),
    },
    {
      id: 'wall-right-cap-top',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'right',
      shape: makePolygonShape([
        { x: COURT_W - 4, y: topY - 12 },
        { x: COURT_W - t + hidden, y: topY - 12 },
        { x: COURT_W - t + hidden, y: topY },
        { x: COURT_W - t, y: topY },
      ]),
    },
    {
      id: 'wall-right-cap-bot',
      active: true,
      isSensor: false,
      collideWithBall: true,
      wallSide: 'right',
      shape: makePolygonShape([
        { x: COURT_W - t, y: botY },
        { x: COURT_W - t + hidden, y: botY },
        { x: COURT_W - t + hidden, y: botY + 12 },
        { x: COURT_W - 4, y: botY + 12 },
      ]),
    },

    // --- Subtle Midpoint Triangular Bumper Nubs (compact 4px protrusion past wall) ---
    {
      id: 'nub-left',
      active: true,
      isSensor: false,
      collideWithBall: true,
      nubSide: 'left',
      bounce: () => hooks.onNubBounce('left'),
      shape: makePolygonShape([
        { x: -20, y: CENTER_Y - 10 },
        { x: 9, y: CENTER_Y - 10 },
        { x: 14, y: CENTER_Y },
        { x: 9, y: CENTER_Y + 10 },
        { x: -20, y: CENTER_Y + 10 },
      ]),
    },
    {
      id: 'nub-right',
      active: true,
      isSensor: false,
      collideWithBall: true,
      nubSide: 'right',
      bounce: () => hooks.onNubBounce('right'),
      shape: makePolygonShape([
        { x: COURT_W - 9, y: CENTER_Y - 10 },
        { x: COURT_W + 20, y: CENTER_Y - 10 },
        { x: COURT_W + 20, y: CENTER_Y + 10 },
        { x: COURT_W - 9, y: CENTER_Y + 10 },
        { x: COURT_W - 14, y: CENTER_Y },
      ]),
    },

    // --- Practice & Safety Laser Barriers (walls.lu angled barriers) ---
    {
      id: 'practice-top-left',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      ficker: () => hooks.onWallFlicker('practice-top-left'),
      shape: rectToPolygon(t, 76, hidden, 120, 1, 0.5, 2),
    },
    {
      id: 'practice-top-right',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      ficker: () => hooks.onWallFlicker('practice-top-right'),
      shape: rectToPolygon(COURT_W - t, 76, hidden, 120, 0, 0.5, -2),
    },
    {
      id: 'practice-top-back',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      ficker: () => hooks.onWallFlicker('practice-top-back'),
      shape: rectToPolygon(CENTER_X, 16, COURT_W + 80, hidden, 0.5, 1, -2),
    },
    {
      id: 'safety-bottom-left',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      ficker: () => hooks.onWallFlicker('safety-bottom-left'),
      shape: rectToPolygon(t, COURT_H - 76, hidden, 126, 1, 0.5, -2),
    },
    {
      id: 'safety-bottom-right',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      ficker: () => hooks.onWallFlicker('safety-bottom-right'),
      shape: rectToPolygon(COURT_W - t, COURT_H - 76, hidden, 126, 0, 0.5, 2),
    },
    {
      id: 'safety-bottom-back',
      active: true,
      isSensor: false,
      collideWithBall: true,
      isPracticeWall: true,
      bottomSafety: true,
      ficker: () => hooks.onWallFlicker('safety-bottom-back'),
      shape: rectToPolygon(CENTER_X, COURT_H - 16, COURT_W + 80, hidden, 0.5, 0, 3),
    },

    // --- Out-of-bounds & Goal Sensors (collision.lu isTop / isBottom / killsBall) ---
    {
      id: 'sensor-goal-top',
      active: true,
      isSensor: true,
      killsBall: true,
      isTop: true,
      shape: rectToPolygon(CENTER_X, -GAME_SETTINGS.ballIsOutAt * 0.4, COURT_W + 160, 120, 0.5, 1, 0),
    },
    {
      id: 'sensor-goal-bottom',
      active: true,
      isSensor: true,
      killsBall: true,
      isBottom: true,
      shape: rectToPolygon(
        CENTER_X,
        COURT_H + GAME_SETTINGS.ballIsOutAt * 0.4,
        COURT_W + 160,
        120,
        0.5,
        0,
        0
      ),
    },
    {
      id: 'sensor-out-left',
      active: true,
      isSensor: true,
      killsBall: true,
      shape: rectToPolygon(-GAME_SETTINGS.ballIsOutAtX * 0.85, CENTER_Y, 120, COURT_H + 160, 1, 0.5, 0),
    },
    {
      id: 'sensor-out-right',
      active: true,
      isSensor: true,
      killsBall: true,
      shape: rectToPolygon(
        COURT_W + GAME_SETTINGS.ballIsOutAtX * 0.85,
        CENTER_Y,
        120,
        COURT_H + 160,
        0,
        0.5,
        0
      ),
    },
  ];

  return {
    bodies,
    practiceTopIds: ['practice-top-left', 'practice-top-right', 'practice-top-back'],
    practiceBottomIds: ['safety-bottom-left', 'safety-bottom-right', 'safety-bottom-back'],
  };
}
