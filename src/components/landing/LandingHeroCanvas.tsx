import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { isWebGLSupported } from '../../utils/webgl';

const MiniLibraryScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);

  const shelves = useMemo(() => {
    const items: Array<{ x: number; z: number; color: string }> = [];
    const xs = [-4.5, -2.5, 2.5, 4.5];
    const zs = [-3.2, -1.0, 1.2];
    const colors = ['#06b6d4', '#3b82f6', '#818cf8', '#10b981'];
    zs.forEach((z, zi) => {
      xs.forEach((x, xi) => {
        items.push({ x, z, color: colors[(xi + zi) % colors.length] });
      });
    });
    return items;
  }, []);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.18) * 0.25;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.8, 0]}>
      {/* Base floor */}
      <mesh receiveShadow position={[0, -0.08, 0]}>
        <boxGeometry args={[12.5, 0.16, 10.5]} />
        <meshStandardMaterial color="#0f172a" metalness={0.3} roughness={0.6} />
      </mesh>

      {/* Glowing spine aisle */}
      <mesh position={[0, 0.02, 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.4, 8.5]} />
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.18} />
      </mesh>

      {/* Animated floor path */}
      <mesh position={[-1.2, 0.03, 1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.48, 32]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.8} />
      </mesh>

      {/* Miniature bookshelves */}
      {shelves.map((s, idx) => (
        <group key={idx} position={[s.x, 0.85, s.z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.35, 1.7, 0.36]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.78, 0.19]}>
            <boxGeometry args={[1.28, 0.06, 0.03]} />
            <meshStandardMaterial
              color={s.color}
              emissive={s.color}
              emissiveIntensity={1.5}
            />
          </mesh>
          {[-0.4, 0, 0.4].map((ry, bi) => (
            <mesh key={bi} position={[0, ry, 0.12]}>
              <boxGeometry args={[1.15, 0.2, 0.16]} />
              <meshStandardMaterial color={s.color} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Reception Desk */}
      <mesh castShadow position={[0, 0.45, 3.6]}>
        <boxGeometry args={[3.2, 0.9, 0.7]} />
        <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.92, 3.6]}>
        <boxGeometry args={[3.26, 0.05, 0.75]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* Floating Guide Beacon */}
      <Float speed={2.5} rotationIntensity={0.4} floatIntensity={0.5}>
        <mesh position={[-2.5, 2.35, -1.0]}>
          <octahedronGeometry args={[0.25, 0]} />
          <meshStandardMaterial
            color="#22d3ee"
            emissive="#22d3ee"
            emissiveIntensity={2}
          />
        </mesh>
      </Float>
    </group>
  );
};

export const LandingHeroCanvas: React.FC = () => {
  const webglOk = useMemo(() => isWebGLSupported(), []);

  if (!webglOk) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-cyan-500/20 bg-slate-900/80 p-8 text-center">
        <p className="font-display text-lg font-semibold text-cyan-300">
          LIBRAVERSE Digital Twin Preview
        </p>
        <p className="mt-2 text-xs text-slate-400">
          WebGL is disabled on this device. Full catalog, search, and dashboards remain active.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#050a18]">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [7.5, 6.2, 8.5], fov: 42 }}
      >
        <color attach="background" args={['#050a18']} />
        <fog attach="fog" args={['#050a18', 12, 26]} />
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[8, 12, 8]}
          intensity={1.5}
          castShadow
          color="#bae6fd"
        />
        <pointLight position={[0, 4, 2]} intensity={1.8} color="#22d3ee" />
        <MiniLibraryScene />
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.8}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={Math.PI / 5}
        />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-xl bg-slate-950/75 px-3.5 py-2 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
          <span className="font-mono text-[11px] text-cyan-200">
            LIVE 3D ARCHITECTURAL TWIN • DRAG TO ORBIT
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-400">
          16 STACKS • 6 ZONES
        </span>
      </div>
    </div>
  );
};
