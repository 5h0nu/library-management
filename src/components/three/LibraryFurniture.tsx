import React, { useEffect, useRef } from 'react';
import { Html, Text } from '@react-three/drei';
import * as THREE from 'three';
import type {
  FurnitureItem,
  SeatRecord,
  Vector3Data,
} from '../../types/library';

interface LibraryFurnitureProps {
  furniture: FurnitureItem[];
  seats: SeatRecord[];
  selectedSeatCode?: string | null;
  mySeatCode?: string | null;
  characterPos?: Vector3Data;
  isCheckedIn?: boolean;
  onClickCheckInDesk?: () => void;
  onClickCheckOutDesk?: () => void;
  onClickReturnDesk?: () => void;
  onSelectSeat3D?: (seat: SeatRecord) => void;
  onInteractFurniture?: (item: FurnitureItem) => void;
}

function seatStatusHex(
  seat: SeatRecord,
  selectedSeatCode?: string | null,
  mySeatCode?: string | null
): string {
  if (seat.seatCode === selectedSeatCode || seat.seatCode === mySeatCode) {
    return '#3b82f6'; // BLUE = Selected / Assigned
  }
  switch (seat.status) {
    case 'available':
      return '#10b981'; // GREEN
    case 'occupied':
      return '#ef4444'; // RED
    case 'reserved':
      return '#f59e0b'; // YELLOW
    case 'maintenance':
      return '#64748b'; // GREY
  }
}

