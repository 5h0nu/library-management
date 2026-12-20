import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import type {
  BookReturnReceipt,
  PaymentMethod,
  ReturnEligibleItem,
} from '../../types/library';
import { BookCoverArtwork } from '../common/BookCoverArtwork';
import { DemoPaymentFlow } from './DemoPaymentFlow';

interface ReturnBooksModalProps {
  open: boolean;
  onClose: () => void;
  onReturnedHandoverAnim?: () => void;
}

type ReturnStep = 'select' | 'summary' | 'payment' | 'success';

export const ReturnBooksModal: React.FC<ReturnBooksModalProps> = ({
  open,
  onClose,
  onReturnedHandoverAnim,
}) => {
  const {
    session,
    verifyStudentUsn,
    fetchReturnEligible,
    payReturnFinesDemo,
    confirmReturnBooks,
  } = useLibrary();

  const [step, setStep] = useState<ReturnStep>('select');
  const [usnInput, setUsnInput] = useState(session?.usn ?? '');
  const [verifiedStudentId, setVerifiedStudentId] = useState<number | null>(
    session?.dbStudentId ?? null
  );
  const [items, setItems] = useState<ReturnEligibleItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BookReturnReceipt | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `ret-key-${Date.now()}`
  );

  const loadEligible = useCallback(
    async (sid: number) => {
      setLoading(true);
      setError('');
      try {
        const list = await fetchReturnEligible(sid);
        setItems(list);
        setSelectedIds([]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not fetch borrowed books.');
      } finally {
        setLoading(false);
      }
    },
    [fetchReturnEligible]
  );

  useEffect(() => {
    if (!open) return;
    if (session?.dbStudentId) {
      setVerifiedStudentId(session.dbStudentId);
      setUsnInput(session.usn ?? '');
      void loadEligible(session.dbStudentId);
    }
  }, [open, session?.dbStudentId, session?.usn, loadEligible]);

  const selectedItems = useMemo(
    () => items.filter((it) => selectedIds.includes(it.borrowId)),
    [items, selectedIds]
  );

  const totals = useMemo(() => {
    const lateFine = selectedItems.reduce((s, it) => s + it.lateFine, 0);
    const damageFee = selectedItems.reduce((s, it) => s + it.damageFee, 0);
    return {
      lateFine,
      damageFee,
      totalPayable: lateFine + damageFee,
    };
  }, [selectedItems]);

  const handleUsnLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await verifyStudentUsn(usnInput);
      const sid = Number(res.student.id);
      setVerifiedStudentId(sid);
      await loadEligible(sid);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Student record not found. Please verify your USN.'
      );
      setLoading(false);
    }
  };

  const toggleSelect = (borrowId: number) => {
    setSelectedIds((prev) =>
      prev.includes(borrowId)
        ? prev.filter((id) => id !== borrowId)
        : [...prev, borrowId]
    );
  };

  const handleZeroFineReturn = async () => {
    if (!verifiedStudentId || selectedIds.length === 0) return;
    setError('');
    setSubmitting(true);
    try {
      const rcp = await confirmReturnBooks({
        studentId: verifiedStudentId,
        borrowRecordIds: selectedIds,
        paymentMethod: 'NONE',
      });
      setReceipt(rcp);
      setStep('success');
      onReturnedHandoverAnim?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Return failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayAndReturn = async (method: PaymentMethod) => {
    if (!verifiedStudentId || selectedIds.length === 0) return;
    setError('');
    setSubmitting(true);
    try {
      const payRes = await payReturnFinesDemo(
        method,
        selectedIds,
        `${idempotencyKey}-${method}`,
        verifiedStudentId
      );
      const rcp = await confirmReturnBooks({
        studentId: verifiedStudentId,
        borrowRecordIds: selectedIds,
        paymentId: payRes.paymentId,
        paymentMethod: method,
        transactionId: payRes.transactionId,
      });
      setReceipt(rcp);
      setStep('success');
      onReturnedHandoverAnim?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment or return failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setStep('select');
    setSelectedIds([]);
    setReceipt(null);
    setError('');
    setIdempotencyKey(`ret-key-${Date.now()}`);
    onClose();
  };

  const handleDownloadReceipt = () => {
    if (!receipt) return;
    const text = [
      'LIBRAVERSE BOOK RETURN RECEIPT',
      `Transaction ID: ${receipt.transactionId}`,
      `Payment Method: ${receipt.paymentMethod}`,
      `Student: ${receipt.studentName} (${receipt.usn})`,
      `Return Date: ${receipt.returnDate}`,
      '----------------------------------------',
      ...receipt.items.map(
        (it) =>
          `${it.bookId} (${it.copyCode}) - ${it.title} | Late: ${it.lateDays}d (₹${it.lateFine}) | Condition: ${it.condition} | Status: ${it.finalStatus}`
      ),
      '----------------------------------------',
      `TOTAL FINE PAID: ₹${receipt.totalFinePaid}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RETURN-${receipt.transactionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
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
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 12 }}
            className="landscape-modal-card glass-panel-strong relative my-auto max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:max-h-[90dvh] sm:p-6"
          >
            <button
              onClick={handleClose}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <RotateCcw className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  BOOK RETURN COUNTER
                </p>
                <h2 className="font-display text-xl font-bold text-white">
                  MY BORROWED BOOKS & RETURN
                </h2>
              </div>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {!verifiedStudentId ? (
              <form onSubmit={(e) => void handleUsnLookup(e)} className="space-y-3">
                <p className="text-xs text-slate-300">
                  Enter your College USN to fetch your active borrowed books from MySQL:
                </p>
                <div className="flex gap-2">
                  <input
                    required
                    value={usnInput}
                    onChange={(e) => setUsnInput(e.target.value.toUpperCase())}
                    placeholder="Enter USN (e.g. 1LV23CS014)"
                    className="flex-1 rounded-xl border border-cyan-400/30 bg-slate-900 px-3.5 py-2.5 font-mono text-sm uppercase text-white"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950"
                  >
                    {loading ? 'Loading...' : 'Verify USN'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {step === 'select' && (
                  <div className="space-y-4">
                    {loading ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Loading borrowed books from MySQL...
                      </p>
                    ) : items.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center text-xs text-slate-300">
                        You have no unreturned borrowed books right now.
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2.5">
                          {items.map((it) => {
                            const checked = selectedIds.includes(it.borrowId);
                            return (
                              <label
                                key={it.borrowId}
                                className={`flex cursor-pointer items-center gap-3.5 rounded-xl border p-3 transition ${
                                  checked
                                    ? 'border-emerald-400 bg-emerald-500/10'
                                    : 'border-white/10 bg-white/5 hover:border-white/25'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelect(it.borrowId)}
                                  className="h-4 w-4 accent-emerald-400"
                                />
                                <BookCoverArtwork
                                  book={{
                                    ...it,
                                    category: 'Library',
                                    shelfId: it.bookId,
                                  }}
                                  compact
                                  className="h-16 w-12 shrink-0"
                                />
                                <div className="min-w-0 flex-1 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="truncate font-bold text-white">
                                      {it.title}
                                    </p>
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                        it.lateDays > 0
                                          ? 'bg-rose-500/20 text-rose-300'
                                          : 'bg-emerald-500/20 text-emerald-300'
                                      }`}
                                    >
                                      {it.lateDays > 0
                                        ? `${it.lateDays}d LATE • ₹${it.lateFine}`
                                        : 'ON TIME'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400">
                                    {it.author} • {it.bookId} ({it.copyCode})
                                  </p>
                                  <p className="mt-1 font-mono text-[10px] text-slate-300">
                                    Borrowed: {it.borrowedAt} • Due: {it.dueDate} •
                                    Rental Paid: ₹{it.rentalFeePaid}
                                  </p>
                                  {it.damageFee > 0 && (
                                    <p className="mt-0.5 font-mono text-[10px] text-amber-300">
                                      Damage Fee: ₹{it.damageFee}
                                    </p>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>

                        <button
                          disabled={selectedIds.length === 0}
                          onClick={() => setStep('summary')}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-3 font-display text-xs font-bold tracking-wider text-slate-950 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <BookCheck className="h-4 w-4" />
                          RETURN SELECTED BOOKS ({selectedIds.length})
                        </button>
                      </>
                    )}
                  </div>
                )}

                {step === 'summary' && (
                  <div className="space-y-4 text-xs">
                    <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-4">
                      {selectedItems.map((it) => (
                        <div
                          key={it.borrowId}
                          className="flex justify-between border-b border-white/10 pb-2 last:border-none last:pb-0"
                        >
                          <div>
                            <p className="font-semibold text-white">{it.title}</p>
                            <p className="text-[11px] text-slate-400">
                              Due {it.dueDate} • Late {it.lateDays} day(s) @ ₹
                              {it.lateFeePerDay}/day
                            </p>
                          </div>
                          <div className="text-right font-mono">
                            <p className="text-cyan-300">
                              Fine: ₹{it.lateFine + it.damageFee}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              (Rental ₹{it.rentalFeePaid} already paid)
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {totals.totalPayable === 0 ? (
                      <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-center">
                        <p className="font-display text-sm font-bold text-emerald-300">
                          NO PAYMENT REQUIRED
                        </p>
                        <p className="mt-1 text-slate-300">
                          All selected books are within their due dates with ₹0
                          outstanding fines.
                        </p>
                        <div className="mt-4 grid grid-cols-2 gap-2.5">
                          <button
                            onClick={() => setStep('select')}
                            className="rounded-xl border border-white/15 py-2.5 text-slate-200"
                          >
                            Back
                          </button>
                          <button
                            disabled={submitting}
                            onClick={() => void handleZeroFineReturn()}
                            className="rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950"
                          >
                            {submitting
                              ? 'RETURNING...'
                              : 'CONFIRM BOOK RETURN'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          onClick={() => setStep('select')}
                          className="rounded-xl border border-white/15 py-2.5 text-slate-200"
                        >
                          Back
                        </button>
                        <button
                          onClick={() => setStep('payment')}
                          className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-bold text-white"
                        >
                          PROCEED TO PAY ₹{totals.totalPayable}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {step === 'payment' && (
                  <DemoPaymentFlow
                    title="Late Fine & Charges Settlement"
                    subtitle={`Return settlement for ${selectedItems.length} book(s) (Rental fee is NOT recharged)`}
                    amount={totals.totalPayable}
                    submitting={submitting}
                    onConfirmCash={() => handlePayAndReturn('CASH')}
                    onConfirmOnlineDemo={() =>
                      handlePayAndReturn('ONLINE_DEMO')
                    }
                    onCancel={() => setStep('summary')}
                  />
                )}

                {step === 'success' && receipt && (
                  <div className="space-y-4 text-xs">
                    <div className="text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40">
                        <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                      </div>
                      <h3 className="mt-3 font-display text-xl font-bold text-emerald-300">
                        &lt;BOOK RETURN SUCCESSFUL&gt;
                      </h3>
                      <p className="mt-1 text-slate-300">
                        {receipt.studentName} ({receipt.usn})
                        {receipt.returnReceiptNumber
                          ? ` • Return Receipt: ${receipt.returnReceiptNumber}`
                          : ''}{' '}
                        • Txn:{' '}
                        <span className="font-mono text-cyan-300">
                          {receipt.transactionId}
                        </span>
                      </p>
                      {receipt.emailDelivery && (
                        <p className="mt-1 font-mono text-[10px] text-slate-300">
                          Email Receipt ({receipt.emailDelivery.recipientEmail}):{' '}
                          <span
                            className={
                              receipt.emailDelivery.status === 'SENT'
                                ? 'text-emerald-300 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {receipt.emailDelivery.status}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 rounded-xl border border-white/15 bg-slate-950/80 p-4 font-mono text-[11px]">
                      {receipt.items.map((it) => (
                        <div
                          key={it.recordCode}
                          className="border-b border-white/10 pb-2 last:border-none last:pb-0"
                        >
                          <p className="font-bold text-white">
                            {it.title} ({it.bookId} • {it.copyCode})
                          </p>
                          <p className="text-slate-400">
                            Borrowed: {it.borrowedAt} • Returned: {it.returnDate}
                          </p>
                          <p className="text-cyan-300">
                            Rental Paid: ₹{it.rentalFeePaid} • Late Fine Paid: ₹
                            {it.lateFine} • Status: {it.finalStatus}
                          </p>
                        </div>
                      ))}
                      <div className="flex justify-between pt-1 font-bold text-emerald-300">
                        <span>PAYMENT METHOD: {receipt.paymentMethod}</span>
                        <span>FINE PAID: ₹{receipt.totalFinePaid}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={handleDownloadReceipt}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-2.5 font-semibold text-white"
                      >
                        <Printer className="h-4 w-4" />
                        Download Receipt
                      </button>
                      <button
                        onClick={handleClose}
                        className="rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
