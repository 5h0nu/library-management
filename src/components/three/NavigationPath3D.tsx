import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vector3Data } from '../../types/library';

interface NavigationPath3DProps {
  waypoints: Vector3Data[];
  destination: Vector3Data | null;
  targetBookPos: Vector3Data | null;
}

export const NavigationPath3D: React.FC<NavigationPath3DProps> = ({
  waypoints,
  destination,
  targetBookPos,
}) => {
  const pulseRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const { tubeGeo, chevrons } = useMemo(() => {
    if (waypoints.length < 2) {
      return {
        tubeGeo: null,
        chevrons: [] as Array<{ pos: THREE.Vector3; rotY: number }>,
      };
    }

    const pts = waypoints.map((p) => new THREE.Vector3(p.x, p.y + 0.06, p.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
    const geo = new THREE.TubeGeometry(
      curve,
      Math.max(24, pts.length * 10),
      0.075,
      8,
      false
    );

    const totalLen = curve.getLength();
    const count = Math.max(3, Math.floor(totalLen / 1.4));
    const markers: Array<{ pos: THREE.Vector3; rotY: number }> = [];
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const pos = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const rotY = Math.atan2(tangent.x, tangent.z);
      markers.push({ pos, rotY });
    }

    return { tubeGeo: geo, chevrons: markers };
  }, [waypoints]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 4) * 0.14;
      pulseRef.current.scale.set(s, s, 1);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 1.4;
    }
  });

  if (waypoints.length < 2 && !destination) return null;

  return (
    <group name="navigation-path-3d">
      {tubeGeo && (
        <mesh geometry={tubeGeo}>
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={2.2}
            transparent
            opacity={0.92}
          />
        </mesh>
      )}

      {chevrons.map((ch, idx) => (
        <mesh
          key={`nav-chev-${idx}`}
          position={[ch.pos.x, ch.pos.y + 0.03, ch.pos.z]}
          rotation={[-Math.PI / 2, 0, -ch.rotY]}
        >
          <coneGeometry args={[0.16, 0.34, 3]} />
          <meshStandardMaterial
            color="#67e8f9"
            emissive="#22d3ee"
            emissiveIntensity={2.4}
          />
        </mesh>
      ))}

      {destination && (
        <group position={[destination.x, destination.y + 0.03, destination.z]}>
          <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.42, 0.58, 32]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.9} />
          </mesh>
          <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.7, 0.78, 6]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
          </mesh>
        </group>
      )}

      {targetBookPos && (
        <mesh position={[targetBookPos.x, targetBookPos.y, targetBookPos.z]}>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} />
        </mesh>
      )}
    </group>
  );
};
