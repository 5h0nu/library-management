import React from 'react';
import { Html } from '@react-three/drei';
import type { LiveStudentActor } from '../../types/library';

interface OtherStudentsLayerProps {
  actors: LiveStudentActor[];
  selfStudentDbId?: number | null;
}

export const OtherStudentsLayer: React.FC<OtherStudentsLayerProps> = ({
  actors,
  selfStudentDbId,
}) => {
  const others = actors.filter((a) => a.studentDbId !== selfStudentDbId);

  return (
    <group name="other-checked-in-students">
      {others.map((actor) => {
        const isSitting = actor.animState === 'sitting_idle' || actor.animState === 'sitting_down';
        return (
          <group
            key={actor.studentDbId}
            position={[actor.position.x, actor.position.y, actor.position.z]}
            rotation={[0, actor.yaw, 0]}
          >
            {/* Floating First-Name Badge (No USN exposed) */}
            <Html position={[0, isSitting ? 1.55 : 1.9, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-full border border-white/20 bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-medium text-slate-100 shadow">
                {actor.displayName}
                {actor.seatCode ? ` • ${actor.seatCode}` : ''}
              </div>
            </Html>

            <group position={[0, isSitting ? -0.32 : 0, isSitting ? -0.04 : 0]}>
              {/* Torso */}
              <mesh position={[0, 1.08, 0]} castShadow>
                <boxGeometry args={[0.4, 0.54, 0.22]} />
                <meshStandardMaterial color={actor.avatarColor || '#334155'} roughness={0.5} />
              </mesh>
              {/* Head */}
              <mesh position={[0, 1.52, 0]} castShadow>
                <sphereGeometry args={[0.14, 14, 14]} />
                <meshStandardMaterial color="#e5b899" roughness={0.6} />
              </mesh>
              <mesh position={[0, 1.58, -0.02]}>
                <sphereGeometry args={[0.146, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial color="#1e293b" />
              </mesh>
              {/* Arms */}
              <mesh
                position={[-0.26, isSitting ? 1.08 : 1.06, isSitting ? 0.14 : 0]}
                rotation={[isSitting ? -0.85 : 0, 0, 0]}
                castShadow
              >
                <boxGeometry args={[0.1, 0.45, 0.1]} />
                <meshStandardMaterial color={actor.avatarColor || '#334155'} />
              </mesh>
              <mesh
                position={[0.26, isSitting ? 1.08 : 1.06, isSitting ? 0.14 : 0]}
                rotation={[isSitting ? -0.85 : 0, 0, 0]}
                castShadow
              >
                <boxGeometry args={[0.1, 0.45, 0.1]} />
                <meshStandardMaterial color={actor.avatarColor || '#334155'} />
              </mesh>
              {(actor.carriedCount ?? 0) > 0 && (
                <group position={[0.28, isSitting ? 0.94 : 0.92, 0.28]}>
                  {Array.from(
                    { length: Math.min(4, actor.carriedCount ?? 0) },
                    (_, bi) => (
                      <mesh key={bi} position={[0, bi * 0.055, 0]} castShadow>
                        <boxGeometry args={[0.22, 0.045, 0.28]} />
                        <meshStandardMaterial
                          color={bi % 2 === 0 ? '#0284c7' : '#0d9488'}
                        />
                      </mesh>
                    )
                  )}
                </group>
              )}
              {/* Legs (bent forward when seated) */}
              {isSitting ? (
                <>
                  <mesh position={[-0.1, 0.78, 0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <boxGeometry args={[0.13, 0.38, 0.14]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                  <mesh position={[0.1, 0.78, 0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <boxGeometry args={[0.13, 0.38, 0.14]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                  <mesh position={[-0.1, 0.55, 0.36]} castShadow>
                    <boxGeometry args={[0.13, 0.38, 0.14]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                  <mesh position={[0.1, 0.55, 0.36]} castShadow>
                    <boxGeometry args={[0.13, 0.38, 0.14]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[-0.1, 0.38, 0]} castShadow>
                    <boxGeometry args={[0.14, 0.72, 0.15]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                  <mesh position={[0.1, 0.38, 0]} castShadow>
                    <boxGeometry args={[0.14, 0.72, 0.15]} />
                    <meshStandardMaterial color="#1e293b" />
                  </mesh>
                </>
              )}
            </group>
          </group>
        );
      })}
    </group>
  );
};
