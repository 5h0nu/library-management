import type { RowDataPacket } from 'mysql2/promise';
import type { Server as SocketIOServer } from 'socket.io';
import type {
  ElevatorState,
  ElevatorStatus,
  LiveStudentActor,
} from '../../../src/types/library.js';
import { ELEVATOR_CONFIG, getFloorY } from '../../../src/utils/spatial.js';
import { pool } from '../db/pool.js';
import { toPublicFirstName } from '../utils/auth.js';

const liveActors = new Map<number, LiveStudentActor>();
let ioInstance: SocketIOServer | null = null;
let elevatorInFlight = false;
let currentElevatorSnapshot: ElevatorState | null = null;

export class ElevatorBusyError extends Error {
  public readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ElevatorBusyError';
  }
}

export function attachSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

export function emitSocketEvent(event: string, payload: unknown): void {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}

export async function hydrateLiveActorsFromDb(): Promise<LiveStudentActor[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       v.student_id AS studentDbId,
       v.is_seated AS isSeated,
       st.student_code AS studentCode,
       st.full_name AS fullName,
       st.avatar_color AS avatarColor,
       sb.seat_id AS seatId,
       se.seat_code AS seatCode,
       fl.floor_number AS floorNumber,
       se.position_x AS seatX,
       se.position_z AS seatZ,
       se.facing_yaw AS seatYaw
     FROM library_visits v
     JOIN students st ON st.id = v.student_id
     LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
     LEFT JOIN seats se ON se.id = sb.seat_id
     LEFT JOIN floors fl ON fl.id = se.floor_id
     WHERE v.visit_status = 'active'`
  );

  const activeIds = new Set<number>();
  for (const r of rows) {
    const sid = Number(r.studentDbId);
    activeIds.add(sid);
    const existing = liveActors.get(sid);
    const hasSeat = Boolean(r.seatId);
    const isSeated = hasSeat && Boolean(r.isSeated);
    const floorNumber: 1 | 2 = hasSeat
      ? Number(r.floorNumber) === 2
        ? 2
        : 1
      : existing?.floorNumber ?? 1;

    if (!existing) {
      liveActors.set(sid, {
        studentDbId: sid,
        studentCode: String(r.studentCode),
        displayName: toPublicFirstName(String(r.fullName)),
        avatarColor: String(r.avatarColor || '#06b6d4'),
        floorNumber,
        position: hasSeat
          ? {
              x: Number(r.seatX),
              y: getFloorY(floorNumber),
              z: Number(r.seatZ),
            }
          : { x: -3.2, y: 0, z: 14.2 },
        yaw: hasSeat ? Number(r.seatYaw) : Math.PI,
        seatId: r.seatId ? Number(r.seatId) : null,
        seatCode: r.seatCode ? String(r.seatCode) : null,
        animState: isSeated ? 'sitting_idle' : 'idle',
      });
    } else if (hasSeat && existing.seatId !== Number(r.seatId)) {
      existing.seatId = Number(r.seatId);
      existing.seatCode = String(r.seatCode);
      existing.floorNumber = floorNumber;
    }
  }

  for (const key of Array.from(liveActors.keys())) {
    if (!activeIds.has(key)) {
      liveActors.delete(key);
    }
  }

  return Array.from(liveActors.values());
}

export function getLiveActors(): LiveStudentActor[] {
  return Array.from(liveActors.values());
}

export function upsertLiveActor(actor: LiveStudentActor): void {
  liveActors.set(actor.studentDbId, actor);
}

export function removeLiveActor(studentDbId: number): void {
  liveActors.delete(studentDbId);
}

export async function getElevatorStateFromDb(): Promise<ElevatorState> {
  if (currentElevatorSnapshot) {
    return currentElevatorSnapshot;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT * FROM elevator_state WHERE id = 1'
  );
  const row = rows[0];
  const currentFloor: 1 | 2 = Number(row?.current_floor) === 2 ? 2 : 1;
  const doorState = (row?.door_state as ElevatorState['doorState']) || 'open';
  const snap: ElevatorState = {
    currentFloor,
    targetFloor: Number(row?.target_floor) === 2 ? 2 : 1,
    status: (row?.status as ElevatorStatus) || 'IDLE',
    doorState,
    doorOpenProgress:
      row?.door_open_progress !== undefined && row?.door_open_progress !== null
        ? Number(row.door_open_progress)
        : doorState === 'open'
          ? 1
          : 0,
    isMoving: Boolean(row?.is_moving),
    activeStudentId: row?.active_student_id ? Number(row.active_student_id) : null,
    cabinY:
      row?.cabin_y !== undefined && row?.cabin_y !== null
        ? Number(row.cabin_y)
        : getFloorY(currentFloor),
    errorMessage: null,
  };
  currentElevatorSnapshot = snap;
  return snap;
}

async function persistElevatorSnapshot(
  next: ElevatorState,
  persistToDb = true
): Promise<void> {
  currentElevatorSnapshot = next;
  if (persistToDb) {
    await pool.query(
      `UPDATE elevator_state
       SET current_floor = ?,
           target_floor = ?,
           status = ?,
           door_state = ?,
           door_open_progress = ?,
           cabin_y = ?,
           is_moving = ?,
           active_student_id = ?
       WHERE id = 1`,
      [
        next.currentFloor,
        next.targetFloor,
        next.status,
        next.doorState,
        next.doorOpenProgress,
        next.cabinY,
        next.isMoving ? 1 : 0,
        next.activeStudentId,
      ]
    );
  }
  emitSocketEvent('elevator_floor_changed', next);
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const smoothstep = (t: number) => t * t * (3 - 2 * t);

export async function moveElevatorSequentially(
  targetFloor: 1 | 2,
  studentId: number | null
): Promise<ElevatorState> {
  const current = await getElevatorStateFromDb();

  if (elevatorInFlight) {
    if (current.targetFloor === targetFloor && current.activeStudentId === studentId) {
      return current;
    }
    throw new ElevatorBusyError(
      `Elevator is currently ${current.status} toward Floor ${current.targetFloor}. Wait until arrival.`
    );
  }

  if (
    current.currentFloor === targetFloor &&
    current.doorState === 'open' &&
    (current.status === 'IDLE' || current.status === 'DOORS_OPEN')
  ) {
    const idleSnap: ElevatorState = {
      ...current,
      status: 'IDLE',
      doorState: 'open',
      doorOpenProgress: 1,
      isMoving: false,
      cabinY: getFloorY(targetFloor),
      errorMessage: null,
    };
    await persistElevatorSnapshot(idleSnap, true);
    return idleSnap;
  }

  elevatorInFlight = true;
  const startFloor = current.currentFloor;
  const startY = getFloorY(startFloor);
  const endY = getFloorY(targetFloor);

  try {
    // 1. DOORS_CLOSING (doors must close completely before vertical movement)
    const doorSteps = 8;
    const doorStepMs = Math.max(30, Math.round(ELEVATOR_CONFIG.doorDurationMs / doorSteps));
    for (let i = 1; i <= doorSteps; i++) {
      const progress = Number((1 - i / doorSteps).toFixed(3));
      const snap: ElevatorState = {
        currentFloor: startFloor,
        targetFloor,
        status: 'DOORS_CLOSING',
        doorState: progress <= 0 ? 'closed' : 'closing',
        doorOpenProgress: progress,
        isMoving: false,
        activeStudentId: studentId,
        cabinY: startY,
        errorMessage: null,
      };
      await persistElevatorSnapshot(snap, i === 1 || i === doorSteps);
      await delay(doorStepMs);
    }

    // 2. MOVING_UP or MOVING_DOWN (only when doors are 100% closed)
    if (startFloor !== targetFloor) {
      const directionStatus: ElevatorStatus =
        targetFloor > startFloor ? 'MOVING_UP' : 'MOVING_DOWN';
      const travelSteps = 28;
      const travelStepMs = Math.max(
        25,
        Math.round(ELEVATOR_CONFIG.travelDurationMs / travelSteps)
      );

      for (let step = 1; step <= travelSteps; step++) {
        const linear = step / travelSteps;
        const eased = smoothstep(linear);
        const y = Number((startY + (endY - startY) * eased).toFixed(3));
        const midFloor: 1 | 2 = y >= (ELEVATOR_CONFIG.floor1Y + ELEVATOR_CONFIG.floor2Y) / 2 ? 2 : 1;
        const snap: ElevatorState = {
          currentFloor: midFloor,
          targetFloor,
          status: directionStatus,
          doorState: 'closed',
          doorOpenProgress: 0,
          isMoving: true,
          activeStudentId: studentId,
          cabinY: y,
          errorMessage: null,
        };
        await persistElevatorSnapshot(snap, step === 1 || step === travelSteps);
        await delay(travelStepMs);
      }
    }

    // 3. ARRIVING (stop precisely at target floor Y while doors remain closed)
    await persistElevatorSnapshot(
      {
        currentFloor: targetFloor,
        targetFloor,
        status: 'ARRIVING',
        doorState: 'closed',
        doorOpenProgress: 0,
        isMoving: false,
        activeStudentId: studentId,
        cabinY: endY,
        errorMessage: null,
      },
      true
    );
    await delay(ELEVATOR_CONFIG.arriveSettleMs);

    // 4. DOORS_OPENING
    for (let i = 1; i <= doorSteps; i++) {
      const progress = Number((i / doorSteps).toFixed(3));
      const snap: ElevatorState = {
        currentFloor: targetFloor,
        targetFloor,
        status: progress >= 1 ? 'DOORS_OPEN' : 'DOORS_OPENING',
        doorState: progress >= 1 ? 'open' : 'opening',
        doorOpenProgress: progress,
        isMoving: false,
        activeStudentId: studentId,
        cabinY: endY,
        errorMessage: null,
      };
      await persistElevatorSnapshot(snap, i === 1 || i === doorSteps);
      await delay(doorStepMs);
    }

    // 5. IDLE (ready for next command)
    const finalState: ElevatorState = {
      currentFloor: targetFloor,
      targetFloor,
      status: 'IDLE',
      doorState: 'open',
      doorOpenProgress: 1,
      isMoving: false,
      activeStudentId: null,
      cabinY: endY,
      errorMessage: null,
    };
    await persistElevatorSnapshot(finalState, true);
    return finalState;
  } catch (err) {
    const errState: ElevatorState = {
      currentFloor: startFloor,
      targetFloor: startFloor,
      status: 'ERROR',
      doorState: 'open',
      doorOpenProgress: 1,
      isMoving: false,
      activeStudentId: null,
      cabinY: getFloorY(startFloor),
      errorMessage: String(err),
    };
    await persistElevatorSnapshot(errState, true);
    throw err;
  } finally {
    elevatorInFlight = false;
  }
}
