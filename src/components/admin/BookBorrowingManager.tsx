import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Download,
  QrCode,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { apiRequest } from '../../services/apiClient';
import type { BorrowRecord } from '../../types/library';

interface PaymentAnalyticsPayload {
  totalBorrowed: number;
  currentlyBorrowed: number;
  returnedBooks: number;
  overdueBooks: number;
  damagedBooks: number;
  rentalRevenue: number;
  fineRevenue: number;
  cashCollections: number;
  demoOnlinePayments: number;
  recentTransactions: Array<{
    id: number;
    transactionId: string;
    studentName: string;
    usn: string;
    recordCode: string;
    bookTitle: string;
    paymentType: string;
    paymentMethod: string;
    amount: number;
    paymentStatus: string;
    paidAt: string;
  }>;
}

interface ReturnHistoryRow {
  id: number;
  recordCode: string;
  bookId: string;
  bookTitle: string;
  copyCode: string;
  studentName: string;
  usn: string;
  returnDate: string;
  condition: string;
  lateDays: number;
  lateFine: number;
  returnStatus: string;
  reshelved: boolean;
  transactionId: string;
  paymentMethod: string;
}

export const BookBorrowingManager: React.FC<{
  onNotify: (msg: string) => void;
}> = ({ onNotify }) => {
  const { state, refreshAllData } = useLibrary();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [borrowedList, setBorrowedList] = useState<BorrowRecord[]>([]);
  const [overdueList, setOverdueList] = useState<BorrowRecord[]>([]);
  const [analytics, setAnalytics] = useState<PaymentAnalyticsPayload | null>(null);
  const [returnHistory, setReturnHistory] = useState<ReturnHistoryRow[]>([]);

  // Book Pricing Configurator
  const [pricingBookCode, setPricingBookCode] = useState(
    state.books[0]?.bookId ?? 'BK001'
  );
  const [rentalFee, setRentalFee] = useState(20);
  const [borrowDays, setBorrowDays] = useState(7);
  const [lateFeePerDay, setLateFeePerDay] = useState(5);

  const loadAll = useCallback(async () => {
    try {
      const [br, ov, pay, ret] = await Promise.all([
        apiRequest<BorrowRecord[]>(
          `/api/admin/borrowed-books?q=${encodeURIComponent(query)}`
        ),
        apiRequest<BorrowRecord[]>('/api/admin/overdue-books'),
        apiRequest<PaymentAnalyticsPayload>('/api/admin/payment-analytics'),
        apiRequest<ReturnHistoryRow[]>('/api/admin/return-history'),
      ]);
      setBorrowedList(br);
      setOverdueList(ov);
      setAnalytics(pay);
      setReturnHistory(ret);
    } catch {
      // Ignore transient
    }
  }, [query]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const bk = state.books.find((b) => b.bookId === pricingBookCode);
    if (bk) {
      setRentalFee(bk.rentalFee);
      setBorrowDays(bk.borrowDays);
      setLateFeePerDay(bk.lateFeePerDay);
    }
  }, [pricingBookCode, state.books]);

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest(`/api/admin/books/${pricingBookCode}/pricing`, {
      method: 'POST',
      body: JSON.stringify({ rentalFee, borrowDays, lateFeePerDay }),
    });
    await refreshAllData();
    onNotify(
      `Updated pricing for ${pricingBookCode}: ₹${rentalFee} / ${borrowDays}d (₹${lateFeePerDay}/day late).`
    );
  };

  const handleConditionAction = async (
    recordCode: string,
    action: 'DAMAGED' | 'LOST' | 'APPROVE_INSPECTION'
  ) => {
    await apiRequest(`/api/admin/borrow/${recordCode}/condition`, {
      method: 'POST',
      body: JSON.stringify({ action, damageFee: action === 'LOST' ? 350 : 120 }),
    });
    await Promise.all([loadAll(), refreshAllData()]);
    onNotify(`Updated ${recordCode} (${action}).`);
  };

  const handleExportCsv = () => {
    const header = [
      'RecordCode',
      'BookID',
      'CopyCode',
      'Title',
      'Student',
      'USN',
      'IssueDate',
      'DueDate',
      'ReturnDate',
      'RentalFee',
      'LateFine',
      'DamageFee',
      'TotalPaid',
      'PaymentMethod',
      'Status',
    ].join(',');
    const rows = borrowedList.map((r) =>
      [
        r.recordId,
        r.bookId,
        r.copyCode || '',
        `"${r.bookTitle.replace(/"/g, '""')}"`,
        `"${r.studentName.replace(/"/g, '""')}"`,
        r.studentUsn || '',
        r.issueDate,
        r.dueDate,
        r.returnDate || '',
        r.rentalFee,
        r.lateFine,
        r.damageFee,
        r.totalPaid,
        r.paymentMethod || '',
        r.status,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `libraverse-borrowing-ledger-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRecords = borrowedList.filter((r) =>
    statusFilter === 'all' ? true : r.status === statusFilter
  );

  return (
    <div className="space-y-6">
      {/* Analytics Grid */}
      {analytics && (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Total Borrowed', val: analytics.totalBorrowed, cls: 'text-white' },
            { label: 'Active Loans', val: analytics.currentlyBorrowed, cls: 'text-cyan-300' },
            { label: 'Returned', val: analytics.returnedBooks, cls: 'text-emerald-300' },
            { label: 'Overdue', val: analytics.overdueBooks, cls: 'text-rose-400' },
            { label: 'Rental Rev', val: `₹${analytics.rentalRevenue}`, cls: 'text-cyan-300' },
            { label: 'Fine Rev', val: `₹${analytics.fineRevenue}`, cls: 'text-amber-300' },
            { label: 'Cash Paid', val: `₹${analytics.cashCollections}`, cls: 'text-emerald-300' },
            { label: 'Demo QR Paid', val: `₹${analytics.demoOnlinePayments}`, cls: 'text-indigo-300' },
          ].map((c) => (
            <div key={c.label} className="glass-panel rounded-2xl p-3.5">
              <p className={`font-display text-xl font-bold ${c.cls}`}>{c.val}</p>
              <p className="mt-1 text-[11px] text-slate-400">{c.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search, Filter, Export & Pricing Config */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-3 rounded-2xl p-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              BOOK BORROWING MANAGEMENT ({filteredRecords.length})
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => void loadAll()}
                className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by USN, Book Title, Book ID, Record..."
                className="w-full rounded-xl border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="overdue">Overdue</option>
              <option value="returned">Returned</option>
              <option value="damaged">Damaged</option>
              <option value="lost">Lost</option>
            </select>
          </div>

          <div className="max-h-96 overflow-x-auto overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-3">Record / Book</th>
                  <th className="py-2 pr-3">Student (USN)</th>
                  <th className="py-2 pr-3">Dates</th>
                  <th className="py-2 pr-3">Fees</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Inspection</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r) => (
                  <tr key={r.recordId} className="border-b border-white/5">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-white">{r.bookTitle}</p>
                      <p className="font-mono text-[10px] text-cyan-300">
                        {r.recordId} • {r.bookId}{' '}
                        {r.copyCode ? `(${r.copyCode})` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="text-slate-200">{r.studentName}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {r.studentUsn || r.studentId}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-slate-300">
                      <p>Out: {r.issueDate}</p>
                      <p>Due: {r.dueDate}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">
                      <p className="text-cyan-300">Rent: ₹{r.rentalFee}</p>
                      {r.lateFine + r.damageFee > 0 && (
                        <p className="text-amber-300">
                          Fine: ₹{r.lateFine + r.damageFee}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === 'returned'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : r.status === 'overdue' ||
                                r.status === 'damaged' ||
                                r.status === 'lost'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        {r.status === 'damaged' && (
                          <button
                            onClick={() =>
                              void handleConditionAction(
                                r.recordId,
                                'APPROVE_INSPECTION'
                              )
                            }
                            className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-300"
                          >
                            Approve & Reshelve
                          </button>
                        )}
                        {(r.status === 'active' || r.status === 'overdue') && (
                          <>
                            <button
                              onClick={() =>
                                void handleConditionAction(r.recordId, 'DAMAGED')
                              }
                              className="rounded-lg bg-amber-500/15 px-2 py-1 text-[10px] text-amber-300"
                            >
                              Damaged
                            </button>
                            <button
                              onClick={() =>
                                void handleConditionAction(r.recordId, 'LOST')
                              }
                              className="rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] text-rose-300"
                            >
                              Lost
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Rental Fee, Period & Late Fine Configurator */}
        <form
          onSubmit={(e) => void handleSavePricing(e)}
          className="glass-panel space-y-3 rounded-2xl p-4 text-xs lg:col-span-4"
        >
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-cyan-400" />
            <h3 className="font-display text-sm font-bold text-white">
              Configure Rental Pricing & Period
            </h3>
          </div>
          <div>
            <label className="mb-1 block text-slate-400">Select Book</label>
            <select
              value={pricingBookCode}
              onChange={(e) => setPricingBookCode(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-white"
            >
              {state.books.map((b) => (
                <option key={b.bookId} value={b.bookId}>
                  {b.bookId} — {b.title} (₹{b.rentalFee})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Rental (₹)
              </label>
              <input
                type="number"
                min={0}
                value={rentalFee}
                onChange={(e) => setRentalFee(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Duration
              </label>
              <select
                value={borrowDays}
                onChange={(e) => setBorrowDays(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 font-mono text-white"
              >
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
                <option value={30}>30 days</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Late ₹/day
              </label>
              <input
                type="number"
                min={0}
                value={lateFeePerDay}
                onChange={(e) => setLateFeePerDay(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 font-mono text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-bold text-white"
          >
            Save Pricing to MySQL
          </button>

          {/* Overdue Spotlight */}
          <div className="border-t border-white/10 pt-3">
            <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Overdue Books ({overdueList.length})
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {overdueList.map((ov) => (
                <div
                  key={ov.recordId}
                  className="flex justify-between rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate pr-2 text-rose-200">
                    {ov.bookTitle} ({ov.studentUsn})
                  </span>
                  <span className="shrink-0 font-mono text-rose-300">
                    ₹{ov.lateFine}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </form>
      </div>

      {/* Payment Transactions & Return History */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-4">
          <h3 className="mb-3 font-display text-sm font-bold text-white">
            Payment Transactions Ledger
          </h3>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {analytics?.recentTransactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  {t.paymentMethod === 'ONLINE_DEMO' ? (
                    <QrCode className="h-4 w-4 text-cyan-400" />
                  ) : (
                    <Banknote className="h-4 w-4 text-emerald-400" />
                  )}
                  <div>
                    <p className="font-mono font-semibold text-white">
                      {t.transactionId}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {t.studentName} ({t.usn}) • {t.paymentType} •{' '}
                      {t.paymentMethod}
                    </p>
                  </div>
                </div>
                <span className="font-display text-sm font-bold text-emerald-300">
                  ₹{t.amount}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <h3 className="mb-3 font-display text-sm font-bold text-white">
            Recent Book Return History
          </h3>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {returnHistory.map((rh) => (
              <div
                key={rh.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {rh.bookTitle}{' '}
                    <span className="font-mono text-cyan-300">
                      ({rh.copyCode})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {rh.studentName} ({rh.usn}) • Returned {rh.returnDate} •{' '}
                    {rh.condition}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  {rh.reshelved ? 'Reshelved' : rh.returnStatus}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