export const LibraryFurniture: React.FC<LibraryFurnitureProps> = ({
  furniture,
  seats,
  selectedSeatCode,
  mySeatCode,
  characterPos,
  isCheckedIn,
  onClickCheckInDesk,
  onClickCheckOutDesk,
  onClickReturnDesk,
  onSelectSeat3D,
  onInteractFurniture,
}) => {
  const seatInstRef = useRef<THREE.InstancedMesh>(null);
  const backInstRef = useRef<THREE.InstancedMesh>(null);
  const armLeftInstRef = useRef<THREE.InstancedMesh>(null);
  const armRightInstRef = useRef<THREE.InstancedMesh>(null);
  const legInstRef = useRef<THREE.InstancedMesh>(null);
  const baseInstRef = useRef<THREE.InstancedMesh>(null);
  const ringInstRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (
      !seatInstRef.current ||
      !backInstRef.current ||
      !armLeftInstRef.current ||
      !armRightInstRef.current ||
      !legInstRef.current ||
      !baseInstRef.current ||
      !ringInstRef.current
    ) {
      return;
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    seats.forEach((seat, idx) => {
      const baseY = seat.position.y;
      const yaw = seat.facingYaw;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const hex = seatStatusHex(seat, selectedSeatCode, mySeatCode);
      color.set(hex);

      // Seat Cushion
      dummy.position.set(seat.position.x, baseY + 0.46, seat.position.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.46, 0.065, 0.44);
      dummy.updateMatrix();
      seatInstRef.current!.setMatrixAt(idx, dummy.matrix);
      seatInstRef.current!.setColorAt(idx, color);

      // Backrest (aligned behind the seat relative to facingYaw)
      const bx = seat.position.x - sin * 0.21;
      const bz = seat.position.z - cos * 0.21;
      dummy.position.set(bx, baseY + 0.72, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.44, 0.46, 0.055);
      dummy.updateMatrix();
      backInstRef.current!.setMatrixAt(idx, dummy.matrix);

      // Left & Right Armrests (aligned along chair's local X axis)
      const rightX = cos;
      const rightZ = -sin;
      dummy.position.set(
        seat.position.x - rightX * 0.22,
        baseY + 0.61,
        seat.position.z - rightZ * 0.22
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.05, 0.045, 0.34);
      dummy.updateMatrix();
      armLeftInstRef.current!.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(
        seat.position.x + rightX * 0.22,
        baseY + 0.61,
        seat.position.z + rightZ * 0.22
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.05, 0.045, 0.34);
      dummy.updateMatrix();
      armRightInstRef.current!.setMatrixAt(idx, dummy.matrix);

      // Pedestal Stem
      dummy.position.set(seat.position.x, baseY + 0.23, seat.position.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.075, 0.42, 0.075);
      dummy.updateMatrix();
      legInstRef.current!.setMatrixAt(idx, dummy.matrix);

      // 5-Star Base Disc
      dummy.position.set(seat.position.x, baseY + 0.04, seat.position.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.44, 0.04, 0.44);
      dummy.updateMatrix();
      baseInstRef.current!.setMatrixAt(idx, dummy.matrix);

      // Floor Status Ring
      const isHighlighted =
        seat.seatCode === selectedSeatCode || seat.seatCode === mySeatCode;
      const ringScale = isHighlighted ? 0.46 : 0.34;
      dummy.position.set(seat.position.x, baseY + 0.018, seat.position.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(ringScale, ringScale, 1);
      dummy.updateMatrix();
      ringInstRef.current!.setMatrixAt(idx, dummy.matrix);
      ringInstRef.current!.setColorAt(idx, color);
    });

    seatInstRef.current.instanceMatrix.needsUpdate = true;
    if (seatInstRef.current.instanceColor) {
      seatInstRef.current.instanceColor.needsUpdate = true;
    }
    backInstRef.current.instanceMatrix.needsUpdate = true;
    armLeftInstRef.current.instanceMatrix.needsUpdate = true;
    armRightInstRef.current.instanceMatrix.needsUpdate = true;
    legInstRef.current.instanceMatrix.needsUpdate = true;
    baseInstRef.current.instanceMatrix.needsUpdate = true;
    ringInstRef.current.instanceMatrix.needsUpdate = true;
    if (ringInstRef.current.instanceColor) {
      ringInstRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, selectedSeatCode, mySeatCode]);

  const highlightedSeat = seats.find(
    (s) => s.seatCode === selectedSeatCode || s.seatCode === mySeatCode
  );

  return (
    <group name="library-two-floor-furniture">
      {/* Instanced Chairs for all Floor 1 & Floor 2 database seats (frustumCulled={false} prevents origin-cull bug) */}
      {seats.length > 0 && (
        <>
          <instancedMesh
            key={`seat-cushion-${seats.length}`}
            ref={seatInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
                onSelectSeat3D?.(seats[e.instanceId]);
              }
            }}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.45} metalness={0.08} />
          </instancedMesh>
          <instancedMesh
            key={`seat-back-${seats.length}`}
            ref={backInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              if (typeof e.instanceId === 'number' && seats[e.instanceId]) {
                onSelectSeat3D?.(seats[e.instanceId]);
              }
            }}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#1e293b" roughness={0.48} metalness={0.12} />
          </instancedMesh>
          <instancedMesh
            key={`seat-arm-l-${seats.length}`}
            ref={armLeftInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            castShadow
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.35} />
          </instancedMesh>
          <instancedMesh
            key={`seat-arm-r-${seats.length}`}
            ref={armRightInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            castShadow
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.35} />
          </instancedMesh>
          <instancedMesh
            key={`seat-leg-${seats.length}`}
            ref={legInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            castShadow
          >
            <cylinderGeometry args={[0.5, 0.65, 1, 10]} />
            <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.22} />
          </instancedMesh>
          <instancedMesh
            key={`seat-base-${seats.length}`}
            ref={baseInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
            receiveShadow
          >
            <cylinderGeometry args={[0.48, 0.52, 1, 12]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.3} />
          </instancedMesh>
          <instancedMesh
            key={`seat-ring-${seats.length}`}
            ref={ringInstRef}
            args={[undefined, undefined, seats.length]}
            frustumCulled={false}
          >
            <ringGeometry args={[0.68, 1.0, 24]} />
            <meshBasicMaterial transparent opacity={0.78} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      )}

      {/* Floating Highlight Beacon on Selected / Booked Seat */}
      {highlightedSeat && (
        <group
          position={[
            highlightedSeat.position.x,
            highlightedSeat.position.y + 1.45,
            highlightedSeat.position.z,
          ]}
        >
          <Html center distanceFactor={10} zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-lg border border-blue-400 bg-slate-950/90 px-2.5 py-1 font-mono text-[10px] font-bold text-blue-200 shadow-lg">
              SEAT {highlightedSeat.seatCode} • F{highlightedSeat.floorNumber}
            </div>
          </Html>
        </group>
      )}

      {/* Furniture Items across Floor 1 & Floor 2 */}
      {furniture.map((item) => {
        if (
          item.type === 'checkin_desk' ||
          item.type === 'checkout_desk' ||
          item.type === 'return_desk'
        ) {
          const isCheckin = item.type === 'checkin_desk';
          const isReturn = item.type === 'return_desk';
          const accent = isCheckin
            ? '#22d3ee'
            : isReturn
              ? '#10b981'
              : '#f59e0b';
          const dist = characterPos
            ? Math.hypot(
                characterPos.x - item.position.x,
                characterPos.z - item.position.z
              )
            : 99;
          const isNear = dist < 4.5 && characterPos && characterPos.y < 2.5;

          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                if (isCheckin) {
                  onClickCheckInDesk?.();
                } else if (isReturn) {
                  onClickReturnDesk?.();
                } else {
                  onClickCheckOutDesk?.();
                }
              }}
            >
              {/* Counter Body */}
              <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 1.08, item.size.depth]} />
                <meshStandardMaterial color="#101b30" roughness={0.35} metalness={0.4} />
              </mesh>
              <mesh position={[0, 1.1, 0]} castShadow>
                <boxGeometry args={[item.size.width + 0.12, 0.06, item.size.depth + 0.12]} />
                <meshStandardMaterial color="#334155" roughness={0.2} metalness={0.55} />
              </mesh>
              {/* Glowing LED Trim */}
              <mesh position={[0, 0.94, item.size.depth / 2 + 0.01]}>
                <boxGeometry args={[item.size.width - 0.16, 0.05, 0.02]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={1.9}
                />
              </mesh>
              {/* Monitor + Keyboard */}
              <mesh position={[-0.45, 1.35, -0.1]}>
                <boxGeometry args={[0.72, 0.42, 0.04]} />
                <meshStandardMaterial color="#020617" />
              </mesh>
              <mesh position={[-0.45, 1.35, -0.075]}>
                <planeGeometry args={[0.64, 0.34]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={1.3}
                />
              </mesh>
              <mesh position={[-0.45, 1.14, 0.22]}>
                <boxGeometry args={[0.42, 0.02, 0.14]} />
                <meshStandardMaterial color="#334155" />
              </mesh>

              {/* Extra Book Scanner Pad, Payment Terminal & QR Display for Return Desk */}
              {isReturn && (
                <>
                  {/* Book Scanning Pad */}
                  <mesh position={[0.35, 1.14, 0.15]}>
                    <boxGeometry args={[0.44, 0.03, 0.34]} />
                    <meshStandardMaterial color="#0f172a" metalness={0.6} />
                  </mesh>
                  <mesh position={[0.35, 1.16, 0.15]}>
                    <planeGeometry args={[0.36, 0.04]} />
                    <meshStandardMaterial
                      color="#22d3ee"
                      emissive="#22d3ee"
                      emissiveIntensity={2.2}
                    />
                  </mesh>
                  {/* QR & Payment Terminal */}
                  <mesh position={[0.92, 1.28, 0.08]} rotation={[-0.25, 0, 0]}>
                    <boxGeometry args={[0.32, 0.34, 0.05]} />
                    <meshStandardMaterial color="#020617" />
                  </mesh>
                  <mesh position={[0.92, 1.29, 0.11]} rotation={[-0.25, 0, 0]}>
                    <planeGeometry args={[0.24, 0.24]} />
                    <meshStandardMaterial
                      color="#f8fafc"
                      emissive="#38bdf8"
                      emissiveIntensity={0.65}
                    />
                  </mesh>
                </>
              )}

              {/* Desk Lamp */}
              <mesh position={[-1.02, 1.38, 0.1]}>
                <sphereGeometry args={[0.09, 12, 12]} />
                <meshStandardMaterial
                  color="#e0f2fe"
                  emissive={accent}
                  emissiveIntensity={1.5}
                />
              </mesh>
              {/* Front Signage */}
              <Text
                position={[0, 0.56, item.size.depth / 2 + 0.03]}
                fontSize={0.145}
                color="#f8fafc"
                anchorX="center"
                anchorY="middle"
                maxWidth={2.5}
              >
                {isCheckin
                  ? 'LIBRARY STUDENT CHECK-IN'
                  : isReturn
                    ? 'BOOK RETURN COUNTER'
                    : 'EXIT & CHECKOUT DESK'}
              </Text>

              {/* Floating Interactive Prompt */}
              {(isNear || (isCheckin && !isCheckedIn)) && (
                <Html position={[0, 2.05, 0.35]} center distanceFactor={10} zIndexRange={[20, 0]}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCheckin) {
                        onClickCheckInDesk?.();
                      } else if (isReturn) {
                        onClickReturnDesk?.();
                      } else {
                        onClickCheckOutDesk?.();
                      }
                    }}
                    className={`whitespace-nowrap rounded-xl border px-3 py-1.5 font-mono text-[10px] font-bold shadow-xl transition ${
                      isCheckin
                        ? 'border-cyan-300 bg-slate-950/90 text-cyan-200 hover:bg-cyan-500 hover:text-slate-950'
                        : isReturn
                          ? 'border-emerald-300 bg-slate-950/90 text-emerald-200 hover:bg-emerald-400 hover:text-slate-950'
                          : 'border-amber-300 bg-slate-950/90 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                    }`}
                  >
                    {isCheckin
                      ? '[ CLICK TO CHECK IN ]'
                      : isReturn
                        ? '[ CLICK TO RETURN BOOKS ]'
                        : '[ CLICK TO CHECK OUT ]'}
                  </button>
                </Html>
              )}
            </group>
          );
        }

        if (item.type === 'study_table' || item.type === 'group_table') {
          const isGroup = item.type === 'group_table';
          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onInteractFurniture?.(item);
              }}
            >
              <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 0.06, item.size.depth]} />
                <meshStandardMaterial
                  color={isGroup ? '#5c3c24' : '#6b472b'}
                  roughness={0.44}
                  metalness={0.05}
                />
              </mesh>
              {[
                [-item.size.width / 2 + 0.12, -item.size.depth / 2 + 0.1],
                [item.size.width / 2 - 0.12, -item.size.depth / 2 + 0.1],
                [-item.size.width / 2 + 0.12, item.size.depth / 2 - 0.1],
                [item.size.width / 2 - 0.12, item.size.depth / 2 - 0.1],
              ].map(([lx, lz], idx) => (
                <mesh key={idx} position={[lx, 0.37, lz]} castShadow>
                  <boxGeometry args={[0.07, 0.74, 0.07]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
                </mesh>
              ))}
              {/* Lamp */}
              <group position={[0, 0.78, 0]}>
                <mesh position={[0, 0.02, 0]}>
                  <cylinderGeometry args={[0.09, 0.11, 0.04, 12]} />
                  <meshStandardMaterial color="#334155" metalness={0.7} />
                </mesh>
                <mesh position={[0, 0.2, 0]}>
                  <cylinderGeometry args={[0.018, 0.018, 0.36, 8]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.8} />
                </mesh>
                <mesh position={[0, 0.38, 0]}>
                  <cylinderGeometry args={[0.1, 0.16, 0.12, 16]} />
                  <meshStandardMaterial
                    color="#bae6fd"
                    emissive={isGroup ? '#fbbf24' : '#38bdf8'}
                    emissiveIntensity={1.4}
                  />
                </mesh>
              </group>
            </group>
          );
        }

        if (item.type === 'cubicle_desk') {
          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onInteractFurniture?.(item);
              }}
            >
              {/* Desk top */}
              <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 0.05, item.size.depth]} />
                <meshStandardMaterial color="#5c3f28" roughness={0.45} />
              </mesh>
              {/* Acoustic Side & Back Privacy Partitions */}
              <mesh position={[0, 0.96, -item.size.depth / 2 + 0.03]} castShadow>
                <boxGeometry args={[item.size.width, 0.56, 0.05]} />
                <meshStandardMaterial color="#1e293b" roughness={0.7} />
              </mesh>
              {[-item.size.width / 2 + 0.03, item.size.width / 2 - 0.03].map((px, i) => (
                <mesh key={i} position={[px, 0.62, 0]} castShadow>
                  <boxGeometry args={[0.05, 1.24, item.size.depth]} />
                  <meshStandardMaterial color="#1e293b" roughness={0.7} />
                </mesh>
              ))}
              {/* Cubicle LED Task Strip */}
              <mesh position={[0, 1.18, -item.size.depth / 2 + 0.07]}>
                <boxGeometry args={[item.size.width - 0.25, 0.03, 0.04]} />
                <meshStandardMaterial
                  color="#34d399"
                  emissive="#10b981"
                  emissiveIntensity={1.3}
                />
              </mesh>
            </group>
          );
        }

        if (item.type === 'computer_desk') {
          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onInteractFurniture?.(item);
              }}
            >
              <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 0.05, item.size.depth]} />
                <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.3} />
              </mesh>
              {[-item.size.width / 2 + 0.05, item.size.width / 2 - 0.05].map((px, i) => (
                <mesh key={i} position={[px, 0.37, 0]} castShadow>
                  <boxGeometry args={[0.06, 0.74, item.size.depth - 0.08]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.5} />
                </mesh>
              ))}
              <mesh position={[0, 0.85, -0.18]}>
                <boxGeometry args={[0.08, 0.18, 0.08]} />
                <meshStandardMaterial color="#334155" metalness={0.7} />
              </mesh>
              <mesh position={[0, 1.03, -0.18]} castShadow>
                <boxGeometry args={[0.68, 0.4, 0.04]} />
                <meshStandardMaterial color="#020617" roughness={0.2} />
              </mesh>
              <mesh position={[0, 1.03, -0.155]}>
                <planeGeometry args={[0.62, 0.34]} />
                <meshStandardMaterial
                  color="#0ea5e9"
                  emissive="#0284c7"
                  emissiveIntensity={1.1}
                />
              </mesh>
              <mesh position={[0, 0.775, 0.12]}>
                <boxGeometry args={[0.42, 0.02, 0.15]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
            </group>
          );
        }

        if (item.type === 'reception_counter' || item.type === 'info_desk') {
          const isReception = item.type === 'reception_counter';
          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onInteractFurniture?.(item);
              }}
            >
              <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 1.08, item.size.depth]} />
                <meshStandardMaterial
                  color={isReception ? '#162033' : '#1b263b'}
                  roughness={0.38}
                  metalness={0.35}
                />
              </mesh>
              <mesh position={[0, 1.1, 0]} castShadow>
                <boxGeometry args={[item.size.width + 0.12, 0.06, item.size.depth + 0.12]} />
                <meshStandardMaterial color="#334155" roughness={0.2} metalness={0.5} />
              </mesh>
              <mesh position={[0, 0.92, item.size.depth / 2 + 0.01]}>
                <boxGeometry args={[item.size.width - 0.2, 0.05, 0.02]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#0ea5e9"
                  emissiveIntensity={1.6}
                />
              </mesh>
              <Text
                position={[0, 0.55, item.size.depth / 2 + 0.03]}
                fontSize={0.16}
                color="#e0f2fe"
                anchorX="center"
                anchorY="middle"
              >
                {isReception ? 'LIBRARIAN ISSUE DESK' : 'INFORMATION KIOSK'}
              </Text>
            </group>
          );
        }

        if (item.type === 'newspaper_stand') {
          return (
            <group
              key={item.id}
              position={[item.position.x, item.position.y, item.position.z]}
              rotation={[0, item.rotationY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onInteractFurniture?.(item);
              }}
            >
              <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, 1.35, item.size.depth]} />
                <meshStandardMaterial color="#332419" roughness={0.5} />
              </mesh>
              {[0.45, 0.85, 1.2].map((py, idx) => (
                <mesh key={idx} position={[0, py, 0.2]} rotation={[-0.35, 0, 0]}>
                  <boxGeometry args={[1.9, 0.28, 0.04]} />
                  <meshStandardMaterial
                    color={idx === 0 ? '#e11d48' : idx === 1 ? '#0284c7' : '#f59e0b'}
                  />
                </mesh>
              ))}
              <Text position={[0, 1.48, 0]} fontSize={0.13} color="#fda4af" anchorX="center">
                NEWSPAPERS & MAGAZINES
              </Text>
            </group>
          );
        }

        if (item.type === 'pillar') {
          return (
            <group key={item.id} position={[item.position.x, 0, item.position.z]}>
              <mesh position={[0, item.size.height / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[item.size.width, item.size.height, item.size.depth]} />
                <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.25} />
              </mesh>
              <mesh position={[0, 2.5, 0]}>
                <boxGeometry args={[item.size.width + 0.04, 0.06, item.size.depth + 0.04]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#0ea5e9"
                  emissiveIntensity={1.2}
                />
              </mesh>
            </group>
          );
        }

        if (item.type === 'plant') {
          return (
            <group key={item.id} position={[item.position.x, item.position.y, item.position.z]}>
              <mesh position={[0, 0.28, 0]} castShadow>
                <cylinderGeometry args={[0.32, 0.25, 0.56, 14]} />
                <meshStandardMaterial color="#334155" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.85, 0]} castShadow>
                <dodecahedronGeometry args={[0.42, 1]} />
                <meshStandardMaterial color="#15803d" roughness={0.8} />
              </mesh>
              <mesh position={[0.15, 1.12, -0.1]} castShadow>
                <dodecahedronGeometry args={[0.26, 1]} />
                <meshStandardMaterial color="#22c55e" roughness={0.8} />
              </mesh>
            </group>
          );
        }

        return null;
      })}
    </group>
  );
};
