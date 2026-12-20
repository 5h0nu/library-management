import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Armchair,
  CheckCircle2,
  Layers,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import type { SeatRecord, Vector3Data } from '../../types/library';
import { getFloorFromY } from '../../utils/spatial';

interface SeatBookingModalProps {
  open: boolean;
  initialSeat?: SeatRecord | null;
  characterPos: Vector3Data;
  onClose: () => void;
  onPreviewSeat: (seat: SeatRecord | null) => void;
  onSeatBookedNavigate: (seat: SeatRecord) => void;
}

export const SeatBookingModal: React.FC<SeatBookingModalProps> = ({
  open,
  initialSeat,
  characterPos,
  onClose,
  onPreviewSeat,
  onSeatBookedNavigate,
}) => {
  const { state, activeVisit, bookSeat, refreshSeats } = useLibrary();

  const [floorTab, setFloorTab] = useState<1 | 2>(
    initialSeat?.floorNumber ?? 2
  );
  const [selectedSeat, setSelectedSeat] = useState<SeatRecord | null>(
    initialSeat ?? null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const floorSeats = useMemo(
    () => state.seats.filter((s) => s.floorNumber === floorTab),
    [floorTab, state.seats]
  );

  const groupedByZone = useMemo(() => {
    const map = new Map<string, SeatRecord[]>();
    for (const s of floorSeats) {
      const key = s.zoneName;
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [floorSeats]);

  const f1Counts = useMemo(() => {
    const list = state.seats.filter((s) => s.floorNumber === 1);
    return {
      total: list.length,
      avail: list.filter((s) => s.status === 'available').length,
    };
  }, [state.seats]);

  const f2Counts = useMemo(() => {
    const list = state.seats.filter((s) => s.floorNumber === 2);
    return {
      total: list.length,
      avail: list.filter((s) => s.status === 'available').length,
    };
  }, [state.seats]);

  const charFloor = getFloorFromY(characterPos.y);
  const walkingDistance = selectedSeat
    ? Math.round(
        Math.hypot(
          selectedSeat.position.x - characterPos.x,
          selectedSeat.position.z - characterPos.z
        ) + (selectedSeat.floorNumber !== charFloor ? 12 : 0)
      )
    : 0;

  const handleConfirm = async () => {
    if (!selectedSeat) return;
    setError('');
    setSubmitting(true);
    try {
      const booked = await bookSeat(selectedSeat.id);
      onPreviewSeat(booked);
      onClose();
      onSeatBookedNavigate(booked);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sorry, this seat was just booked. Please choose another seat.'
      );
      await refreshSeats();
    } finally {
      setSubmitting(false);
    }
  };

  const getSeatBtnClass = (seat: SeatRecord) => {
    const isSel = selectedSeat?.id === seat.id;
    if (isSel) {
      return 'border-blue-300 bg-blue-500 text-white shadow-[0_0_16px_rgba(59,130,246,0.75)]';
    }
    switch (seat.status) {
      case 'available':
        return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35';
      case 'occupied':
        return 'border-rose-500/50 bg-rose-500/25 text-rose-200 cursor-not-allowed';
      case 'reserved':
        return 'border-amber-400/50 bg-amber-500/25 text-amber-200 cursor-not-allowed';
      case 'maintenance':
        return 'border-slate-500/40 bg-slate-700/40 text-slate-400 cursor-not-allowed';
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="landscape-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-2 backdrop-blur-md sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 12 }}
            className="glass-panel-strong relative my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl sm:max-h-[90dvh]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                  <Armchair className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Live Library Seat Selection
                  </h2>
                  <p className="text-xs text-slate-400">
                    Real-time MySQL seat map synced via Socket.IO across Floor 1 & Floor 2
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFloorTab(1)}
                  className={`rounded-xl px-4 py-2 font-mono text-xs font-bold transition ${
                    floorTab === 1
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  FLOOR 1 ({f1Counts.avail}/{f1Counts.total})
                </button>
                <button
                  onClick={() => setFloorTab(2)}
                  className={`rounded-xl px-4 py-2 font-mono text-xs font-bold transition ${
                    floorTab === 2
                      ? 'bg-indigo-500 text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  FLOOR 2 ({f2Counts.avail}/{f2Counts.total})
                </button>
                <button
                  onClick={onClose}
                  className="ml-2 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Color Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/50 px-4 py-2 text-[10px] sm:px-6 sm:py-2.5 sm:text-[11px]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Occupied
                </span>
                <span className="inline-flex items-center gap-1.5 text-blue-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Selected
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Reserved
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" /> Maintenance
                </span>
              </div>
              {!activeVisit && (
                <span className="text-amber-300">
                  Check in at the Entry Desk to confirm a booking.
                </span>
              )}
            </div>

            {/* Body */}
            <div className="grid flex-1 gap-4 overflow-y-auto p-3 sm:grid-cols-12 sm:gap-5 sm:p-6">
              {/* Seat Map Grid */}
              <div className="space-y-3 sm:col-span-7 lg:col-span-8">
                {groupedByZone.map(([zoneName, seats]) => (
                  <div
                    key={zoneName}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-cyan-300">
                        <MapPin className="h-3.5 w-3.5" />
                        {zoneName}
                      </h3>
                      <span className="font-mono text-[10px] text-slate-400">
                        {seats.filter((s) => s.status === 'available').length} /{' '}
                        {seats.length} free
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                      {seats.map((seat) => (
                        <button
                          key={seat.id}
                          type="button"
                          onClick={() => {
                            setSelectedSeat(seat);
                            setError('');
                            onPreviewSeat(seat);
                          }}
                          className={`flex flex-col items-center justify-center rounded-xl border py-2 font-mono text-[11px] font-bold transition ${getSeatBtnClass(
                            seat
                          )}`}
                        >
                          <span>{seat.seatCode}</span>
                          <span className="text-[9px] font-normal opacity-75">
                            {seat.occupiedByDisplayName
                              ? seat.occupiedByDisplayName
                              : seat.seatType === 'computer_desk'
                                ? 'PC'
                                : seat.seatType === 'quiet_cubicle'
                                  ? 'Cube'
                                  : seat.seatType === 'group_study'
                                    ? 'Group'
                                    : 'Desk'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Seat Inspector & Confirm Box */}
              <div className="sm:col-span-5 lg:col-span-4">
                <div className="sticky top-0 rounded-2xl border border-cyan-500/25 bg-slate-900/80 p-3.5 sm:p-5">
                  {error && (
                    <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{error}</span>
                    </div>
                  )}

                  {selectedSeat ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-cyan-300">
                          SEAT {selectedSeat.seatCode}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            selectedSeat.status === 'available'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : selectedSeat.status === 'occupied'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-slate-600/30 text-slate-300'
                          }`}
                        >
                          {selectedSeat.status}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
                          <span className="text-slate-400">Floor</span>
                          <span className="font-mono font-bold text-white">
                            Floor {selectedSeat.floorNumber}
                          </span>
                        </div>
                        <div className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
                          <span className="text-slate-400">Section</span>
                          <span className="font-semibold text-white">
                            {selectedSeat.zoneName}
                          </span>
                        </div>
                        <div className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
                          <span className="text-slate-400">Coordinates</span>
                          <span className="font-mono text-cyan-300">
                            ({selectedSeat.position.x}, {selectedSeat.position.y},{' '}
                            {selectedSeat.position.z})
                          </span>
                        </div>
                        <div className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
                          <span className="text-slate-400">Walk Distance</span>
                          <span className="font-mono text-white">
                            ~{walkingDistance}m
                            {selectedSeat.floorNumber !== charFloor
                              ? ' (via Elevator)'
                              : ''}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={
                          submitting ||
                          selectedSeat.status !== 'available' ||
                          !activeVisit
                        }
                        onClick={() => void handleConfirm()}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wider text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Navigation className="h-4 w-4" />
                        {submitting
                          ? 'RESERVING IN MYSQL...'
                          : 'CONFIRM SEAT & WALK THERE'}
                      </button>
                    </>
                  ) : (
                    <div className="py-10 text-center text-xs text-slate-400">
                      <Layers className="mx-auto mb-2 h-8 w-8 text-cyan-400/50" />
                      Click any green seat on Floor 1 or Floor 2 to highlight its
                      3D chair and confirm booking.
                    </div>
                  )}

                  {activeVisit?.seatCode && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>
                        Current Seat: <strong>{activeVisit.seatCode}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
