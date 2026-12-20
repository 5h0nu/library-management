import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Armchair,
  BookOpen,
  CheckCircle2,
  Hand,
  LogOut,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import type { Book } from '../../types/library';
import { BookCoverArtwork } from '../common/BookCoverArtwork';

interface TakeBookFloatingPanelProps {
  book: Book;
  onClose: () => void;
  onBookTaken: () => void;
  onTakeAnotherBook: () => void;
  onReturnToSeat: () => void;
  onGoToExitDesk: () => void;
}

export const TakeBookFloatingPanel: React.FC<TakeBookFloatingPanelProps> = ({
  book,
  onClose,
  onBookTaken,
  onTakeAnotherBook,
  onReturnToSeat,
  onGoToExitDesk,
}) => {
  const { activeVisit, assignedSeat, heldBooks, holdBook } = useLibrary();
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState('');

  const alreadyHoldingThis = heldBooks.some((h) => h.bookId === book.bookId);

  const handleTakeBook = async () => {
    setError('');
    setTaking(true);
    try {
      await holdBook(book.bookId);
      onBookTaken();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to take book.');
    } finally {
      setTaking(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12 }}
      className="glass-panel-strong fixed bottom-16 left-1/2 z-30 max-h-[calc(100dvh-5.5rem)] w-[94vw] max-w-md -translate-x-1/2 overflow-y-auto rounded-2xl p-3.5 shadow-[0_0_38px_rgba(34,211,238,0.28)] sm:bottom-20 sm:p-4"
    >
      <button
        onClick={onClose}
        className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-center justify-between gap-2 pr-6">
        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
          <BookOpen className="h-3 w-3" />
          {alreadyHoldingThis ? 'BOOK ADDED TO YOUR COLLECTION!' : 'BOOK FOUND!'}
        </span>
        {heldBooks.length > 0 && (
          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            BOOKS CARRIED: {heldBooks.length}
          </span>
        )}
      </div>

      <div className="mt-3 flex gap-3.5">
        <BookCoverArtwork book={book} compact className="h-24 w-16 shrink-0" />
        <div className="min-w-0 flex-1 text-xs">
          <h3 className="line-clamp-2 font-display text-sm font-bold text-white">
            {book.title}
          </h3>
          <p className="mt-0.5 truncate text-slate-300">{book.author}</p>
          <p className="mt-1 font-mono text-[10px] text-slate-400">
            {book.bookId} • ISBN: {book.isbn}
          </p>
          <p className="mt-1 font-mono text-[10px] text-cyan-300">
            F{book.floorNumber} • Shelf {book.shelfId} • {book.rackId} • Level{' '}
            {book.level}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5 text-center text-[11px]">
        <div>
          <span className="block text-[10px] text-slate-400">Rental Fee</span>
          <strong className="font-mono text-cyan-300">₹{book.rentalFee}</strong>
        </div>
        <div>
          <span className="block text-[10px] text-slate-400">Duration</span>
          <strong className="font-mono text-white">{book.borrowDays} days</strong>
        </div>
        <div>
          <span className="block text-[10px] text-slate-400">Available</span>
          <strong
            className={
              book.availableCopies > 0 ? 'text-emerald-400' : 'text-amber-400'
            }
          >
            {book.availableCopies}/{book.totalCopies}
          </strong>
        </div>
      </div>

      {error && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-2.5 text-[11px] text-rose-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {!alreadyHoldingThis ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            disabled={taking || book.availableCopies <= 0 || !activeVisit}
            onClick={() => void handleTakeBook()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-display text-xs font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Hand className="h-3.5 w-3.5" />
            {taking
              ? 'TAKING...'
              : !activeVisit
                ? 'CHECK IN FIRST'
                : 'TAKE THIS BOOK'}
          </button>

          <button
            disabled={!assignedSeat}
            onClick={onReturnToSeat}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-45"
          >
            <Armchair className="h-3.5 w-3.5 text-cyan-300" />
            RETURN TO MY SEAT
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2 font-mono text-[11px] font-bold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            BOOK ADDED TO YOUR COLLECTION • HELD IN HAND
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              onClick={onTakeAnotherBook}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-2.5 py-2.5 font-display text-[11px] font-bold text-white shadow-md shadow-cyan-500/20 transition hover:brightness-110"
            >
              <BookOpen className="h-3.5 w-3.5" />
              TAKE ANOTHER BOOK
            </button>
            <button
              disabled={!assignedSeat}
              onClick={onReturnToSeat}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-2.5 text-[11px] font-semibold text-white transition hover:bg-white/15 disabled:opacity-45"
            >
              <Armchair className="h-3.5 w-3.5 text-cyan-300" />
              RETURN TO MY SEAT
            </button>
            <button
              onClick={onGoToExitDesk}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-2.5 font-display text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              GO TO BORROWING DESK
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
