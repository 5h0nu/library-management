import type { LibraryLayoutConfig, Vector3Data } from '../types/library';
import { getFloorY } from './spatial';

const CELL_SIZE = 0.5;
const MIN_X = -22;
const MAX_X = 22;
const MIN_Z = -17;
const MAX_Z = 17;
const COLS = Math.round((MAX_X - MIN_X) / CELL_SIZE); // 88
const ROWS = Math.round((MAX_Z - MIN_Z) / CELL_SIZE); // 68
const PLAYER_RADIUS = 0.4;

interface ObstacleBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  cos: number;
  sin: number;
  tall?: boolean;
}

export interface NavigationGrid {
  floorNumber: 1 | 2;
  walkable: Uint8Array;
  obstacles: ObstacleBox[];
  cols: number;
  rows: number;
}

function pointNearOBB(px: number, pz: number, box: ObstacleBox, pad: number): boolean {
  const dx = px - box.x;
  const dz = pz - box.z;
  const localX = dx * box.cos - dz * box.sin;
  const localZ = dx * box.sin + dz * box.cos;
  return (
    Math.abs(localX) <= box.halfW + pad && Math.abs(localZ) <= box.halfD + pad
  );
}

export function buildNavigationGrid(
  layout: LibraryLayoutConfig,
  floorNumber: 1 | 2 = 1
): NavigationGrid {
  const obstacles: ObstacleBox[] = [];

  for (const shelf of layout.bookshelves) {
    if (shelf.floorNumber !== floorNumber) continue;
    obstacles.push({
      x: shelf.position.x,
      z: shelf.position.z,
      halfW: shelf.width / 2,
      halfD: shelf.depth / 2,
      cos: Math.cos(shelf.rotationY),
      sin: Math.sin(shelf.rotationY),
      tall: true,
    });
  }

  for (const item of layout.furniture) {
    // Pillars span both floors; other furniture belongs to its floorNumber
    if (item.type !== 'pillar' && item.floorNumber !== floorNumber) continue;

    const chairPad =
      item.type === 'study_table' || item.type === 'group_table'
        ? 0.4
        : item.type === 'computer_desk' || item.type === 'cubicle_desk'
          ? 0.32
          : 0;
    obstacles.push({
      x: item.position.x,
      z: item.position.z,
      halfW: item.size.width / 2 + chairPad * 0.35,
      halfD: item.size.depth / 2 + chairPad,
      cos: Math.cos(item.rotationY),
      sin: Math.sin(item.rotationY),
      tall: item.type === 'pillar' || item.type === 'newspaper_stand',
    });
  }

  // Elevator shaft housing walls (leaving front lobby z > 9.5 open)
  obstacles.push({
    x: -3.4,
    z: 8.1,
    halfW: 1.25,
    halfD: 1.0,
    cos: 1,
    sin: 0,
  });

  // Floor 2 Central Atrium Void (x: -1.8..1.8, z: 5.5..12.5) & Staircase Opening (x: 2.3..4.9, z: 5.0..10.8)
  if (floorNumber === 2) {
    obstacles.push({
      x: 0,
      z: 9.0,
      halfW: 1.85,
      halfD: 3.55,
      cos: 1,
      sin: 0,
    });
    obstacles.push({
      x: 3.6,
      z: 7.9,
      halfW: 1.3,
      halfD: 2.95,
      cos: 1,
      sin: 0,
    });
  } else {
    // Floor 1 staircase side railings (open at south z=10.6 for walking up!)
    obstacles.push({
      x: 2.35,
      z: 7.6,
      halfW: 0.15,
      halfD: 3.0,
      cos: 1,
      sin: 0,
    });
    obstacles.push({
      x: 4.85,
      z: 7.6,
      halfW: 0.15,
      halfD: 3.0,
      cos: 1,
      sin: 0,
    });
  }

  const walkable = new Uint8Array(COLS * ROWS);
  walkable.fill(1);

  for (let r = 0; r < ROWS; r++) {
    const wz = MIN_Z + (r + 0.5) * CELL_SIZE;
    for (let c = 0; c < COLS; c++) {
      const wx = MIN_X + (c + 0.5) * CELL_SIZE;
      const idx = r * COLS + c;

      if (
        wx < MIN_X + 0.85 ||
        wx > MAX_X - 0.85 ||
        wz < MIN_Z + 0.85 ||
        wz > MAX_Z - 0.85
      ) {
        walkable[idx] = 0;
        continue;
      }

      for (let i = 0; i < obstacles.length; i++) {
        if (pointNearOBB(wx, wz, obstacles[i], PLAYER_RADIUS)) {
          walkable[idx] = 0;
          break;
        }
      }
    }
  }

  return { floorNumber, walkable, obstacles, cols: COLS, rows: ROWS };
}

