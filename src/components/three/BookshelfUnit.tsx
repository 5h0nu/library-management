import React, { useEffect, useMemo, useRef } from 'react';
import { Html, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Book, BookshelfData } from '../../types/library';
import { parseRackIndex } from '../../utils/spatial';

interface BookshelfUnitProps {
  shelf: BookshelfData;
  books: Book[];
  selectedShelfId: string | null;
  targetBookId: string | null;
  heldBookIds?: string[];
  showArrivalLabel: boolean;
  onSelectShelf: (shelf: BookshelfData) => void;
  onSelectBook: (book: Book) => void;
}

const FILLER_PALETTE = [
  '#0284c7',
  '#2563eb',
  '#0d9488',
  '#4f46e5',
  '#b45309',
  '#be123c',
  '#059669',
  '#7c3aed',
  '#334155',
  '#0e7490',
];

export const BookshelfUnit: React.FC<BookshelfUnitProps> = ({
  shelf,
  books,
  selectedShelfId,
  targetBookId,
  heldBookIds = [],
  showArrivalLabel,
  onSelectShelf,
  onSelectBook,
}) => {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const highlightRef = useRef<THREE.Mesh>(null);
  const isShelfSelected = selectedShelfId === shelf.shelfId;
  const shelfHasTarget = books.some((b) => b.bookId === targetBookId);

  const fillerTransforms = useMemo(() => {
    const occupied = new Set<string>();
    for (const b of books) {
      const rackIdx = parseRackIndex(b.rackId);
      const posIdx = ((Math.max(1, b.position) - 1) % 10) + 1;
      occupied.add(`${b.level}-${rackIdx}-${posIdx}`);
    }

    const items: Array<{
      x: number;
      y: number;
      z: number;
      h: number;
      w: number;
      d: number;
      color: string;
    }> = [];

    for (let level = 1; level <= 4; level++) {
      const baseY = 0.28 + (level - 1) * 0.48;
      for (let rackIdx = 0; rackIdx < 3; rackIdx++) {
        for (let pos = 1; pos <= 10; pos++) {
          const hash =
            (level * 31 +
              rackIdx * 17 +
              pos * 13 +
              shelf.shelfId.charCodeAt(0) +
              (shelf.shelfId.charCodeAt(3) || 0)) %
            11;
          if (hash === 0 || occupied.has(`${level}-${rackIdx}-${pos}`)) {
            continue;
          }
          const localX = (rackIdx - 1) * 0.96 + (pos - 1 - 4.5) * 0.082;
          const h = 0.24 + (hash % 4) * 0.03;
          const w = 0.048 + (hash % 3) * 0.008;
          const d = 0.21 + (hash % 2) * 0.025;
          items.push({
            x: localX,
            y: baseY + h / 2 + 0.015,
            z: 0.14,
            h,
            w,
            d,
            color:
              FILLER_PALETTE[
                (level + rackIdx + pos + hash) % FILLER_PALETTE.length
              ],
          });
        }
      }
    }
    return items;
  }, [books, shelf]);

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    fillerTransforms.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.scale.set(item.w, item.h, item.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(item.color);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fillerTransforms]);

  useFrame(({ clock }) => {
    if (highlightRef.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 5) * 0.12;
      highlightRef.current.scale.set(pulse, pulse, pulse);
    }
  });

  const levelYs = [0.28, 0.76, 1.24, 1.72];

  return (
    <group
      position={[shelf.position.x, shelf.position.y, shelf.position.z]}
      rotation={[0, shelf.rotationY, 0]}
      name={`shelf-${shelf.shelfId}`}
    >
      <mesh
        position={[0, 0.12, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectShelf(shelf);
        }}
      >
        <boxGeometry args={[shelf.width, 0.24, shelf.depth]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.3} />
      </mesh>

      {[-shelf.width / 2 + 0.04, shelf.width / 2 - 0.04].map((x, idx) => (
        <mesh
          key={`upright-${idx}`}
          position={[x, shelf.height / 2, 0]}
          castShadow
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelectShelf(shelf);
          }}
        >
          <boxGeometry args={[0.08, shelf.height, shelf.depth]} />
          <meshStandardMaterial color="#3b281c" roughness={0.52} metalness={0.12} />
        </mesh>
      ))}

      {[-0.48, 0.48].map((rx, idx) => (
        <mesh key={`rack-div-${idx}`} position={[rx, 1.15, 0.03]} castShadow receiveShadow>
          <boxGeometry args={[0.035, 1.98, shelf.depth - 0.08]} />
          <meshStandardMaterial color="#2a1d15" roughness={0.6} />
        </mesh>
      ))}

      <mesh position={[0, shelf.height / 2, -shelf.depth / 2 + 0.03]} receiveShadow>
        <boxGeometry args={[shelf.width - 0.08, shelf.height - 0.1, 0.04]} />
        <meshStandardMaterial color="#171f30" roughness={0.75} />
      </mesh>

      {[...levelYs, 2.22].map((ly, idx) => (
        <mesh
          key={`plank-${idx}`}
          position={[0, ly, 0]}
          castShadow
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelectShelf(shelf);
          }}
        >
          <boxGeometry args={[shelf.width - 0.08, 0.04, shelf.depth - 0.04]} />
          <meshStandardMaterial color="#4a3222" roughness={0.5} metalness={0.08} />
        </mesh>
      ))}

      <mesh position={[0, 2.34, shelf.depth / 2 - 0.04]}>
        <boxGeometry args={[shelf.width - 0.12, 0.18, 0.06]} />
        <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.25, shelf.depth / 2 + 0.01]}>
        <boxGeometry args={[shelf.width - 0.16, 0.03, 0.02]} />
        <meshStandardMaterial
          color={shelfHasTarget || isShelfSelected ? '#22d3ee' : shelf.accentColor}
          emissive={shelfHasTarget || isShelfSelected ? '#22d3ee' : shelf.accentColor}
          emissiveIntensity={shelfHasTarget || isShelfSelected ? 2.4 : 1.1}
        />
      </mesh>
      <Text
        position={[0, 2.35, shelf.depth / 2 + 0.01]}
        fontSize={0.11}
        color="#f8fafc"
        anchorX="center"
        anchorY="middle"
        maxWidth={2.9}
      >
        {shelf.label}
      </Text>

      {fillerTransforms.length > 0 && (
        <instancedMesh
          key={`fillers-${fillerTransforms.length}`}
          ref={instancedRef}
          args={[undefined, undefined, fillerTransforms.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.45} metalness={0.08} />
        </instancedMesh>
      )}

      {books.map((book) => {
        const rackIdx = parseRackIndex(book.rackId);
        const posSlot = ((Math.max(1, book.position) - 1) % 10) - 4.5;
        const localX = (rackIdx - 1) * 0.96 + posSlot * 0.082;
        const localY = 0.28 + (Math.max(1, Math.min(4, book.level)) - 1) * 0.48 + 0.165;
        const isTarget = book.bookId === targetBookId;
        const isTakenByStudent = heldBookIds.includes(book.bookId);
        const isOutOfStock = book.availableCopies <= 0;

        return (
          <group key={book.bookId} position={[localX, localY, 0.16]}>
            {!isTakenByStudent && !isOutOfStock ? (
              <mesh
                castShadow
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBook(book);
                }}
              >
                <boxGeometry args={[0.062, 0.31, 0.24]} />
                <meshStandardMaterial
                  color={isTarget ? '#22d3ee' : book.coverColor}
                  emissive={isTarget ? '#22d3ee' : '#000000'}
                  emissiveIntensity={isTarget ? 1.8 : 0}
                  roughness={0.35}
                  metalness={0.15}
                />
              </mesh>
            ) : (
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBook(book);
                }}
              >
                <boxGeometry args={[0.062, 0.31, 0.24]} />
                <meshBasicMaterial
                  color={isTakenByStudent ? '#22d3ee' : '#64748b'}
                  transparent
                  opacity={0.28}
                  wireframe
                />
              </mesh>
            )}

            {isTarget && (
              <>
                <mesh ref={highlightRef}>
                  <boxGeometry args={[0.11, 0.37, 0.29]} />
                  <meshBasicMaterial
                    color="#38bdf8"
                    transparent
                    opacity={0.36}
                    wireframe
                  />
                </mesh>
                {showArrivalLabel && (
                  <Html
                    position={[0, 0.42, 0.14]}
                    center
                    distanceFactor={8}
                    zIndexRange={[20, 0]}
                  >
                    <div className="pointer-events-none whitespace-nowrap rounded-xl border border-cyan-300 bg-slate-950/95 px-3 py-1.5 text-center shadow-[0_0_24px_rgba(34,211,238,0.65)]">
                      <p className="font-mono text-[10px] font-bold tracking-wider text-cyan-300">
                        {isTakenByStudent ? 'BOOK TAKEN!' : 'YOUR BOOK IS HERE!'}
                      </p>
                      <p className="max-w-[180px] truncate text-[11px] font-semibold text-white">
                        {book.title}
                      </p>
                    </div>
                  </Html>
                )}
              </>
            )}
          </group>
        );
      })}
    </group>
  );
};
