import React, { useMemo, useRef } from 'react';
import { Html, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ElevatorState, Vector3Data } from '../../types/library';
import {
  ELEVATOR_CONFIG,
  ELEVATOR_SHAFT_POS,
  FLOOR_HEIGHT,
  STAIRCASE_CENTER_X,
  STAIRCASE_NORTH_Z,
  STAIRCASE_SOUTH_Z,
} from '../../utils/spatial';

interface ElevatorAndStairsProps {
  elevatorState: ElevatorState;
  characterPos: Vector3Data;
  onInteractElevator: () => void;
}

export const ElevatorAndStairs: React.FC<ElevatorAndStairsProps> = ({
  elevatorState,
  characterPos,
  onInteractElevator,
}) => {
  const cabinRef = useRef<THREE.Group>(null);
  const leftDoorRef = useRef<THREE.Mesh>(null);
  const rightDoorRef = useRef<THREE.Mesh>(null);

  const f1Y = ELEVATOR_CONFIG.floor1Y;
  const f2Y = ELEVATOR_CONFIG.floor2Y ?? FLOOR_HEIGHT;
  const elevatorBusy =
    elevatorState.isMoving ||
    elevatorState.status === 'DOORS_CLOSING' ||
    elevatorState.status === 'MOVING_UP' ||
    elevatorState.status === 'MOVING_DOWN' ||
    elevatorState.status === 'ARRIVING' ||
    elevatorState.status === 'DOORS_OPENING';

  const isNearElevator = useMemo(() => {
    const dx = characterPos.x - ELEVATOR_SHAFT_POS.x;
    const dz = characterPos.z - (ELEVATOR_SHAFT_POS.z + 1.5);
    return Math.hypot(dx, dz) < 3.6;
  }, [characterPos.x, characterPos.z]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const doorsMustStayShut =
      elevatorState.isMoving ||
      elevatorState.status === 'MOVING_UP' ||
      elevatorState.status === 'MOVING_DOWN' ||
      elevatorState.status === 'ARRIVING' ||
      elevatorState.doorState === 'closed';

    const desiredDoorProgress = doorsMustStayShut
      ? 0
      : typeof elevatorState.doorOpenProgress === 'number'
        ? Math.max(0, Math.min(1, elevatorState.doorOpenProgress))
        : elevatorState.doorState === 'open' || elevatorState.doorState === 'opening'
          ? 1
          : 0;

    if (leftDoorRef.current && rightDoorRef.current) {
      const targetLeftX = -0.51 - desiredDoorProgress * 0.52;
      const targetRightX = 0.51 + desiredDoorProgress * 0.52;
      leftDoorRef.current.position.x = THREE.MathUtils.lerp(
        leftDoorRef.current.position.x,
        targetLeftX,
        dt * 12
      );
      rightDoorRef.current.position.x = THREE.MathUtils.lerp(
        rightDoorRef.current.position.x,
        targetRightX,
        dt * 12
      );
    }

    if (cabinRef.current) {
      const targetY =
        typeof elevatorState.cabinY === 'number'
          ? elevatorState.cabinY
          : elevatorState.currentFloor === 2
            ? f2Y
            : f1Y;
      // Only allow vertical movement when doors are closed
      if (
        Math.abs(cabinRef.current.position.y - targetY) > 0.002 &&
        (doorsMustStayShut || !elevatorState.isMoving)
      ) {
        cabinRef.current.position.y = THREE.MathUtils.lerp(
          cabinRef.current.position.y,
          targetY,
          dt * 14
        );
      }
    }
  });

  // 22 steps rising from South (z = 10.6, y = 0) to North (z = 4.6, y = 5.6)
  const stairSteps = useMemo(() => {
    const totalSteps = 22;
    const run = STAIRCASE_SOUTH_Z - STAIRCASE_NORTH_Z; // 6.0m
    const stepDepth = run / totalSteps;
    const stepRise = f2Y / totalSteps;
    return Array.from({ length: totalSteps }, (_, i) => ({
      y: (i + 0.5) * stepRise,
      z: STAIRCASE_SOUTH_Z - (i + 0.5) * stepDepth,
      h: stepRise,
      d: stepDepth + 0.04,
    }));
  }, [f2Y]);

  return (
    <group name="elevator-and-staircase">
      {/* ==================== 3D GLASS ELEVATOR (x = -3.4, z = 8.4) ==================== */}
      <group position={[ELEVATOR_SHAFT_POS.x, 0, ELEVATOR_SHAFT_POS.z]}>
        {/* Four Vertical Steel Shaft Columns (Floor 1 to Roof) */}
        {[
          [-1.12, -1.12],
          [1.12, -1.12],
          [-1.12, 1.12],
          [1.12, 1.12],
        ].map(([cx, cz], idx) => (
          <mesh key={`elev-col-${idx}`} position={[cx, 5.5, cz]} castShadow>
            <boxGeometry args={[0.14, 11.0, 0.14]} />
            <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.25} />
          </mesh>
        ))}

        {/* Shaft Glass Back & Sides */}
        <mesh position={[0, 5.5, -1.14]}>
          <boxGeometry args={[2.2, 11.0, 0.05]} />
          <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.18} roughness={0.08} />
        </mesh>
        {[-1.14, 1.14].map((sx, idx) => (
          <mesh key={`elev-side-${idx}`} position={[sx, 5.5, 0]}>
            <boxGeometry args={[0.05, 11.0, 2.2]} />
            <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.18} roughness={0.08} />
          </mesh>
        ))}

        {/* Floor 1 & Floor 2 External Call Panels & Floor Badges */}
        {[0, f2Y].map((fy, fIdx) => (
          <group key={`elev-landing-${fIdx}`} position={[0, fy, 0]}>
            {/* Doorway Header Arch */}
            <mesh position={[0, 2.75, 1.12]}>
              <boxGeometry args={[2.3, 0.35, 0.16]} />
              <meshStandardMaterial color="#0f172a" metalness={0.6} />
            </mesh>
            <Text
              position={[0, 2.76, 1.22]}
              fontSize={0.14}
              color={elevatorBusy ? '#fbbf24' : '#38bdf8'}
              anchorX="center"
              anchorY="middle"
            >
              {elevatorState.status === 'MOVING_UP'
                ? `ELEVATOR ▲ TO F2`
                : elevatorState.status === 'MOVING_DOWN'
                  ? `ELEVATOR ▼ TO F1`
                  : `ELEVATOR • F${elevatorState.currentFloor} (${elevatorState.status})`}
            </Text>

            {/* Call Button Box (Right of Door) */}
            <group
              position={[1.32, 1.25, 1.18]}
              onClick={(e) => {
                e.stopPropagation();
                if (!elevatorBusy) {
                  onInteractElevator();
                }
              }}
            >
              <mesh>
                <boxGeometry args={[0.24, 0.42, 0.08]} />
                <meshStandardMaterial color="#0f172a" metalness={0.7} />
              </mesh>
              <mesh position={[0, 0.08, 0.05]}>
                <circleGeometry args={[0.045, 16]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#22d3ee"
                  emissiveIntensity={1.8}
                />
              </mesh>
              <mesh position={[0, -0.06, 0.05]}>
                <circleGeometry args={[0.045, 16]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#0ea5e9"
                  emissiveIntensity={1.5}
                />
              </mesh>
            </group>
          </group>
        ))}

        {/* Moving Elevator Cabin */}
        <group ref={cabinRef} position={[0, 0, 0]}>
          {/* Cabin Floor */}
          <mesh position={[0, 0.06, 0]} receiveShadow>
            <boxGeometry args={[2.1, 0.12, 2.1]} />
            <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.35} />
          </mesh>
          {/* Cabin Ceiling + Interior Warm Cyan Light */}
          <mesh position={[0, 2.52, 0]}>
            <boxGeometry args={[2.1, 0.1, 2.1]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} />
          </mesh>
          <mesh position={[0, 2.45, 0]}>
            <boxGeometry args={[1.4, 0.03, 1.4]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#38bdf8"
              emissiveIntensity={1.8}
            />
          </mesh>
          {/* Back & Side Cabin Panels */}
          <mesh position={[0, 1.28, -1.0]}>
            <boxGeometry args={[2.06, 2.4, 0.06]} />
            <meshStandardMaterial color="#162238" metalness={0.4} roughness={0.3} />
          </mesh>
          {[-1.0, 1.0].map((cx, i) => (
            <mesh key={`cab-wall-${i}`} position={[cx, 1.28, 0]}>
              <boxGeometry args={[0.06, 2.4, 2.02]} />
              <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.3} roughness={0.1} />
            </mesh>
          ))}
          {/* Internal Control Panel */}
          <mesh position={[0.88, 1.25, 0.68]}>
            <boxGeometry args={[0.06, 0.5, 0.24]} />
            <meshStandardMaterial color="#020617" />
          </mesh>
          <Text
            position={[0.84, 1.38, 0.68]}
            rotation={[0, -Math.PI / 2, 0]}
            fontSize={0.09}
            color="#22d3ee"
          >
            {elevatorState.status === 'MOVING_UP'
              ? `▲ F${elevatorState.targetFloor}`
              : elevatorState.status === 'MOVING_DOWN'
                ? `▼ F${elevatorState.targetFloor}`
                : `F${elevatorState.currentFloor}`}
          </Text>

          {/* Animated Sliding Twin Doors (Front +Z) */}
          <mesh ref={leftDoorRef} position={[-0.98, 1.28, 1.02]}>
            <boxGeometry args={[1.0, 2.4, 0.06]} />
            <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.48} roughness={0.12} metalness={0.25} />
          </mesh>
          <mesh ref={rightDoorRef} position={[0.98, 1.28, 1.02]}>
            <boxGeometry args={[1.0, 2.4, 0.06]} />
            <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.48} roughness={0.12} metalness={0.25} />
          </mesh>
        </group>

        {/* Interactive Floating Prompt */}
        {isNearElevator && !elevatorBusy && (
          <Html position={[0, (characterPos.y >= 3 ? f2Y : 0) + 2.35, 1.4]} center>
            <button
              onClick={onInteractElevator}
              className="whitespace-nowrap rounded-xl border border-cyan-300/70 bg-slate-950/90 px-3.5 py-1.5 font-mono text-[11px] font-bold text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.45)] transition hover:bg-cyan-500 hover:text-slate-950"
            >
              [ INTERACT WITH ELEVATOR ]
            </button>
          </Html>
        )}
      </group>

      {/* ==================== GRAND STAIRCASE (x = 3.6, z = 10.6 -> 4.6) ==================== */}
      <group name="grand-staircase">
        {stairSteps.map((step, idx) => (
          <group key={`stair-${idx}`} position={[STAIRCASE_CENTER_X, step.y, step.z]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[2.3, step.h, step.d]} />
              <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.25} />
            </mesh>
            {/* Cyan LED step edge */}
            <mesh position={[0, step.h / 2 + 0.005, step.d / 2 - 0.02]}>
              <boxGeometry args={[2.26, 0.02, 0.04]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#0ea5e9"
                emissiveIntensity={1.1}
              />
            </mesh>
          </group>
        ))}

        {/* Sloped Glass Balustrades on Left & Right of Staircase */}
        {[STAIRCASE_CENTER_X - 1.18, STAIRCASE_CENTER_X + 1.18].map((rx, idx) => (
          <mesh
            key={`stair-rail-${idx}`}
            position={[rx, f2Y / 2 + 0.52, (STAIRCASE_SOUTH_Z + STAIRCASE_NORTH_Z) / 2]}
            rotation={[Math.atan2(f2Y, STAIRCASE_SOUTH_Z - STAIRCASE_NORTH_Z), 0, 0]}
          >
            <boxGeometry args={[0.06, 1.0, 8.25]} />
            <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.3} roughness={0.1} />
          </mesh>
        ))}

        <Text
          position={[STAIRCASE_CENTER_X, 2.9, STAIRCASE_SOUTH_Z + 0.1]}
          fontSize={0.18}
          color="#7dd3fc"
          anchorX="center"
          anchorY="middle"
        >
          STAIRCASE TO FLOOR 2
        </Text>
      </group>
    </group>
  );
};
