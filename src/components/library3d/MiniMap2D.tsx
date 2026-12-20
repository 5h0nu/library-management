import React from 'react';
import type {
  LibraryLayoutConfig,
  LiveStudentActor,
  SeatRecord,
  Vector3Data,
} from '../../types/library';
import { ELEVATOR_SHAFT_POS, getFloorFromY } from '../../utils/spatial';

interface MiniMap2DProps {
  layout: LibraryLayoutConfig;
  seats: SeatRecord[];
  liveActors: LiveStudentActor[];
  characterPos: Vector3Data;
  characterYaw: number;
  waypoints: Vector3Data[];
  destination: Vector3Data | null;
  highlightedShelfId: string | null;
  selectedSeatCode?: string | null;
}

export const MiniMap2D: React.FC<MiniMap2DProps> = ({
  layout,
  seats,
  liveActors,
  characterPos,
  characterYaw,
  waypoints,
  destination,
  highlightedShelfId,
  selectedSeatCode,
}) => {
  const activeFloor = getFloorFromY(characterPos.y);
  const toSvgX = (x: number) => (x + 22) * 5;
  const toSvgY = (z: number) => (z + 17) * 5;

  const cx = toSvgX(characterPos.x);
  const cy = toSvgY(characterPos.z);

  const floorWaypoints = waypoints.filter(
    (p) => getFloorFromY(p.y) === activeFloor
  );
  const pathPoints = floorWaypoints
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.z).toFixed(1)}`)
    .join(' ');

  const dirX = Math.sin(characterYaw);
  const dirY = Math.cos(characterYaw);
  const angleDeg = (Math.atan2(dirY, dirX) * 180) / Math.PI;

  const floorZones = layout.zones.filter((z) => z.floorNumber === activeFloor);
  const floorShelves = layout.bookshelves.filter(
    (s) => s.floorNumber === activeFloor
  );
  const floorFurniture = layout.furniture.filter(
    (f) => f.floorNumber === activeFloor || f.type === 'pillar'
  );
  const floorSeats = seats.filter((s) => s.floorNumber === activeFloor);
  const floorActors = liveActors.filter((a) => a.floorNumber === activeFloor);

  return (
    <div className="glass-panel-strong overflow-hidden rounded-2xl p-2.5">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
          Floor {activeFloor} Radar
        </span>
        <span className="font-mono text-[9px] text-slate-400">
          ({characterPos.x.toFixed(1)}, {characterPos.z.toFixed(1)})
        </span>
      </div>

      <svg
        viewBox="0 0 220 170"
        className="h-36 w-48 rounded-xl border border-cyan-500/20 bg-[#050b18]"
      >
        {floorZones.map((z) => (
          <rect
            key={z.zoneId}
            x={toSvgX(z.bounds.minX)}
            y={toSvgY(z.bounds.minZ)}
            width={(z.bounds.maxX - z.bounds.minX) * 5}
            height={(z.bounds.maxZ - z.bounds.minZ) * 5}
            fill={z.color}
            fillOpacity={0.07}
            stroke={z.color}
            strokeOpacity={0.22}
            strokeWidth={0.6}
          />
        ))}

        {/* Floor 2 Atrium Cutout */}
        {activeFloor === 2 && (
          <rect
            x={toSvgX(-1.8)}
            y={toSvgY(5.5)}
            width={18}
            height={35}
            fill="#020617"
            stroke="#38bdf8"
            strokeOpacity={0.45}
            strokeDasharray="2 2"
            strokeWidth={0.8}
          />
        )}

        {/* Elevator & Staircase Markers */}
        <rect
          x={toSvgX(ELEVATOR_SHAFT_POS.x) - 5.5}
          y={toSvgY(ELEVATOR_SHAFT_POS.z) - 5.5}
          width={11}
          height={11}
          fill="#0284c7"
          stroke="#67e8f9"
          strokeWidth={0.8}
          rx={1.5}
        />
        <text
          x={toSvgX(ELEVATOR_SHAFT_POS.x)}
          y={toSvgY(ELEVATOR_SHAFT_POS.z) + 1.5}
          textAnchor="middle"
          fill="#ffffff"
          fontSize={4}
          fontFamily="monospace"
        >
          ELV
        </text>

        <rect
          x={toSvgX(3.6) - 5.5}
          y={toSvgY(7.6) - 14}
          width={11}
          height={28}
          fill="#1e293b"
          stroke="#38bdf8"
          strokeWidth={0.7}
          rx={1}
        />

        {activeFloor === 1 && (
          <rect
            x={toSvgX(-2.5)}
            y={165}
            width={25}
            height={4}
            fill="#38bdf8"
            rx={1}
          />
        )}

        {floorFurniture.map((f) => {
          if (f.type === 'pillar' || f.type === 'plant') return null;
          const w = f.size.width * 5;
          const h = f.size.depth * 5;
          return (
            <rect
              key={f.id}
              x={toSvgX(f.position.x) - w / 2}
              y={toSvgY(f.position.z) - h / 2}
              width={w}
              height={h}
              fill={
                f.type === 'checkin_desk'
                  ? '#06b6d4'
                  : f.type === 'checkout_desk'
                    ? '#f59e0b'
                    : '#475569'
              }
              fillOpacity={0.75}
              rx={1}
            />
          );
        })}

        {floorShelves.map((s) => {
          const w = s.width * 5;
          const h = s.depth * 5;
          const isTarget = s.shelfId === highlightedShelfId;
          return (
            <g
              key={s.shelfId}
              transform={`translate(${toSvgX(s.position.x)}, ${toSvgY(
                s.position.z
              )}) rotate(${(-s.rotationY * 180) / Math.PI})`}
            >
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                fill={isTarget ? '#22d3ee' : '#1e293b'}
                stroke={isTarget ? '#67e8f9' : s.accentColor}
                strokeWidth={isTarget ? 1.4 : 0.8}
                rx={1}
              />
            </g>
          );
        })}

        {/* Color-coded Seat Dots */}
        {floorSeats.map((seat) => {
          const fill =
            seat.seatCode === selectedSeatCode
              ? '#3b82f6'
              : seat.status === 'available'
                ? '#10b981'
                : seat.status === 'occupied'
                  ? '#ef4444'
                  : '#64748b';
          return (
            <circle
              key={seat.id}
              cx={toSvgX(seat.position.x)}
              cy={toSvgY(seat.position.z)}
              r={1.45}
              fill={fill}
            />
          );
        })}

        {/* Other Students */}
        {floorActors.map((a) => (
          <circle
            key={a.studentDbId}
            cx={toSvgX(a.position.x)}
            cy={toSvgY(a.position.z)}
            r={2.2}
            fill={a.avatarColor || '#818cf8'}
            stroke="#0f172a"
            strokeWidth={0.6}
          />
        ))}

        {floorWaypoints.length >= 2 && (
          <polyline
            points={pathPoints}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="4 2"
          />
        )}

        {destination && getFloorFromY(destination.y) === activeFloor && (
          <circle
            cx={toSvgX(destination.x)}
            cy={toSvgY(destination.z)}
            r={3.2}
            fill="#22d3ee"
            fillOpacity={0.65}
          />
        )}

        <g transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
          <polygon points="0,0 11,-5 11,5" fill="#38bdf8" fillOpacity={0.35} />
          <circle
            cx={0}
            cy={0}
            r={3.5}
            fill="#22d3ee"
            stroke="#ffffff"
            strokeWidth={1.1}
          />
        </g>
      </svg>
    </div>
  );
};
