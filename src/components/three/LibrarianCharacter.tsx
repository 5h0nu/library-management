import React, { useEffect, useRef } from 'react';
import { Html, OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  CameraMode,
  CharacterAnimState,
  ElevatorState,
  HeldBookItem,
  Vector3Data,
} from '../../types/library';
import {
  clampCameraToSafeClearance,
  resolveCharacterMovement,
  type NavigationGrid,
} from '../../utils/pathfinding';
import {
  ELEVATOR_SHAFT_POS,
  FLOOR_HEIGHT,
  STAIRCASE_CENTER_X,
  STAIRCASE_NORTH_Z,
  STAIRCASE_SOUTH_Z,
  getFloorFromY,
} from '../../utils/spatial';

interface LibrarianCharacterProps {
  navGridFloor1: NavigationGrid;
  navGridFloor2: NavigationGrid;
  cameraMode: CameraMode;
  waypoints: Vector3Data[];
  isGuiding: boolean;
  guideType: 'book' | 'seat' | 'zone' | 'desk' | null;
  targetFacingAngle: number | null;
  targetBookWorldPos: Vector3Data | null;
  hasArrived: boolean;
  isSeated: boolean;
  carriedBooks?: HeldBookItem[];
  actionAnim?: 'picking_book' | 'handover_book' | null;
  studentDisplayName?: string;
  elevatorState: ElevatorState;
  resetSignal: number;
  recenterSignal?: number;
  overviewSignal?: number;
  zoomDeltaSignal?: { delta: number; id: number } | null;
  teleportTarget: Vector3Data | null;
  onTeleportConsumed: () => void;
  onRecenterComplete?: () => void;
  onPositionUpdate: (pos: Vector3Data, yaw: number, anim: CharacterAnimState) => void;
  onArriveAtDestination: () => void;
  onManualOverride: () => void;
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, t);
}