function worldToGrid(x: number, z: number): { col: number; row: number } {
  const col = Math.max(
    0,
    Math.min(COLS - 1, Math.floor((x - MIN_X) / CELL_SIZE))
  );
  const row = Math.max(
    0,
    Math.min(ROWS - 1, Math.floor((z - MIN_Z) / CELL_SIZE))
  );
  return { col, row };
}

function gridToWorld(col: number, row: number, floorNumber: 1 | 2): Vector3Data {
  return {
    x: Number((MIN_X + (col + 0.5) * CELL_SIZE).toFixed(2)),
    y: getFloorY(floorNumber),
    z: Number((MIN_Z + (row + 0.5) * CELL_SIZE).toFixed(2)),
  };
}

function findNearestWalkableCell(
  grid: NavigationGrid,
  col: number,
  row: number
): { col: number; row: number } {
  if (grid.walkable[row * grid.cols + col] === 1) {
    return { col, row };
  }
  for (let radius = 1; radius <= 14; radius++) {
    let best: { col: number; row: number; dist: number } | null = null;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= grid.rows || nc < 0 || nc >= grid.cols) continue;
        if (grid.walkable[nr * grid.cols + nc] === 1) {
          const dist = dr * dr + dc * dc;
          if (!best || dist < best.dist) {
            best = { col: nc, row: nr, dist };
          }
        }
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return { col, row };
}

function hasLineOfSight(
  grid: NavigationGrid,
  a: Vector3Data,
  b: Vector3Data
): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / (CELL_SIZE * 0.45)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const cell = worldToGrid(px, pz);
    if (grid.walkable[cell.row * grid.cols + cell.col] === 0) {
      return false;
    }
  }
  return true;
}

