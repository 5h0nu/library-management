import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  LogOut,
  Printer,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import type { BorrowingReceipt, PaymentMethod } from '../../types/library';
import { DemoPaymentFlow } from './DemoPaymentFlow';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  onBorrowedHandoverAnim?: () => void;
  onCheckedOutSuccess: (
    reminders: Array<{ recordCode: string; title: string; dueDate: string }>
  ) => void;
}

type ExitStep = 'ask' | 'held_list' | 'payment' | 'borrow_success' | 'receipt';

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  onClose,
  onBorrowedHandoverAnim,
  onCheckedOutSuccess,
}) => {
  const {
    session,
    activeVisit,
    assignedSeat,
    heldBooks,
    releaseHeldBook,
    confirmBorrowHeldBooks,
    retryReceiptEmail,
    checkOutStudent,
  } = useLibrary();

  const [step, setStep] = useState<ExitStep>('ask');
  const [submitting, setSubmitting] = useState(false);
  const [retryingEmail, setRetryingEmail] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BorrowingReceipt | null>(null);
  const [idempotencyKey] = useState(() => `brw-key-${Date.now()}`);

  const handleRetryEmail = async () => {
    if (!receipt) return;
    setRetryingEmail(true);
    try {
      const updated = await retryReceiptEmail(receipt.receiptNumber);
      setReceipt((prev) => (prev ? { ...prev, emailDelivery: updated } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email retry failed.');
    } finally {
      setRetryingEmail(false);
    }
  };

  const totalRental = useMemo(
    () => heldBooks.reduce((sum, b) => sum + b.rentalFee, 0),
    [heldBooks]
  );

  const resetAndClose = () => {
    setStep('ask');
    setError('');
    setReceipt(null);
    onClose();
  };

  const handleCheckoutNoBooks = async () => {
    setError('');
    if (heldBooks.length > 0) {
      setError(
        `You are currently carrying ${heldBooks.length} unconfirmed book(s). Please confirm borrowing or remove them before exiting.`
      );
      setStep('held_list');
      return;
    }
    setSubmitting(true);
    try {
      const res = await checkOutStudent();
      resetAndClose();
      onCheckedOutSuccess(res.activeBorrowReminders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayAndConfirmBorrow = async (method: PaymentMethod) => {
    setError('');
    setSubmitting(true);
    try {
      const rcp = await confirmBorrowHeldBooks(method, `${idempotencyKey}-${method}`);
      setReceipt(rcp);
      setStep('borrow_success');
      onBorrowedHandoverAnim?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm borrowing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalExitAfterBorrow = async () => {
    setSubmitting(true);
    try {
      const res = await checkOutStudent();
      resetAndClose();
      onCheckedOutSuccess(res.activeBorrowReminders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!receipt) return;
    const text = [
      'LIBRAVERSE BORROWING RECEIPT',
      `Receipt #: ${receipt.receiptNumber}`,
      `Transaction ID: ${receipt.transactionId}`,
      `Payment Method: ${receipt.paymentMethod}`,
      `Student: ${receipt.studentName} (${receipt.usn})`,
      `Date: ${new Date(receipt.borrowedAt).toLocaleString()}`,
      '----------------------------------------',
      ...receipt.items.map(
        (it) =>
          `${it.bookId} (${it.copyCode}) - ${it.title} | Fee: ₹${it.rentalFee} | Due: ${it.dueDate}`
      ),
      '----------------------------------------',
      `TOTAL RENTAL PAID: ₹${receipt.totalRentalPaid}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${receipt.receiptNumber}.txt`;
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
            className="landscape-modal-card glass-panel-strong relative my-auto max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto rounded-2xl p-4 sm:max-h-[90dvh] sm:p-6"
          >
            <button
              onClick={resetAndClose}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  EXIT & BORROWING CONFIRMATION DESK
                </p>
                <h2 className="font-display text-xl font-bold text-white">
                  LIBRARY EXIT VERIFICATION
                </h2>
              </div>
            </div>

            {!activeVisit ? (
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center text-xs text-slate-300">
                No active library check-in session found.
              </div>
            ) : (
              <>
                {error && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}

                {step === 'ask' && (
                  <>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400">Student</span>
                        <p className="font-semibold text-white">
                          {session?.name ?? activeVisit.displayName}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">USN</span>
                        <p className="font-mono text-cyan-300">
                          {session?.usn ?? activeVisit.usn}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Department</span>
                        <p className="text-slate-200">
                          {session?.department ?? 'Engineering'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Assigned Seat</span>
                        <p className="font-mono font-bold text-amber-300">
                          {assignedSeat?.seatCode ?? activeVisit.seatCode ?? 'None'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Entry Time</span>
                        <p className="font-mono text-slate-300">
                          {new Date(activeVisit.entryTime).toLocaleTimeString()}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Current Time</span>
                        <p className="font-mono text-slate-300">
                          {new Date().toLocaleTimeString()}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 text-center">
                      <p className="font-display text-sm font-bold text-white">
                        ARE YOU CARRYING ANY BOOKS FROM THE LIBRARY?
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Currently held in hand: <strong>{heldBooks.length}</strong> book(s)
                      </p>

                      <div className="mt-4 grid gap-2.5">
                        <button
                          onClick={() => setStep('held_list')}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wider text-white"
                        >
                          <BookOpen className="h-4 w-4" />
                          YES, I AM CARRYING BOOKS ({heldBooks.length})
                        </button>
                        <button
                          disabled={submitting}
                          onClick={() => void handleCheckoutNoBooks()}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 py-3 font-display text-xs font-bold tracking-wider text-slate-100 hover:bg-white/15"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          NO, I AM NOT CARRYING BOOKS
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {step === 'held_list' && (
                  <div className="space-y-4">
                    {heldBooks.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/5 p-5 text-center text-xs text-slate-300">
                        <p>You have no held books attached to your visit.</p>
                        <button
                          onClick={() => void handleCheckoutNoBooks()}
                          className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 font-bold text-slate-950"
                        >
                          Complete Exit Checkout
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2.5">
                          {heldBooks.map((hb) => (
                            <div
                              key={hb.holdId}
                              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-white">
                                  {hb.title}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {hb.author} • {hb.bookId} ({hb.copyCode})
                                </p>
                                <p className="mt-1 font-mono text-[10px] text-cyan-300">
                                  Rental: ₹{hb.rentalFee} • {hb.borrowDays} days • Due:{' '}
                                  {hb.dueDate}
                                </p>
                              </div>
                              <button
                                onClick={() => void releaseHeldBook(hb.holdId)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                REMOVE BOOK
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs">
                          <span className="font-semibold text-slate-200">
                            Total Rental Amount
                          </span>
                          <span className="font-display text-lg font-bold text-cyan-300">
                            ₹{totalRental}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            onClick={() => setStep('ask')}
                            className="rounded-xl border border-white/15 py-2.5 text-xs text-slate-300 hover:bg-white/5"
                          >
                            Back
                          </button>
                          <button
                            onClick={() => setStep('payment')}
                            className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-display text-xs font-bold text-white"
                          >
                            CONFIRM BORROWING
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {step === 'payment' && (
                  <DemoPaymentFlow
                    title="Book Rental Payment"
                    subtitle={`${heldBooks.length} book(s) registered to ${session?.usn}`}
                    amount={totalRental}
                    submitting={submitting}
                    onConfirmCash={() => handlePayAndConfirmBorrow('CASH')}
                    onConfirmOnlineDemo={() =>
                      handlePayAndConfirmBorrow('ONLINE_DEMO')
                    }
                    onCancel={() => setStep('held_list')}
                  />
                )}

                {step === 'borrow_success' && receipt && (
                  <div className="space-y-4 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40">
                      <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-white">
                        BOOK BORROWING SUCCESSFUL!
                      </h3>
                      <p className="mt-1 text-xs text-slate-300">
                        Your books have been registered successfully. Receipt:{' '}
                        <span className="font-mono text-cyan-300">
                          {receipt.receiptNumber}
                        </span>
                      </p>
                    </div>

                    {receipt.emailDelivery && (
                      <div
                        className={`rounded-xl border p-3 text-left text-[11px] ${
                          receipt.emailDelivery.status === 'SENT'
                            ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold">
                            EMAIL RECEIPT: {receipt.emailDelivery.status}
                          </span>
                          {(receipt.emailDelivery.status === 'FAILED' ||
                            receipt.emailDelivery.status === 'NOT_CONFIGURED') && (
                            <button
                              disabled={retryingEmail}
                              onClick={() => void handleRetryEmail()}
                              className="rounded-lg bg-amber-400/20 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-200 hover:bg-amber-400/30 disabled:opacity-50"
                            >
                              {retryingEmail ? 'RETRYING...' : 'RETRY EMAIL'}
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-slate-300">
                          {receipt.emailDelivery.status === 'SENT'
                            ? `Sent receipt to ${receipt.emailDelivery.recipientEmail}`
                            : receipt.emailDelivery.errorMessage ||
                              `Delivery pending for ${receipt.emailDelivery.recipientEmail}`}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => setStep('receipt')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2.5 text-xs font-bold text-cyan-200"
                      >
                        <Receipt className="h-4 w-4" />
                        VIEW RECEIPT
                      </button>
                      <button
                        disabled={submitting}
                        onClick={() => void handleFinalExitAfterBorrow()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950"
                      >
                        <LogOut className="h-4 w-4" />
                        COMPLETE EXIT
                      </button>
                    </div>
                  </div>
                )}

                {step === 'receipt' && receipt && (
                  <div className="space-y-3 text-xs">
                    <div className="rounded-xl border border-white/15 bg-slate-950/80 p-4 font-mono">
                      <p className="text-center font-bold text-cyan-300">
                        LIBRAVERSE BORROWING RECEIPT
                      </p>
                      <div className="mt-2 space-y-1 border-b border-white/10 pb-2 text-[11px] text-slate-300">
                        <p>Receipt #: {receipt.receiptNumber}</p>
                        <p>Txn ID: {receipt.transactionId}</p>
                        <p>Method: {receipt.paymentMethod}</p>
                        <p>
                          Student: {receipt.studentName} ({receipt.usn})
                        </p>
                      </div>
                      <div className="mt-2 space-y-1.5 border-b border-white/10 pb-2">
                        {receipt.items.map((it) => (
                          <div key={it.recordCode} className="flex justify-between">
                            <span className="truncate pr-2 text-white">
                              {it.title} ({it.copyCode})
                            </span>
                            <span className="shrink-0 text-cyan-300">
                              ₹{it.rentalFee} • Due {it.dueDate}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex justify-between font-bold text-emerald-300">
                        <span>TOTAL RENTAL PAID</span>
                        <span>₹{receipt.totalRentalPaid}</span>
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
                        disabled={submitting}
                        onClick={() => void handleFinalExitAfterBorrow()}
                        className="rounded-xl bg-emerald-500 py-2.5 font-bold text-slate-950"
                      >
                        Finish & Exit Library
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
