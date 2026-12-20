import type { BookshelfData, LibraryZone, Vector3Data } from '../types/library';

export const FLOOR_HEIGHT = 5.6;

export const ELEVATOR_CONFIG = {
  floor1Y: 0,
  floor2Y: FLOOR_HEIGHT,
  shaftX: -3.4,
  shaftZ: 8.4,
  lobbyZ: 10.6,
  doorDurationMs: 700,
  travelDurationMs: 2200,
  arriveSettleMs: 200,
} as const;

export const ELEVATOR_SHAFT_POS: Vector3Data = {
  x: ELEVATOR_CONFIG.shaftX,
  y: ELEVATOR_CONFIG.floor1Y,
  z: ELEVATOR_CONFIG.shaftZ,
};
export const ELEVATOR_LOBBY_Z = ELEVATOR_CONFIG.lobbyZ;
export const STAIRCASE_CENTER_X = 3.6;
export const STAIRCASE_SOUTH_Z = 10.6;
export const STAIRCASE_NORTH_Z = 4.6;

export function getFloorY(floorNumber: 1 | 2): number {
  return floorNumber === 2 ? ELEVATOR_CONFIG.floor2Y : ELEVATOR_CONFIG.floor1Y;
}

export function getFloorFromY(y: number): 1 | 2 {
  return y >= FLOOR_HEIGHT * 0.55 ? 2 : 1;
}

export function parseRackIndex(rackId: string): number {
  const num = Number.parseInt(rackId.replace(/^\D+/g, ''), 10);
  if (Number.isNaN(num)) return 1;
  return Math.max(0, Math.min(2, num - 1));
}

export function computeBookWorldPosition(
  shelf: BookshelfData,
  rackId: string,
  level: number,
  position: number
): Vector3Data {
  const rackIdx = parseRackIndex(rackId);
  const clampedLevel = Math.max(1, Math.min(shelf.levels || 4, level));
  const posSlot = ((Math.max(1, position) - 1) % 10) - 4.5;

  const localX = (rackIdx - 1) * 0.96 + posSlot * 0.082;
  const localZ = 0.16;
  const baseFloorY = getFloorY(shelf.floorNumber);
  const worldY = baseFloorY + 0.28 + (clampedLevel - 1) * 0.48 + 0.17;

  const cos = Math.cos(shelf.rotationY);
  const sin = Math.sin(shelf.rotationY);

  return {
    x: Number((shelf.position.x + localX * cos + localZ * sin).toFixed(2)),
    y: Number(worldY.toFixed(2)),
    z: Number((shelf.position.z - localX * sin + localZ * cos).toFixed(2)),
  };
}

export function computeShelfStandoffPosition(
  shelf: BookshelfData,
  distance = 1.35
): { position: Vector3Data; facingAngle: number } {
  const sin = Math.sin(shelf.rotationY);
  const cos = Math.cos(shelf.rotationY);
  return {
    position: {
      x: Number((shelf.position.x + distance * sin).toFixed(2)),
      y: getFloorY(shelf.floorNumber),
      z: Number((shelf.position.z + distance * cos).toFixed(2)),
    },
    facingAngle: shelf.rotationY + Math.PI,
  };
}

export function findZoneAtPosition(
  zones: LibraryZone[],
  x: number,
  z: number,
  floorNumber: 1 | 2 = 1
): LibraryZone | undefined {
  return zones.find(
    (zone) =>
      zone.floorNumber === floorNumber &&
      x >= zone.bounds.minX &&
      x <= zone.bounds.maxX &&
      z >= zone.bounds.minZ &&
      z <= zone.bounds.maxZ
  );
}