export function findNavigationPath(
  grid: NavigationGrid,
  startWorld: Vector3Data,
  goalWorld: Vector3Data
): Vector3Data[] {
  const floorY = getFloorY(grid.floorNumber);
  const startRaw = worldToGrid(startWorld.x, startWorld.z);
  const goalRaw = worldToGrid(goalWorld.x, goalWorld.z);
  const start = findNearestWalkableCell(grid, startRaw.col, startRaw.row);
  const goal = findNearestWalkableCell(grid, goalRaw.col, goalRaw.row);

  const total = grid.cols * grid.rows;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const startIdx = start.row * grid.cols + start.col;
  const goalIdx = goal.row * grid.cols + goal.col;

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goal.col - start.col, goal.row - start.row);

  const open: number[] = [startIdx];

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  while (open.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) {
        bestPos = i;
      }
    }

    const current = open[bestPos];
    if (current === goalIdx) {
      const rawPoints: Vector3Data[] = [];
      let trace = current;
      while (trace !== -1) {
        const r = Math.floor(trace / grid.cols);
        const c = trace % grid.cols;
        rawPoints.push(gridToWorld(c, r, grid.floorNumber));
        trace = cameFrom[trace];
      }
      rawPoints.reverse();

      if (rawPoints.length > 0) {
        rawPoints[0] = { x: startWorld.x, y: floorY, z: startWorld.z };
        rawPoints[rawPoints.length - 1] = {
          x: goalWorld.x,
          y: floorY,
          z: goalWorld.z,
        };
      }

      if (rawPoints.length <= 2) return rawPoints;
      const smoothed: Vector3Data[] = [rawPoints[0]];
      let anchor = 0;
      while (anchor < rawPoints.length - 1) {
        let furthest = anchor + 1;
        for (let test = rawPoints.length - 1; test > anchor + 1; test--) {
          if (hasLineOfSight(grid, rawPoints[anchor], rawPoints[test])) {
            furthest = test;
            break;
          }
        }
        smoothed.push(rawPoints[furthest]);
        anchor = furthest;
      }
      return smoothed;
    }

    open.splice(bestPos, 1);
    closed[current] = 1;

    const cr = Math.floor(current / grid.cols);
    const cc = current % grid.cols;

    for (let d = 0; d < dirs.length; d++) {
      const dc = dirs[d][0];
      const dr = dirs[d][1];
      const cost = dirs[d][2];
      const nc = cc + dc;
      const nr = cr + dr;

      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const nIdx = nr * grid.cols + nc;
      if (closed[nIdx] || grid.walkable[nIdx] === 0) continue;

      if (dc !== 0 && dr !== 0) {
        if (
          grid.walkable[cr * grid.cols + (cc + dc)] === 0 ||
          grid.walkable[(cr + dr) * grid.cols + cc] === 0
        ) {
          continue;
        }
      }

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goal.col - nc, goal.row - nr);
        if (!open.includes(nIdx)) {
          open.push(nIdx);
        }
      }
    }
  }

  return [
    { x: startWorld.x, y: floorY, z: startWorld.z },
    { x: goalWorld.x, y: floorY, z: goalWorld.z },
  ];
}

export function isPositionWalkable(
  grid: NavigationGrid,
  x: number,
  z: number
): boolean {
  if (
    x < MIN_X + 0.85 ||
    x > MAX_X - 0.85 ||
    z < MIN_Z + 0.85 ||
    z > MAX_Z - 0.85
  ) {
    return false;
  }
  for (let i = 0; i < grid.obstacles.length; i++) {
    if (pointNearOBB(x, z, grid.obstacles[i], PLAYER_RADIUS)) {
      return false;
    }
  }
  return true;
}

export function resolveCharacterMovement(
  grid: NavigationGrid,
  current: Vector3Data,
  nextX: number,
  nextZ: number
): Vector3Data {
  if (isPositionWalkable(grid, nextX, nextZ)) {
    return { x: nextX, y: current.y, z: nextZ };
  }
  if (isPositionWalkable(grid, nextX, current.z)) {
    return { x: nextX, y: current.y, z: current.z };
  }
  if (isPositionWalkable(grid, current.x, nextZ)) {
    return { x: current.x, y: current.y, z: nextZ };
  }
  return current;
}

/**
 * Pulls third-person camera forward before walls, floor slabs, or tall shelves/pillars
 * so the player stays centered and visible without geometry clipping.
 */
export function clampCameraToSafeClearance(
  grid: NavigationGrid,
  charPos: Vector3Data,
  desiredX: number,
  desiredY: number,
  desiredZ: number
): Vector3Data {
  const wallClampedX = Math.max(-21.2, Math.min(21.2, desiredX));
  const wallClampedZ = Math.max(-16.2, Math.min(16.2, desiredZ));
  const maxCeilingY = charPos.y < 3.0 ? 4.85 : 10.6;
  const clampedY = Math.max(charPos.y + 0.85, Math.min(maxCeilingY, desiredY));

  const tallObstacles = grid.obstacles.filter((o) => o.tall);
  const steps = 10;
  let safeX = charPos.x;
  let safeZ = charPos.z;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const tx = charPos.x + (wallClampedX - charPos.x) * t;
    const tz = charPos.z + (wallClampedZ - charPos.z) * t;
    const blocked = tallObstacles.some((obs) => pointNearOBB(tx, tz, obs, 0.38));
    if (blocked) {
      break;
    }
    safeX = tx;
    safeZ = tz;
  }

  return { x: safeX, y: clampedY, z: safeZ };
}