export const LibrarianCharacter: React.FC<LibrarianCharacterProps> = ({
  navGridFloor1,
  navGridFloor2,
  cameraMode,
  waypoints,
  isGuiding,
  guideType,
  targetFacingAngle,
  targetBookWorldPos,
  hasArrived,
  isSeated,
  carriedBooks = [],
  actionAnim = null,
  studentDisplayName,
  elevatorState,
  resetSignal,
  recenterSignal = 0,
  overviewSignal = 0,
  zoomDeltaSignal = null,
  teleportTarget,
  onTeleportConsumed,
  onRecenterComplete,
  onPositionUpdate,
  onArriveAtDestination,
  onManualOverride,
}) => {
  const { camera, gl, size } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);

  const posRef = useRef<Vector3Data>({ x: 0, y: 0, z: 14.8 });
  const yawRef = useRef<number>(Math.PI);
  const jumpVelRef = useRef<number>(0);
  const jumpYRef = useRef<number>(0);
  const walkCycleRef = useRef<number>(0);
  const waypointIdxRef = useRef<number>(1);
  const arrivedNotifiedRef = useRef<boolean>(false);
  const reportTimerRef = useRef<number>(0);
  const sitBlendRef = useRef<number>(0);
  const animStateRef = useRef<CharacterAnimState>('idle');

  const camYawRef = useRef<number>(Math.PI);
  const camPitchRef = useRef<number>(0.36);
  const camDistRef = useRef<number>(5.4);
  const isDraggingRef = useRef<boolean>(false);
  const lastMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const camLookAtRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1.3, 14.8));
  const orbitControlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const recenterTransitionRef = useRef<{
    active: boolean;
    mode: 'recenter' | 'overview';
    elapsed: number;
    duration: number;
    startPos: THREE.Vector3;
    startLookAt: THREE.Vector3;
    startFov: number;
  } | null>(null);

  const keysRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    waypointIdxRef.current = 1;
    arrivedNotifiedRef.current = false;
  }, [waypoints, isGuiding]);

  useEffect(() => {
    if (resetSignal === 0) return;
    posRef.current = { x: 0, y: 0, z: 14.8 };
    yawRef.current = Math.PI;
    camYawRef.current = Math.PI;
    camPitchRef.current = 0.36;
    camDistRef.current = 5.4;
    jumpVelRef.current = 0;
    jumpYRef.current = 0;
    recenterTransitionRef.current = null;
    onPositionUpdate(posRef.current, yawRef.current, 'idle');
  }, [resetSignal, onPositionUpdate]);

  // Google Maps style camera recenter (never moves or teleports character)
  useEffect(() => {
    if (recenterSignal === 0) return;
    const insideCabin =
      Math.hypot(
        posRef.current.x - ELEVATOR_SHAFT_POS.x,
        posRef.current.z - ELEVATOR_SHAFT_POS.z
      ) < 1.35;

    const currentLook =
      orbitControlsRef.current?.target
        ? orbitControlsRef.current.target.clone()
        : camLookAtRef.current.clone();
    const startFov =
      camera instanceof THREE.PerspectiveCamera ? camera.fov : 52;

    camYawRef.current = yawRef.current;
    camPitchRef.current = 0.34;
    const isShortLand = size.width > size.height && size.height <= 520;
    camDistRef.current = insideCabin ? 3.8 : isShortLand ? 5.8 : 5.2;

    recenterTransitionRef.current = {
      active: true,
      mode: 'recenter',
      elapsed: 0,
      duration: 0.78,
      startPos: camera.position.clone(),
      startLookAt: currentLook,
      startFov,
    };
  }, [recenterSignal, camera, size.width, size.height]);

  useEffect(() => {
    if (!zoomDeltaSignal || zoomDeltaSignal.id === 0) return;
    camDistRef.current = Math.max(
      2.6,
      Math.min(12.5, camDistRef.current + zoomDeltaSignal.delta)
    );
  }, [zoomDeltaSignal]);

  // Library overview reset (smoothly frames the 2-floor atrium in Orbit mode)
  useEffect(() => {
    if (overviewSignal === 0) return;
    const currentLook =
      orbitControlsRef.current?.target
        ? orbitControlsRef.current.target.clone()
        : camLookAtRef.current.clone();
    const startFov =
      camera instanceof THREE.PerspectiveCamera ? camera.fov : 52;

    recenterTransitionRef.current = {
      active: true,
      mode: 'overview',
      elapsed: 0,
      duration: 0.8,
      startPos: camera.position.clone(),
      startLookAt: currentLook,
      startFov,
    };
  }, [overviewSignal, camera]);

  useEffect(() => {
    if (!teleportTarget) return;
    posRef.current = {
      x: teleportTarget.x,
      y: teleportTarget.y,
      z: teleportTarget.z,
    };
    onPositionUpdate(posRef.current, yawRef.current, isSeated ? 'sitting_idle' : 'idle');
    onTeleportConsumed();
  }, [teleportTarget, onTeleportConsumed, onPositionUpdate, isSeated]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const code = e.code;
      keysRef.current[code] = true;

      if (
        code === 'Space' &&
        jumpYRef.current <= 0.001 &&
        cameraMode !== 'orbit'
      ) {
        jumpVelRef.current = 5.2;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cameraMode]);

  // Keep camera aspect ratio & short-landscape FOV crisp without remounting Canvas on orientationchange
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const adaptiveFov = aspect > 1.65 && size.height <= 520 ? 58 : 52;
      camera.aspect = aspect;
      if (!recenterTransitionRef.current?.active) {
        camera.fov = adaptiveFov;
      }
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useEffect(() => {
    const dom = gl.domElement;
    let pinchStartDist: number | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (cameraMode === 'orbit') return;
      isDraggingRef.current = true;
      recenterTransitionRef.current = null;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current || cameraMode === 'orbit' || pinchStartDist !== null) {
        return;
      }
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      camYawRef.current -= dx * 0.0055;
      camPitchRef.current = Math.max(
        -0.35,
        Math.min(1.05, camPitchRef.current + dy * 0.0045)
      );
    };
    const onPointerUp = () => {
      isDraggingRef.current = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (cameraMode !== 'third-person') return;
      recenterTransitionRef.current = null;
      camDistRef.current = Math.max(
        2.6,
        Math.min(12.5, camDistRef.current + e.deltaY * 0.004)
      );
    };

    const getTouchDist = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2 && cameraMode === 'third-person') {
        pinchStartDist = getTouchDist(e.touches);
        isDraggingRef.current = false;
        recenterTransitionRef.current = null;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist !== null && cameraMode === 'third-person') {
        const cur = getTouchDist(e.touches);
        const diff = pinchStartDist - cur;
        pinchStartDist = cur;
        camDistRef.current = Math.max(
          2.6,
          Math.min(12.5, camDistRef.current + diff * 0.02)
        );
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchStartDist = null;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    dom.addEventListener('touchend', onTouchEnd);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
    };
  }, [gl, cameraMode]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;

    const moveForward =
      (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
      (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const moveRight =
      (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) -
      (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    const hasManualInput = moveForward !== 0 || moveRight !== 0;

    const insideCabin =
      Math.hypot(
        posRef.current.x - ELEVATOR_SHAFT_POS.x,
        posRef.current.z - ELEVATOR_SHAFT_POS.z
      ) < 1.25;
    const elevatorLocked =
      elevatorState.isMoving ||
      elevatorState.status === 'DOORS_CLOSING' ||
      elevatorState.status === 'MOVING_UP' ||
      elevatorState.status === 'MOVING_DOWN' ||
      elevatorState.status === 'ARRIVING' ||
      elevatorState.status === 'DOORS_OPENING' ||
      (insideCabin && elevatorState.doorState !== 'open');

    if (hasManualInput && isGuiding && !elevatorLocked) {
      onManualOverride();
    }

    let speedRatio = 0;

    if (insideCabin && (elevatorLocked || !isGuiding)) {
      // Smoothly lock character height onto live elevator cabin floor while inside
      posRef.current = {
        x: THREE.MathUtils.lerp(posRef.current.x, ELEVATOR_SHAFT_POS.x, dt * 8),
        y: THREE.MathUtils.lerp(posRef.current.y, elevatorState.cabinY, dt * 14),
        z: THREE.MathUtils.lerp(posRef.current.z, ELEVATOR_SHAFT_POS.z, dt * 8),
      };
      yawRef.current = lerpAngle(yawRef.current, 0, dt * 8);
      animStateRef.current = elevatorState.isMoving
        ? 'elevator_riding'
        : 'elevator_waiting';
    } else if (hasManualInput && !elevatorLocked) {
      const isRunning = Boolean(keys['ShiftLeft'] || keys['ShiftRight']);
      const speed = isRunning ? 6.4 : 3.6;

      const forwardX = Math.sin(camYawRef.current);
      const forwardZ = Math.cos(camYawRef.current);
      const rightX = -Math.cos(camYawRef.current);
      const rightZ = Math.sin(camYawRef.current);

      let vx = forwardX * moveForward + rightX * moveRight;
      let vz = forwardZ * moveForward + rightZ * moveRight;
      const len = Math.hypot(vx, vz) || 1;
      vx /= len;
      vz /= len;

      const nextX = posRef.current.x + vx * speed * dt;
      const nextZ = posRef.current.z + vz * speed * dt;

      // Check if walking on the Grand Staircase (x in [2.45, 4.75], z in [4.5, 10.7])
      const onStairs =
        nextX >= STAIRCASE_CENTER_X - 1.05 &&
        nextX <= STAIRCASE_CENTER_X + 1.05 &&
        nextZ >= STAIRCASE_NORTH_Z - 0.3 &&
        nextZ <= STAIRCASE_SOUTH_Z + 0.3;

      if (onStairs) {
        const progress = Math.max(
          0,
          Math.min(
            1,
            (STAIRCASE_SOUTH_Z - nextZ) / (STAIRCASE_SOUTH_Z - STAIRCASE_NORTH_Z)
          )
        );
        posRef.current = {
          x: nextX,
          y: Number((progress * FLOOR_HEIGHT).toFixed(2)),
          z: nextZ,
        };
      } else {
        const currentFloor = getFloorFromY(posRef.current.y);
        const activeGrid = currentFloor === 2 ? navGridFloor2 : navGridFloor1;
        const resolved = resolveCharacterMovement(
          activeGrid,
          posRef.current,
          nextX,
          nextZ
        );
        posRef.current = {
          x: resolved.x,
          y: currentFloor === 2 ? FLOOR_HEIGHT : 0,
          z: resolved.z,
        };
      }

      const targetYaw = Math.atan2(vx, vz);
      yawRef.current = lerpAngle(yawRef.current, targetYaw, dt * 11);
      speedRatio = isRunning ? 1.6 : 1.0;
      animStateRef.current = isRunning ? 'running' : 'walking';
    } else if (isGuiding && waypoints.length > 1) {
      const idx = waypointIdxRef.current;
      if (idx < waypoints.length) {
        const targetWp = waypoints[idx];
        const dx = targetWp.x - posRef.current.x;
        const dy = targetWp.y - posRef.current.y;
        const dz = targetWp.z - posRef.current.z;
        const horizDist = Math.hypot(dx, dz);

        if (Math.abs(dy) > 0.3 && horizDist < 0.35) {
          // Elevator vertical ride
          const stepY = Math.sign(dy) * Math.min(Math.abs(dy), 3.6 * dt);
          posRef.current = {
            x: posRef.current.x,
            y: posRef.current.y + stepY,
            z: posRef.current.z,
          };
          animStateRef.current = 'elevator_riding';
        } else if (horizDist < 0.18 && Math.abs(dy) <= 0.3) {
          posRef.current = { ...targetWp };
          waypointIdxRef.current += 1;
          if (waypointIdxRef.current >= waypoints.length) {
            if (!arrivedNotifiedRef.current) {
              arrivedNotifiedRef.current = true;
              onArriveAtDestination();
            }
          }
        } else {
          const guideSpeed = 4.3;
          const step = Math.min(horizDist, guideSpeed * dt);
          const vx = dx / (horizDist || 1);
          const vz = dz / (horizDist || 1);
          posRef.current = {
            x: posRef.current.x + vx * step,
            y: targetWp.y,
            z: posRef.current.z + vz * step,
          };
          const moveYaw = Math.atan2(vx, vz);
          yawRef.current = lerpAngle(yawRef.current, moveYaw, dt * 10);
          if (!isDraggingRef.current) {
            camYawRef.current = lerpAngle(camYawRef.current, moveYaw, dt * 2.4);
          }
          speedRatio = 1.1;
          animStateRef.current = 'walking';
        }
      } else if (targetFacingAngle !== null) {
        yawRef.current = lerpAngle(yawRef.current, targetFacingAngle, dt * 8);
        if (!arrivedNotifiedRef.current) {
          arrivedNotifiedRef.current = true;
          onArriveAtDestination();
        }
      }
    } else if ((hasArrived || isSeated) && targetFacingAngle !== null) {
      yawRef.current = lerpAngle(yawRef.current, targetFacingAngle, dt * 8);
      animStateRef.current = isSeated
        ? 'sitting_idle'
        : guideType === 'book'
          ? 'pointing'
          : 'idle';
    } else {
      animStateRef.current = elevatorState.isMoving
        ? 'elevator_waiting'
        : 'idle';
    }

    // Jump physics
    if (jumpYRef.current > 0 || jumpVelRef.current > 0) {
      jumpYRef.current += jumpVelRef.current * dt;
      jumpVelRef.current -= 15.5 * dt;
      if (jumpYRef.current <= 0) {
        jumpYRef.current = 0;
        jumpVelRef.current = 0;
      }
      animStateRef.current = 'jumping';
    }

    // Smooth sitting blend (0 = standing, 1 = seated on chair cushion)
    const shouldSit = isSeated && !hasManualInput && !isGuiding;
    sitBlendRef.current = THREE.MathUtils.lerp(
      sitBlendRef.current,
      shouldSit ? 1 : 0,
      dt * 6.5
    );
    const sit = sitBlendRef.current;

    if (rootRef.current) {
      rootRef.current.position.set(
        posRef.current.x,
        posRef.current.y + jumpYRef.current,
        posRef.current.z
      );
      rootRef.current.rotation.y = yawRef.current;
      rootRef.current.visible = cameraMode !== 'first-person';
    }

    const t = state.clock.elapsedTime;
    if (actionAnim === 'picking_book') {
      // Extending arm upward/forward to pick book from shelf
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          -1.65 + Math.sin(t * 9) * 0.14,
          dt * 12
        );
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = -0.25;
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.2;
      }
      animStateRef.current = 'picking_book';
    } else if (actionAnim === 'handover_book') {
      // Two-hand handover at Exit or Return Desk
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          -1.15,
          dt * 10
        );
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.x,
          -1.05,
          dt * 10
        );
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = -0.3;
      }
      animStateRef.current = 'handover_book';
    } else if (speedRatio > 0.05) {
      walkCycleRef.current += dt * 7.5 * speedRatio;
      const swing = Math.sin(walkCycleRef.current);
      const bob = Math.abs(Math.cos(walkCycleRef.current)) * 0.045;

      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = bob * (1 - sit);
        bodyGroupRef.current.position.z = 0;
      }
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing * 0.62;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing * 0.62;
      if (leftShinRef.current) leftShinRef.current.rotation.x = 0;
      if (rightShinRef.current) rightShinRef.current.rotation.x = 0;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.48;
      // Keep right arm cradling books when carrying
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x =
          carriedBooks.length > 0 ? -0.68 : swing * 0.48;
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x =
          carriedBooks.length > 0 ? -0.78 : -0.25;
      }
      if (headRef.current) headRef.current.rotation.y = Math.sin(t * 1.2) * 0.04;
    } else if (sit > 0.15) {
      // Sitting down & sitting idle / reading book pose on chair!
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = -0.32 * sit + Math.sin(t * 1.8) * 0.006;
        bodyGroupRef.current.position.z = -0.04 * sit;
      }
      if (leftLegRef.current) leftLegRef.current.rotation.x = -1.48 * sit;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -1.48 * sit;
      if (leftShinRef.current) leftShinRef.current.rotation.x = 1.48 * sit;
      if (rightShinRef.current) rightShinRef.current.rotation.x = 1.48 * sit;
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = (carriedBooks.length > 0 ? -0.95 : -0.72) * sit;
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = (carriedBooks.length > 0 ? -0.95 : -0.72) * sit;
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = (carriedBooks.length > 0 ? -0.65 : -0.35) * sit;
      }
      if (headRef.current) {
        headRef.current.rotation.x = (carriedBooks.length > 0 ? 0.25 : 0.12) * sit;
        headRef.current.rotation.y = Math.sin(t * 0.8) * 0.06;
      }
    } else if (hasArrived && guideType === 'book' && targetBookWorldPos) {
      // Pointing at target book shelf level
      const shelfHeightDiff =
        targetBookWorldPos.y - (posRef.current.y + 1.25);
      const pointPitch = -Math.PI / 2 - shelfHeightDiff * 0.55;
      const reachWave = Math.sin(t * 3.2) * 0.08;

      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = Math.sin(t * 2) * 0.012;
        bodyGroupRef.current.position.z = 0;
      }
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0;
      if (rightLegRef.current) rightLegRef.current.rotation.x = 0;
      if (leftShinRef.current) leftShinRef.current.rotation.x = 0;
      if (rightShinRef.current) rightShinRef.current.rotation.x = 0;
      if (leftArmRef.current) leftArmRef.current.rotation.x = 0.08;
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          pointPitch + reachWave,
          dt * 6
        );
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = -0.18 + reachWave * 0.5;
      }
      if (headRef.current) {
        headRef.current.rotation.x = -shelfHeightDiff * 0.22;
      }
    } else {
      // Idle standing animation
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = Math.sin(t * 2.1) * 0.014;
        bodyGroupRef.current.position.z = 0;
      }
      if (leftLegRef.current)
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
          leftLegRef.current.rotation.x,
          0,
          dt * 8
        );
      if (rightLegRef.current)
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
          rightLegRef.current.rotation.x,
          0,
          dt * 8
        );
      if (leftShinRef.current) leftShinRef.current.rotation.x = 0;
      if (rightShinRef.current) rightShinRef.current.rotation.x = 0;
      if (leftArmRef.current)
        leftArmRef.current.rotation.x = Math.sin(t * 1.8) * 0.03;
      if (rightArmRef.current)
        rightArmRef.current.rotation.x =
          carriedBooks.length > 0
            ? -0.7
            : -Math.sin(t * 1.8) * 0.03;
      if (rightForearmRef.current)
        rightForearmRef.current.rotation.x =
          carriedBooks.length > 0 ? -0.75 : -0.15;
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 0.9) * 0.1;
        headRef.current.rotation.x = 0;
      }
    }

    // Camera Follow & Smooth Ease-In-Out Recenter across BOTH floors
    const transition = recenterTransitionRef.current;
    const easeInOutCubic = (p: number) =>
      p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

    if (transition?.active && transition.mode === 'overview' && cameraMode === 'orbit') {
      transition.elapsed += dt;
      const rawT = Math.min(1, transition.elapsed / transition.duration);
      const ease = easeInOutCubic(rawT);
      const goalPos = new THREE.Vector3(0, 14.2, 26.5);
      const goalTarget = new THREE.Vector3(0, 2.8, 1.0);

      camera.position.lerpVectors(transition.startPos, goalPos, ease);
      if (orbitControlsRef.current) {
        orbitControlsRef.current.target.lerpVectors(
          transition.startLookAt,
          goalTarget,
          ease
        );
        orbitControlsRef.current.update();
      }
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(transition.startFov, 52, ease);
        camera.updateProjectionMatrix();
      }
      if (rawT >= 1) {
        recenterTransitionRef.current = null;
      }
    } else if (cameraMode === 'third-person') {
      const dist = camDistRef.current;
      const pitch = camPitchRef.current;
      const cy = camYawRef.current;

      const camOffsetX = -Math.sin(cy) * Math.cos(pitch) * dist;
      const camOffsetY = Math.sin(pitch) * dist + 1.55;
      const camOffsetZ = -Math.cos(cy) * Math.cos(pitch) * dist;

      const activeGrid =
        getFloorFromY(posRef.current.y) === 2 ? navGridFloor2 : navGridFloor1;
      const safeCam = clampCameraToSafeClearance(
        activeGrid,
        posRef.current,
        posRef.current.x + camOffsetX,
        posRef.current.y + jumpYRef.current + camOffsetY,
        posRef.current.z + camOffsetZ
      );

      const targetLook = new THREE.Vector3(
        posRef.current.x,
        posRef.current.y + jumpYRef.current + (sit > 0.5 ? 0.95 : 1.18),
        posRef.current.z
      );
      const desiredCamVec = new THREE.Vector3(safeCam.x, safeCam.y, safeCam.z);

      if (transition?.active && transition.mode === 'recenter') {
        transition.elapsed += dt;
        const rawT = Math.min(1, transition.elapsed / transition.duration);
        const ease = easeInOutCubic(rawT);
        const aspect = size.width / Math.max(1, size.height);
        const goalFov = aspect > 1.65 && size.height <= 520 ? 58 : 52;

        camera.position.lerpVectors(transition.startPos, desiredCamVec, ease);
        camLookAtRef.current.lerpVectors(transition.startLookAt, targetLook, ease);

        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = THREE.MathUtils.lerp(transition.startFov, goalFov, ease);
          camera.updateProjectionMatrix();
        }
        if (rawT >= 1) {
          recenterTransitionRef.current = null;
          onRecenterComplete?.();
        }
      } else {
        camera.position.lerp(desiredCamVec, Math.min(1, dt * 8));
        camLookAtRef.current.lerp(targetLook, Math.min(1, dt * 10));
      }
      camera.lookAt(camLookAtRef.current);
    } else if (cameraMode === 'first-person') {
      const eyeY = posRef.current.y + jumpYRef.current + (sit > 0.5 ? 1.25 : 1.62);
      camera.position.set(posRef.current.x, eyeY, posRef.current.z);
      const lookX =
        posRef.current.x +
        Math.sin(camYawRef.current) * Math.cos(camPitchRef.current) * 5;
      const lookY = eyeY - Math.sin(camPitchRef.current) * 3.5;
      const lookZ =
        posRef.current.z +
        Math.cos(camYawRef.current) * Math.cos(camPitchRef.current) * 5;
      camera.lookAt(lookX, lookY, lookZ);
    }

    reportTimerRef.current += dt;
    if (reportTimerRef.current >= 0.07) {
      reportTimerRef.current = 0;
      onPositionUpdate(posRef.current, yawRef.current, animStateRef.current);
    }
  });

  return (
    <>
      {cameraMode === 'orbit' && (
        <OrbitControls
          ref={orbitControlsRef}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2.05}
          minDistance={3}
          maxDistance={46}
          target={[0, 2.8, 2]}
          onStart={() => {
            recenterTransitionRef.current = null;
          }}
        />
      )}

      <group ref={rootRef} position={[0, 0, 14.8]} name="librarian-guide">
        {studentDisplayName && (
          <Html position={[0, isSeated ? 1.62 : 1.98, 0]} center distanceFactor={11} zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-full border border-cyan-400/60 bg-slate-950/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200 shadow">
              {studentDisplayName} (You)
            </div>
          </Html>
        )}

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.28, 0.36, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
        </mesh>

        <group ref={bodyGroupRef}>
          <mesh position={[0, 1.08, 0]} castShadow>
            <boxGeometry args={[0.42, 0.56, 0.24]} />
            <meshStandardMaterial color="#0f2942" roughness={0.45} metalness={0.15} />
          </mesh>
          <mesh position={[0, 1.12, 0.11]}>
            <boxGeometry args={[0.16, 0.44, 0.04]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
          </mesh>
          <mesh position={[0.13, 1.22, 0.125]}>
            <boxGeometry args={[0.09, 0.06, 0.02]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#0ea5e9"
              emissiveIntensity={1.2}
            />
          </mesh>

          <group ref={headRef} position={[0, 1.48, 0]}>
            <mesh position={[0, -0.09, 0]}>
              <cylinderGeometry args={[0.055, 0.065, 0.1, 10]} />
              <meshStandardMaterial color="#e2b494" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.06, 0]} castShadow>
              <sphereGeometry args={[0.145, 18, 18]} />
              <meshStandardMaterial color="#e8bea0" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.12, -0.02]} castShadow>
              <sphereGeometry args={[0.152, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              <meshStandardMaterial color="#1e293b" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.075, 0.132]}>
              <boxGeometry args={[0.2, 0.045, 0.03]} />
              <meshStandardMaterial
                color="#0284c7"
                emissive="#38bdf8"
                emissiveIntensity={0.85}
                metalness={0.5}
              />
            </mesh>
          </group>

          <group ref={leftArmRef} position={[-0.27, 1.31, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow>
              <boxGeometry args={[0.11, 0.3, 0.11]} />
              <meshStandardMaterial color="#0f2942" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow>
              <boxGeometry args={[0.09, 0.24, 0.09]} />
              <meshStandardMaterial color="#e8bea0" roughness={0.55} />
            </mesh>
          </group>

          <group ref={rightArmRef} position={[0.27, 1.31, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <boxGeometry args={[0.11, 0.28, 0.11]} />
              <meshStandardMaterial color="#0f2942" roughness={0.45} />
            </mesh>
            <group ref={rightForearmRef} position={[0, -0.28, 0]}>
              <mesh position={[0, -0.12, 0]} castShadow>
                <boxGeometry args={[0.09, 0.24, 0.09]} />
                <meshStandardMaterial color="#e8bea0" roughness={0.55} />
              </mesh>
              <mesh position={[0, -0.2, 0]}>
                <boxGeometry args={[0.1, 0.035, 0.1]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#22d3ee"
                  emissiveIntensity={1.6}
                />
              </mesh>
              {/* Physical 3D Stack of Carried Books in Character's Hand */}
              {carriedBooks.length > 0 && (
                <group position={[-0.08, -0.22, 0.18]} rotation={[0.45, 0, 0]}>
                  {carriedBooks.slice(0, 5).map((bk, idx) => (
                    <group key={bk.holdId} position={[0, idx * 0.055, 0]}>
                      <mesh castShadow>
                        <boxGeometry args={[0.24, 0.046, 0.31]} />
                        <meshStandardMaterial
                          color={bk.coverColor || '#0284c7'}
                          roughness={0.35}
                        />
                      </mesh>
                      {/* White page edges */}
                      <mesh position={[0.01, 0, 0]}>
                        <boxGeometry args={[0.225, 0.034, 0.295]} />
                        <meshStandardMaterial color="#f8fafc" roughness={0.85} />
                      </mesh>
                    </group>
                  ))}
                </group>
              )}
            </group>
          </group>

          {/* Articulated Left & Right Legs (Thigh + Knee/Shin for realistic sitting!) */}
          <group ref={leftLegRef} position={[-0.11, 0.78, 0]}>
            <mesh position={[0, -0.17, 0]} castShadow>
              <boxGeometry args={[0.15, 0.34, 0.16]} />
              <meshStandardMaterial color="#1e293b" roughness={0.65} />
            </mesh>
            <group ref={leftShinRef} position={[0, -0.34, 0]}>
              <mesh position={[0, -0.17, 0]} castShadow>
                <boxGeometry args={[0.14, 0.34, 0.15]} />
                <meshStandardMaterial color="#1e293b" roughness={0.65} />
              </mesh>
              <mesh position={[0, -0.38, 0.035]} castShadow>
                <boxGeometry args={[0.16, 0.09, 0.23]} />
                <meshStandardMaterial color="#090d16" roughness={0.4} />
              </mesh>
            </group>
          </group>

          <group ref={rightLegRef} position={[0.11, 0.78, 0]}>
            <mesh position={[0, -0.17, 0]} castShadow>
              <boxGeometry args={[0.15, 0.34, 0.16]} />
              <meshStandardMaterial color="#1e293b" roughness={0.65} />
            </mesh>
            <group ref={rightShinRef} position={[0, -0.34, 0]}>
              <mesh position={[0, -0.17, 0]} castShadow>
                <boxGeometry args={[0.14, 0.34, 0.15]} />
                <meshStandardMaterial color="#1e293b" roughness={0.65} />
              </mesh>
              <mesh position={[0, -0.38, 0.035]} castShadow>
                <boxGeometry args={[0.16, 0.09, 0.23]} />
                <meshStandardMaterial color="#090d16" roughness={0.4} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </>
  );
};
