import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Sparkles,
  X,
} from 'lucide-react';
import { useLibrary, type UsnVerifyResult } from '../../context/LibraryContext';

interface CheckInModalProps {
  open: boolean;
  onClose: () => void;
  onProceedToSeatSelection: () => void;
  onResumeActiveSeat: (seatCode: string) => void;
}

const SAMPLE_USNS = [
  { usn: '1LV23CS014', label: 'Aarav (CSE)' },
  { usn: '1LV22ME041', label: 'Rohan (ME)' },
  { usn: '1LV24EC009', label: 'Maya (ECE)' },
  { usn: '1LV24CV018', label: 'Sneha (CV)' },
];

export const CheckInModal: React.FC<CheckInModalProps> = ({
  open,
  onClose,
  onProceedToSeatSelection,
  onResumeActiveSeat,
}) => {
  const { verifyStudentUsn, checkInStudent } = useLibrary();

  const [usn, setUsn] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verifiedData, setVerifiedData] = useState<UsnVerifyResult | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await verifyStudentUsn(usn);
      await checkInStudent(Number(res.student.id), res.student.usn);
      setVerifiedData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Student record not found. Please verify your USN.'
      );
      setVerifiedData(null);
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    setError('');
    setVerifiedData(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="landscape-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 12 }}
            className="landscape-modal-card glass-panel-strong relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl p-5 sm:p-6"
          >
            <button
              onClick={resetAndClose}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {!verifiedData ? (
              <>
                <div className="mb-5 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/25">
                    <KeyRound className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                      LIBRARY STUDENT CHECK-IN
                    </p>
                    <h2 className="font-display text-xl font-bold text-white">
                      WELCOME TO LIBRAVERSE
                    </h2>
                  </div>
                </div>

                {error && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Enter your College USN:
                    </label>
                    <input
                      required
                      autoFocus
                      value={usn}
                      onChange={(e) => setUsn(e.target.value.toUpperCase())}
                      placeholder="Enter USN (e.g. 1LV23CS014)"
                      className="w-full rounded-xl border border-cyan-400/30 bg-slate-900/90 px-4 py-3 font-mono text-sm uppercase tracking-wider text-white outline-none transition focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <p className="mb-1.5 text-[11px] text-slate-400">
                      Quick test USNs in MySQL:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_USNS.map((s) => (
                        <button
                          key={s.usn}
                          type="button"
                          onClick={() => setUsn(s.usn)}
                          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-cyan-200 hover:border-cyan-400/40 hover:bg-cyan-500/15"
                        >
                          {s.usn} • {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wider text-white shadow-[0_0_24px_rgba(6,182,212,0.4)] transition hover:brightness-110 disabled:opacity-60"
                  >
                    {loading ? 'VERIFYING WITH MYSQL...' : 'VERIFY & ENTER LIBRARY'}
                  </button>
                </form>
              </>
            ) : (
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                </div>
                <p className="mt-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
                  {verifiedData.alreadyCheckedIn
                    ? 'Active Session Resumed'
                    : 'Entry Verified'}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  WELCOME, {verifiedData.student.name.toUpperCase()}
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  {verifiedData.message}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-left text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400">USN</span>
                    <p className="font-mono font-semibold text-cyan-300">
                      {verifiedData.student.usn}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Branch</span>
                    <p className="font-semibold text-white">
                      {verifiedData.student.branch}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Semester</span>
                    <p className="font-semibold text-white">
                      Sem {verifiedData.student.semester}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                  {verifiedData.activeVisit?.seatCode && (
                    <button
                      onClick={() => {
                        const code = verifiedData.activeVisit!.seatCode!;
                        resetAndClose();
                        onResumeActiveSeat(code);
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-display text-xs font-bold tracking-wider text-slate-950 transition hover:bg-emerald-400"
                    >
                      <GraduationCap className="h-4 w-4" />
                      WALK TO MY ASSIGNED SEAT ({verifiedData.activeVisit.seatCode})
                    </button>
                  )}

                  <button
                    onClick={() => {
                      resetAndClose();
                      onProceedToSeatSelection();
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wider text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
                  >
                    <Sparkles className="h-4 w-4" />
                    SELECT YOUR SEAT
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
