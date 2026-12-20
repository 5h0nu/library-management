import React, { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  CheckCircle2,
  Eye,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import type {
  BookshelfData,
  FurnitureItem,
  LibraryLayoutConfig,
  SeatRecord,
} from '../../types/library';
import { getFloorY } from '../../utils/spatial';
import { isWebGLSupported } from '../../utils/webgl';
import { BookshelfUnit } from '../three/BookshelfUnit';
import { ElevatorAndStairs } from '../three/ElevatorAndStairs';
import { LibraryBuilding } from '../three/LibraryBuilding';
import { LibraryFurniture } from '../three/LibraryFurniture';
import { OtherStudentsLayer } from '../three/OtherStudentsLayer';

export const LayoutEditor3D: React.FC = () => {
  const { state, saveLayoutConfig } = useLibrary();
  const [draftLayout, setDraftLayout] = useState<LibraryLayoutConfig>(
    () => JSON.parse(JSON.stringify(state.layout)) as LibraryLayoutConfig
  );
  const [selectedType, setSelectedType] = useState<'shelf' | 'furniture' | 'seat'>(
    'shelf'
  );
  const [selectedId, setSelectedId] = useState<string>(
    state.layout.bookshelves[0]?.shelfId ?? ''
  );
  const [selectedSeat, setSelectedSeat] = useState<SeatRecord | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [savedToast, setSavedToast] = useState('');
  const webglOk = useMemo(() => isWebGLSupported(), []);

  const selectedShelf =
    selectedType === 'shelf'
      ? draftLayout.bookshelves.find((s) => s.shelfId === selectedId) ?? null
      : null;

  const selectedFurniture =
    selectedType === 'furniture'
      ? draftLayout.furniture.find((f) => f.id === selectedId) ?? null
      : null;

  const updateSelectedShelf = (patch: Partial<BookshelfData>) => {
    if (!selectedShelf) return;
    setDraftLayout((prev) => ({
      ...prev,
      bookshelves: prev.bookshelves.map((s) =>
        s.shelfId === selectedShelf.shelfId ? { ...s, ...patch } : s
      ),
    }));
  };

  const updateSelectedFurniture = (patch: Partial<FurnitureItem>) => {
    if (!selectedFurniture) return;
    setDraftLayout((prev) => ({
      ...prev,
      furniture: prev.furniture.map((f) =>
        f.id === selectedFurniture.id ? { ...f, ...patch } : f
      ),
    }));
  };

  const addNewShelf = (floorNumber: 1 | 2 = 2) => {
    const code = `F${floorNumber}-S${String(draftLayout.bookshelves.length + 1).padStart(2, '0')}`;
    const newShelf: BookshelfData = {
      shelfId: code,
      floorNumber,
      zoneId: floorNumber === 2 ? 'zone-f2-eng' : 'zone-f1-cs',
      label: `${code} — New Collection`,
      category: 'Computer Science',
      department: 'Computer Science',
      position: { x: 0, y: getFloorY(floorNumber), z: 2.0 },
      rotationY: 0,
      levels: 4,
      racksPerLevel: 3,
      width: 3.2,
      height: 2.3,
      depth: 0.72,
      accentColor: '#22d3ee',
    };
    setDraftLayout((prev) => ({
      ...prev,
      bookshelves: [...prev.bookshelves, newShelf],
    }));
    setSelectedType('shelf');
    setSelectedId(newShelf.shelfId);
  };

  const addNewTable = (floorNumber: 1 | 2 = 2) => {
    const id = `furn-f${floorNumber}-tbl-${Date.now().toString().slice(-4)}`;
    const newTable: FurnitureItem = {
      id,
      floorNumber,
      type: 'study_table',
      label: `F${floorNumber} Study Table`,
      zoneId: floorNumber === 2 ? 'zone-f2-reading' : 'zone-f1-reading',
      position: { x: 0, y: getFloorY(floorNumber), z: -3.2 },
      rotationY: 0,
      size: { width: 2.4, height: 0.76, depth: 1.2 },
      chairCount: 4,
    };
    setDraftLayout((prev) => ({
      ...prev,
      furniture: [...prev.furniture, newTable],
    }));
    setSelectedType('furniture');
    setSelectedId(id);
  };

  const removeSelected = () => {
    if (selectedType === 'shelf' && selectedShelf) {
      setDraftLayout((prev) => ({
        ...prev,
        bookshelves: prev.bookshelves.filter(
          (s) => s.shelfId !== selectedShelf.shelfId
        ),
      }));
      setSelectedId('');
    } else if (selectedType === 'furniture' && selectedFurniture) {
      setDraftLayout((prev) => ({
        ...prev,
        furniture: prev.furniture.filter((f) => f.id !== selectedFurniture.id),
      }));
      setSelectedId('');
    }
  };

  const handlePublishLayout = async () => {
    await saveLayoutConfig({ ...draftLayout, published: true });
    setSavedToast('Two-floor 3D layout published to MySQL!');
    setTimeout(() => setSavedToast(''), 3500);
  };

  const handleRevertDraft = () => {
    setDraftLayout(
      JSON.parse(JSON.stringify(state.layout)) as LibraryLayoutConfig
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="glass-panel overflow-hidden rounded-2xl p-3 lg:col-span-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="font-display text-sm font-bold text-white">
              Live Two-Floor 3D Admin View & Layout Architect
            </h3>
            <p className="text-xs text-slate-400">
              Showing {state.liveActors.length} live student(s),{' '}
              {state.seats.length} seats, Floor 1 & Floor 2 shelves. Click any
              seat or shelf to inspect.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPreviewMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                previewMode
                  ? 'bg-indigo-500 text-white'
                  : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {previewMode ? 'Exit Preview' : 'Clean Preview'}
            </button>
            <button
              onClick={handleRevertDraft}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Draft
            </button>
            <button
              onClick={() => void handlePublishLayout()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/20"
            >
              <Save className="h-3.5 w-3.5" />
              Publish to MySQL
            </button>
          </div>
        </div>

        {savedToast && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {savedToast}
          </div>
        )}

        <div className="h-[520px] w-full overflow-hidden rounded-xl border border-cyan-500/20 bg-[#050a16]">
          {webglOk ? (
            <Canvas
              shadows
              dpr={[1, 1.5]}
              camera={{ position: [0, 26, 28], fov: 46 }}
            >
              <color attach="background" args={['#070e1d']} />
              <ambientLight intensity={0.62} />
              <directionalLight position={[14, 24, 14]} intensity={1.3} castShadow />
              <LibraryBuilding
                zones={draftLayout.zones}
                showZoneLabels={!previewMode}
              />
              <ElevatorAndStairs
                elevatorState={state.elevatorState}
                characterPos={{ x: 0, y: 0, z: 14 }}
                onInteractElevator={() => undefined}
              />
              <LibraryFurniture
                furniture={draftLayout.furniture}
                seats={state.seats}
                selectedSeatCode={selectedSeat?.seatCode ?? null}
                onSelectSeat3D={(seat) => {
                  setSelectedType('seat');
                  setSelectedSeat(seat);
                }}
                onInteractFurniture={(item) => {
                  setSelectedType('furniture');
                  setSelectedId(item.id);
                }}
              />
              {draftLayout.bookshelves.map((shelf) => (
                <BookshelfUnit
                  key={shelf.shelfId}
                  shelf={shelf}
                  books={state.books.filter((b) => b.shelfId === shelf.shelfId)}
                  selectedShelfId={
                    selectedType === 'shelf' ? selectedId : null
                  }
                  targetBookId={null}
                  showArrivalLabel={false}
                  onSelectShelf={(s) => {
                    setSelectedType('shelf');
                    setSelectedId(s.shelfId);
                  }}
                  onSelectBook={() => {
                    setSelectedType('shelf');
                    setSelectedId(shelf.shelfId);
                  }}
                />
              ))}
              <OtherStudentsLayer actors={state.liveActors} />
              <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.02} />
            </Canvas>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              WebGL unavailable — use the inspector controls on the right.
            </div>
          )}
        </div>
      </div>

      <div className="glass-panel flex flex-col gap-4 rounded-2xl p-4 lg:col-span-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => addNewShelf(2)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Add F2 Shelf
          </button>
          <button
            onClick={() => addNewTable(2)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/15 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Add F2 Table
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Select Shelf or Furniture
          </label>
          <select
            value={
              selectedType === 'seat' ? '' : `${selectedType}:${selectedId}`
            }
            onChange={(e) => {
              const [t, id] = e.target.value.split(':');
              setSelectedType(t as 'shelf' | 'furniture');
              setSelectedId(id);
            }}
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
          >
            <optgroup label="Bookshelves">
              {draftLayout.bookshelves.map((s) => (
                <option key={s.shelfId} value={`shelf:${s.shelfId}`}>
                  F{s.floorNumber} • {s.shelfId} — {s.category}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tables, Cubicles & Desks">
              {draftLayout.furniture.map((f) => (
                <option key={f.id} value={`furniture:${f.id}`}>
                  F{f.floorNumber} • {f.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {selectedType === 'seat' && selectedSeat && (
          <div className="space-y-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 text-xs">
            <p className="font-mono font-bold text-cyan-300">
              Live Seat Inspector: {selectedSeat.seatCode}
            </p>
            <p className="text-slate-200">
              Floor {selectedSeat.floorNumber} • {selectedSeat.zoneName}
            </p>
            <p className="text-slate-300">
              Status:{' '}
              <strong className="uppercase">{selectedSeat.status}</strong>
            </p>
            <p className="text-slate-300">
              Occupant:{' '}
              <strong>
                {selectedSeat.occupiedByDisplayName || 'Unoccupied'}
              </strong>
            </p>
            <p className="font-mono text-[11px] text-slate-400">
              XYZ: ({selectedSeat.position.x}, {selectedSeat.position.y},{' '}
              {selectedSeat.position.z})
            </p>
          </div>
        )}

        {selectedShelf && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-cyan-300">
                Shelf {selectedShelf.shelfId} (Floor {selectedShelf.floorNumber})
              </span>
              <button
                onClick={removeSelected}
                className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Floor
                </label>
                <select
                  value={selectedShelf.floorNumber}
                  onChange={(e) => {
                    const fl = Number(e.target.value) === 2 ? 2 : 1;
                    updateSelectedShelf({
                      floorNumber: fl,
                      position: { ...selectedShelf.position, y: getFloorY(fl) },
                    });
                  }}
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-white"
                >
                  <option value={1}>Floor 1</option>
                  <option value={2}>Floor 2</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Label
                </label>
                <input
                  value={selectedShelf.label}
                  onChange={(e) =>
                    updateSelectedShelf({ label: e.target.value })
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  World X
                </label>
                <input
                  type="number"
                  step={0.5}
                  value={selectedShelf.position.x}
                  onChange={(e) =>
                    updateSelectedShelf({
                      position: {
                        ...selectedShelf.position,
                        x: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  World Z
                </label>
                <input
                  type="number"
                  step={0.5}
                  value={selectedShelf.position.z}
                  onChange={(e) =>
                    updateSelectedShelf({
                      position: {
                        ...selectedShelf.position,
                        z: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>
          </div>
        )}

        {selectedFurniture && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-indigo-300">
                {selectedFurniture.label} (F{selectedFurniture.floorNumber})
              </span>
              <button
                onClick={removeSelected}
                className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  World X
                </label>
                <input
                  type="number"
                  step={0.5}
                  value={selectedFurniture.position.x}
                  onChange={(e) =>
                    updateSelectedFurniture({
                      position: {
                        ...selectedFurniture.position,
                        x: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  World Z
                </label>
                <input
                  type="number"
                  step={0.5}
                  value={selectedFurniture.position.z}
                  onChange={(e) =>
                    updateSelectedFurniture({
                      position: {
                        ...selectedFurniture.position,
                        z: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
