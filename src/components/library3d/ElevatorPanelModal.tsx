import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, ArrowUpDown, X } from 'lucide-react';
import type { ElevatorState } from '../../types/library';

interface ElevatorPanelModalProps {
  open: boolean;
  elevatorState: ElevatorState;
  currentCharacterFloor: 1 | 2;
  onClose: () => void;
  onSelectFloor: (floor: 1 | 2) => void;
}

export const ElevatorPanelModal: React.FC<ElevatorPanelModalProps> = ({
  open,
  elevatorState,
  currentCharacterFloor,
  onClose,
  onSelectFloor,
}) => {
  const isBusy =
    elevatorState.isMoving ||
    elevatorState.status === 'DOORS_CLOSING' ||
    elevatorState.status === 'MOVING_UP' ||
    elevatorState.status === 'MOVING_DOWN' ||
    elevatorState.status === 'ARRIVING' ||
    elevatorState.status === 'DOORS_OPENING';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="landscape-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="landscape-modal-card glass-panel-strong relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-xs overflow-y-auto rounded-2xl p-4 text-center sm:p-5"
          >
            <button
              onClick={onClose}
              className="absolute right-3.5 top-3.5 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
              <ArrowUpDown className="h-5 w-5" />
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-white">
              Library Elevator Control
            </h3>
            <p className="mt-1 font-mono text-[11px] text-cyan-300">
              FLOOR {elevatorState.currentFloor} • {elevatorState.status}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              Doors: {elevatorState.doorState.toUpperCase()} ({Math.round((elevatorState.doorOpenProgress ?? 1) * 100)}%) • Cabin Y:{elevatorState.cabinY.toFixed(2)}m
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              You are currently on Floor {currentCharacterFloor}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                disabled={isBusy}
                onClick={() => {
                  if (isBusy) return;
                  onClose();
                  onSelectFloor(1);
                }}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border py-4 font-display text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  currentCharacterFloor === 1
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-white/5 text-white hover:border-cyan-400 hover:bg-cyan-500/20'
                }`}
              >
                <ArrowDown className="h-5 w-5 text-cyan-400" />
                FLOOR 1
                <span className="text-[10px] font-normal text-slate-400">
                  Ground Atrium
                </span>
              </button>

              <button
                disabled={isBusy}
                onClick={() => {
                  if (isBusy) return;
                  onClose();
                  onSelectFloor(2);
                }}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border py-4 font-display text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  currentCharacterFloor === 2
                    ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                    : 'border-white/15 bg-white/5 text-white hover:border-indigo-400 hover:bg-indigo-500/20'
                }`}
              >
                <ArrowUp className="h-5 w-5 text-indigo-400" />
                FLOOR 2
                <span className="text-[10px] font-normal text-slate-400">
                  Reading Hall
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
