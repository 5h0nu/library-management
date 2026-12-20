import React, { useMemo } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import type { LibraryZone } from '../../types/library';
import { FLOOR_HEIGHT } from '../../utils/spatial';

interface LibraryBuildingProps {
  zones: LibraryZone[];
  showZoneLabels: boolean;
}

function createFloorTileTexture(baseHex: string, lineColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % 512;
      const y = (i * 137) % 512;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(148,163,184,0.06)' : 'rgba(56,189,248,0.04)';
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    const step = 128;
    for (let p = 0; p <= 512; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 8.5);
  tex.anisotropy = 4;
  return tex;
}

export const LibraryBuilding: React.FC<LibraryBuildingProps> = ({
  zones,
  showZoneLabels,
}) => {
  const floor1Tex = useMemo(
    () => createFloorTileTexture('#141e33', 'rgba(56, 189, 248, 0.14)'),
    []
  );
  const floor2Tex = useMemo(
    () => createFloorTileTexture('#17233b', 'rgba(129, 140, 248, 0.15)'),
    []
  );

  const ceilingLights = useMemo(() => {
    const items: Array<[number, number]> = [];
    for (const x of [-14, -7, 0, 7, 14]) {
      for (const z of [-12, -4, 3, 12]) {
        items.push([x, z]);
      }
    }
    return items;
  }, []);

  const windowFramesNorth = useMemo(() => [-15, -9, -3, 3, 9, 15], []);
  const windowFramesSide = useMemo(() => [-11, -4, 3, 10], []);

  const f2Y = FLOOR_HEIGHT; // 5.6

  return (
    <group name="library-two-floor-architecture">
      {/* ==================== FLOOR 1 (y = 0) ==================== */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[44, 34]} />
        <meshStandardMaterial map={floor1Tex} roughness={0.42} metalness={0.18} />
      </mesh>

      {/* Floor 1 Central Spine Walkway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <planeGeometry args={[4.4, 31.5]} />
        <meshStandardMaterial color="#0b172a" roughness={0.3} metalness={0.35} />
      </mesh>
      {[-2.18, 2.18].map((x, idx) => (
        <mesh
          key={`f1-spine-${idx}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x, 0.012, 0]}
        >
          <planeGeometry args={[0.06, 31.2]} />
          <meshBasicMaterial color="#0ea5e9" transparent opacity={0.45} />
        </mesh>
      ))}

      {/* ==================== FLOOR 2 SLAB (y = 5.6) ==================== */}
      {/* Split into clean architectural segments leaving openings for:
          1) Central Atrium Void: x[-1.8..1.8], z[5.5..12.5]
          2) Elevator Shaft: x[-4.6..-2.2], z[7.2..9.6]
          3) Staircase Void: x[2.3..4.9], z[4.5..10.8] */}
      <group position={[0, f2Y - 0.14, 0]}>
        {/* North Main Deck (z: -17 .. 4.5, full width 44) */}
        <mesh position={[0, 0, -6.25]} receiveShadow castShadow>
          <boxGeometry args={[44, 0.28, 21.5]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* South Promenade Deck (z: 12.5 .. 17, full width 44) */}
        <mesh position={[0, 0, 14.75]} receiveShadow castShadow>
          <boxGeometry args={[44, 0.28, 4.5]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* West Wing Mid Deck (x: -22 .. -4.6, z: 4.5 .. 12.5) */}
        <mesh position={[-13.3, 0, 8.5]} receiveShadow castShadow>
          <boxGeometry args={[17.4, 0.28, 8.0]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* East Wing Mid Deck (x: 4.9 .. 22, z: 4.5 .. 12.5) */}
        <mesh position={[13.45, 0, 8.5]} receiveShadow castShadow>
          <boxGeometry args={[17.1, 0.28, 8.0]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* Elevator Lobby Landing Pad (x: -4.6 .. -1.8, z: 9.6 .. 12.5) */}
        <mesh position={[-3.2, 0, 11.05]} receiveShadow castShadow>
          <boxGeometry args={[2.8, 0.28, 2.9]} />
          <meshStandardMaterial color="#16233b" roughness={0.4} metalness={0.22} />
        </mesh>
        {/* North Bridge behind Elevator & Atrium (x: -4.6 .. 2.3, z: 4.5 .. 5.5) */}
        <mesh position={[-1.15, 0, 5.0]} receiveShadow castShadow>
          <boxGeometry args={[6.9, 0.28, 1.0]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* Elevator North-West Bridge (x: -4.6 .. -1.8, z: 5.5 .. 7.2) */}
        <mesh position={[-3.2, 0, 6.35]} receiveShadow castShadow>
          <boxGeometry args={[2.8, 0.28, 1.7]} />
          <meshStandardMaterial map={floor2Tex} roughness={0.42} metalness={0.18} />
        </mesh>
        {/* Strip between Elevator and Atrium (x: -2.2 .. -1.8, z: 7.2 .. 9.6) */}
        <mesh position={[-2.0, 0, 8.4]} receiveShadow>
          <boxGeometry args={[0.4, 0.28, 2.4]} />
          <meshStandardMaterial color="#16233b" roughness={0.4} />
        </mesh>
        {/* Strip between Atrium and Stairwell (x: 1.8 .. 2.3, z: 5.5 .. 12.5) */}
        <mesh position={[2.05, 0, 9.0]} receiveShadow>
          <boxGeometry args={[0.5, 0.28, 7.0]} />
          <meshStandardMaterial color="#16233b" roughness={0.4} />
        </mesh>
        {/* Stair South Bridge (x: 1.8 .. 4.9, z: 10.8 .. 12.5) */}
        <mesh position={[3.35, 0, 11.65]} receiveShadow>
          <boxGeometry args={[3.1, 0.28, 1.7]} />
          <meshStandardMaterial color="#16233b" roughness={0.4} />
        </mesh>
      </group>

      {/* Floor 2 Glass Safety Railings around Atrium Void (x: -1.8..1.8, z: 5.5..12.5) */}
      <group position={[0, f2Y, 0]}>
        {/* South Railing */}
        <mesh position={[0, 0.52, 12.45]}>
          <boxGeometry args={[3.6, 1.0, 0.06]} />
          <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.28} roughness={0.1} />
        </mesh>
        <mesh position={[0, 1.04, 12.45]}>
          <boxGeometry args={[3.65, 0.05, 0.09]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.25} />
        </mesh>
        {/* North Railing */}
        <mesh position={[0, 0.52, 5.55]}>
          <boxGeometry args={[3.6, 1.0, 0.06]} />
          <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.28} roughness={0.1} />
        </mesh>
        <mesh position={[0, 1.04, 5.55]}>
          <boxGeometry args={[3.65, 0.05, 0.09]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.25} />
        </mesh>
        {/* West & East Atrium Railings */}
        {[-1.78, 1.78].map((rx, i) => (
          <group key={`atrium-rail-${i}`} position={[rx, 0, 9.0]}>
            <mesh position={[0, 0.52, 0]}>
              <boxGeometry args={[0.06, 1.0, 6.9]} />
              <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.28} roughness={0.1} />
            </mesh>
            <mesh position={[0, 1.04, 0]}>
              <boxGeometry args={[0.09, 0.05, 6.95]} />
              <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.25} />
            </mesh>
          </group>
        ))}
        {/* Floor 2 Sign on Atrium */}
        <Text
          position={[0, 3.8, 5.5]}
          fontSize={0.32}
          color="#a5f3fc"
          anchorX="center"
          anchorY="middle"
        >
          FLOOR 2 — READING HALL & ENGINEERING WING
        </Text>
      </group>

      {/* ==================== ZONE ACCENTS & LABELS ==================== */}
      {zones.map((zone) => {
        const w = zone.bounds.maxX - zone.bounds.minX - 0.6;
        const d = zone.bounds.maxZ - zone.bounds.minZ - 0.6;
        const cx = (zone.bounds.minX + zone.bounds.maxX) / 2;
        const cz = (zone.bounds.minZ + zone.bounds.maxZ) / 2;
        const baseY = zone.floorNumber === 2 ? f2Y : 0;
        return (
          <group key={zone.zoneId}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, baseY + 0.01, cz]}>
              <planeGeometry args={[w, d]} />
              <meshBasicMaterial color={zone.color} transparent opacity={0.035} />
            </mesh>

            {showZoneLabels && (
              <group position={[zone.center.x, baseY + 4.1, zone.center.z]}>
                <mesh>
                  <boxGeometry args={[4.6, 0.48, 0.08]} />
                  <meshStandardMaterial color="#0b1324" metalness={0.5} roughness={0.3} />
                </mesh>
                <mesh position={[0, -0.25, 0]}>
                  <boxGeometry args={[4.6, 0.04, 0.09]} />
                  <meshStandardMaterial
                    color={zone.color}
                    emissive={zone.color}
                    emissiveIntensity={1.4}
                  />
                </mesh>
                <Text
                  position={[0, 0, 0.05]}
                  fontSize={0.19}
                  color="#f8fafc"
                  anchorX="center"
                  anchorY="middle"
                  maxWidth={4.3}
                >
                  {`${zone.shortCode} • ${zone.name.toUpperCase()}`}
                </Text>
              </group>
            )}
          </group>
        );
      })}

      {/* Exterior Ground Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 20.5]}>
        <planeGeometry args={[52, 8]} />
        <meshStandardMaterial color="#090f1d" roughness={0.85} />
      </mesh>

      {/* ==================== DOUBLE-HEIGHT WALLS (11.2m) ==================== */}
      {/* NORTH WALL (z = -17) */}
      <group position={[0, 0, -17]}>
        <mesh position={[0, 0.55, 0]} receiveShadow castShadow>
          <boxGeometry args={[44, 1.1, 0.35]} />
          <meshStandardMaterial color="#182236" roughness={0.7} />
        </mesh>
        <mesh position={[0, f2Y, 0]} receiveShadow>
          <boxGeometry args={[44, 0.5, 0.38]} />
          <meshStandardMaterial color="#182236" roughness={0.7} />
        </mesh>
        <mesh position={[0, 10.65, 0]} receiveShadow>
          <boxGeometry args={[44, 1.1, 0.35]} />
          <meshStandardMaterial color="#182236" roughness={0.7} />
        </mesh>
        <mesh position={[0, 5.6, 0]}>
          <boxGeometry args={[43.4, 9.2, 0.08]} />
          <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.2} roughness={0.08} />
        </mesh>
        {windowFramesNorth.map((wx) => (
          <mesh key={`n-mul-${wx}`} position={[wx, 5.6, 0]} castShadow>
            <boxGeometry args={[0.24, 9.4, 0.28]} />
            <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* WEST & EAST CURTAIN WALLS (x = -22 & +22) */}
      {[-22, 22].map((wx, sideIdx) => (
        <group key={`side-wall-${sideIdx}`} position={[wx, 0, 0]}>
          <mesh position={[0, 0.55, 0]} receiveShadow>
            <boxGeometry args={[0.35, 1.1, 34]} />
            <meshStandardMaterial color="#182236" roughness={0.7} />
          </mesh>
          <mesh position={[0, f2Y, 0]} receiveShadow>
            <boxGeometry args={[0.38, 0.5, 34]} />
            <meshStandardMaterial color="#182236" roughness={0.7} />
          </mesh>
          <mesh position={[0, 10.65, 0]} receiveShadow>
            <boxGeometry args={[0.35, 1.1, 34]} />
            <meshStandardMaterial color="#182236" roughness={0.7} />
          </mesh>
          <mesh position={[0, 5.6, 0]}>
            <boxGeometry args={[0.08, 9.2, 33.4]} />
            <meshPhysicalMaterial color="#7dd3fc" transparent opacity={0.18} roughness={0.08} />
          </mesh>
          {windowFramesSide.map((wz) => (
            <mesh key={`s-mul-${sideIdx}-${wz}`} position={[0, 5.6, wz]}>
              <boxGeometry args={[0.28, 9.4, 0.24]} />
              <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}

      {/* SOUTH WALL (z = +17) with Main Glass Entrance */}
      <group position={[0, 0, 17]}>
        <mesh position={[-13.5, 5.6, 0]} receiveShadow castShadow>
          <boxGeometry args={[17, 11.2, 0.35]} />
          <meshStandardMaterial color="#182236" roughness={0.65} />
        </mesh>
        <mesh position={[13.5, 5.6, 0]} receiveShadow castShadow>
          <boxGeometry args={[17, 11.2, 0.35]} />
          <meshStandardMaterial color="#182236" roughness={0.65} />
        </mesh>
        <mesh position={[0, 7.6, 0]} receiveShadow>
          <boxGeometry args={[10, 7.2, 0.35]} />
          <meshStandardMaterial color="#111a2e" roughness={0.5} />
        </mesh>
        <mesh position={[-3.3, 2.0, 0]}>
          <boxGeometry args={[3.2, 4.0, 0.08]} />
          <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.28} roughness={0.08} />
        </mesh>
        <mesh position={[3.3, 2.0, 0]}>
          <boxGeometry args={[3.2, 4.0, 0.08]} />
          <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.28} roughness={0.08} />
        </mesh>
        {[-4.9, -1.7, 1.7, 4.9].map((dx, i) => (
          <mesh key={`door-post-${i}`} position={[dx, 2.0, 0]}>
            <boxGeometry args={[0.14, 4.0, 0.24]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.25} />
          </mesh>
        ))}
        <Text
          position={[0, 4.65, -0.24]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.4}
          color="#38bdf8"
          anchorX="center"
          anchorY="middle"
        >
          LIBRAVERSE MAIN ENTRANCE • FLOOR 1 & 2
        </Text>
      </group>

      {/* Entrance Welcome Mat */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 15.8]}>
        <planeGeometry args={[4.2, 1.6]} />
        <meshStandardMaterial color="#0f2942" roughness={0.95} />
      </mesh>

      {/* ==================== ROOF & CEILING LIGHTING ==================== */}
      <mesh position={[0, 11.2, 0]}>
        <boxGeometry args={[44.4, 0.25, 34.4]} />
        <meshStandardMaterial color="#0b1222" roughness={0.85} />
      </mesh>
      <mesh position={[0, 11.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 28]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0ea5e9"
          emissiveIntensity={0.45}
          roughness={0.2}
        />
      </mesh>

      {/* Floor 2 Ceiling LED Lights (y = 11.05) + Floor 1 Under-Slab LED Lights (y = 5.3) */}
      {ceilingLights.map(([lx, lz], idx) => (
        <group key={`ceil-light-${idx}`}>
          <mesh position={[lx, 11.05, lz]}>
            <boxGeometry args={[2.2, 0.06, 0.45]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#bae6fd"
              emissiveIntensity={1.6}
            />
          </mesh>
          {/* Skip F1 under-slab light over atrium/staircase opening */}
          {!(Math.abs(lx) < 5 && lz > 4 && lz < 13) && (
            <mesh position={[lx, f2Y - 0.3, lz]}>
              <boxGeometry args={[2.0, 0.05, 0.4]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive="#7dd3fc"
                emissiveIntensity={1.35}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};
