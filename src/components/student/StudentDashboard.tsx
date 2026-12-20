import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  Bell,
  BookCheck,
  BookOpen,
  Boxes,
  Calendar,
  Clock,
  CreditCard,
  FileText,
  GraduationCap,
  Heart,
  History,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { apiRequest } from '../../services/apiClient';
import { searchBooksQuery } from '../../services/libraryService';
import type { BorrowRecord, PaymentRecord } from '../../types/library';
import { BookCoverArtwork } from '../common/BookCoverArtwork';

type StudentTab =
  | 'overview'
  | 'book_history'
  | 'borrowed'
  | 'visits'
  | 'reservations'
  | 'fines'
  | 'catalog';

interface VisitHistoryItem {
  id: number;
  entryTime: string;
  exitTime: string | null;
  visitStatus: string;
  seatCode: string | null;
  floorNumber: number | null;
}

export const StudentDashboard: React.FC = () => {
  const {
    state,
    session,
    activeVisit,
    assignedSeat,
    heldBooks,
    setActiveView,
    logout,
    guideToBookIn3D,
    resumeSeatIn3D,
    toggleFavoriteBook,
    requestReservation,
    cancelReservation,
    renewBook,
    payFine,
    fetchBorrowHistory,
    fetchPaymentHistory,
  } = useLibrary();

  const [tab, setTab] = useState<StudentTab>('overview');
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visitHistory, setVisitHistory] = useState<VisitHistoryItem[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>('all');
  const [detailedHistory, setDetailedHistory] = useState<BorrowRecord[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentRecord[]>([]);
  const [selectedTxnDetail, setSelectedTxnDetail] = useState<Record<
    string,
    unknown
  > | null>(null);

  const student = useMemo(
    () =>
      state.students.find((s) => s.studentId === session?.studentId) ??
      state.students[0],
    [session?.studentId, state.students]
  );

  useEffect(() => {
    const dbId = session?.dbStudentId ?? student?.id;
    if (!dbId) return;
    apiRequest<{ visitHistory: VisitHistoryItem[] }>(
      `/api/student/dashboard/${dbId}`
    )
      .then((res) => setVisitHistory(res.visitHistory || []))
      .catch(() => undefined);

    void fetchBorrowHistory(dbId, historyFilter)
      .then(setDetailedHistory)
      .catch(() => undefined);
    void fetchPaymentHistory(dbId)
      .then(setPaymentHistory)
      .catch(() => undefined);
  }, [
    session?.dbStudentId,
    student?.id,
    activeVisit,
    historyFilter,
    fetchBorrowHistory,
    fetchPaymentHistory,
  ]);

  const openReceiptDetail = async (recordCode: string) => {
    try {
      const detail = await apiRequest<Record<string, unknown>>(
        `/api/borrow/${recordCode}/receipt`
      );
      setSelectedTxnDetail(detail);
    } catch {
      // Ignore
    }
  };

  const myRecords = useMemo(
    () => state.borrowRecords.filter((r) => r.studentId === student.studentId),
    [state.borrowRecords, student.studentId]
  );

  const activeBorrows = useMemo(
    () => myRecords.filter((r) => r.status !== 'returned'),
    [myRecords]
  );

  const myReservations = useMemo(
    () => state.reservations.filter((r) => r.studentId === student.studentId),
    [state.reservations, student.studentId]
  );

  const myFines = useMemo(
    () => state.fines.filter((f) => f.studentId === student.studentId),
    [state.fines, student.studentId]
  );

  const unpaidFineTotal = useMemo(
    () =>
      myFines
        .filter((f) => f.status === 'unpaid')
        .reduce((sum, f) => sum + f.amount, 0),
    [myFines]
  );

  const overdueCount = useMemo(
    () => activeBorrows.filter((r) => r.status === 'overdue').length,
    [activeBorrows]
  );

  const favoriteBooks = useMemo(
    () => state.books.filter((b) => student.favoriteBookIds.includes(b.bookId)),
    [state.books, student.favoriteBookIds]
  );

  const availableBooks = useMemo(() => {
    const base = state.books.filter((b) => b.availableCopies > 0);
    return searchQuery.trim() ? searchBooksQuery(base, searchQuery) : base;
  }, [searchQuery, state.books]);

  const currentSeatCode = assignedSeat?.seatCode ?? activeVisit?.seatCode ?? null;
  const currentFloor = assignedSeat?.floorNumber ?? activeVisit?.floorNumber ?? null;

  return (
    <div className="min-h-[100dvh] bg-[#060b16] text-slate-100 cyber-grid-bg">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060b16]/85 backdrop-blur-xl">
        <div className="landscape-compact-bar safe-inset-x mx-auto flex max-w-7xl items-center justify-between gap-2 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              onClick={() => setActiveView('landing')}
              aria-label="Back to home"
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 sm:flex">
                <Boxes className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                  Student Library Portal
                </h1>
                <p className="truncate text-[11px] text-cyan-400">
                  {student.name} • {student.usn}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <button
              onClick={() =>
                currentSeatCode
                  ? resumeSeatIn3D(currentSeatCode)
                  : setActiveView('library3d')
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 sm:px-4"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ENTER 3D LIBRARY</span>
              <span className="sm:hidden">3D View</span>
            </button>
            <button
              onClick={() => void logout()}
              aria-label="Sign Out"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-2.5 py-2 text-xs text-slate-300 hover:text-white sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="safe-inset-x mx-auto max-w-7xl py-4 sm:px-6 sm:py-6">
        {(overdueCount > 0 || unpaidFineTotal > 0) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
            <div className="flex items-center gap-3">
              <Bell className="h-5 w-5 shrink-0 text-amber-400" />
              <div className="text-xs sm:text-sm">
                <p className="font-semibold text-amber-200">
                  Return & Fine Reminder
                </p>
                <p className="text-amber-100/80">
                  You have {overdueCount} overdue book(s) and ₹{unpaidFineTotal}{' '}
                  in pending library fines.
                </p>
              </div>
            </div>
            <button
              onClick={() => setTab('fines')}
              className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              Review Fines
            </button>
          </div>
        )}

        {/* Profile & Active Visit Card */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/30 to-blue-600/30 ring-1 ring-cyan-400/40">
                  <GraduationCap className="h-7 w-7 text-cyan-300" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {student.name}
                  </h2>
                  <p className="font-mono text-xs text-cyan-300">{student.usn}</p>
                  <p className="text-xs text-slate-400">
                    {student.department} ({student.branch}) • Sem {student.semester}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold uppercase ${
                  activeVisit
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-slate-700/50 text-slate-300'
                }`}
              >
                {activeVisit ? 'Checked In' : 'Outside'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-white/5 p-2.5">
                <span className="text-[10px] text-slate-400">Check-In Time</span>
                <p className="mt-0.5 font-mono font-semibold text-white">
                  {activeVisit
                    ? new Date(activeVisit.entryTime).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-2.5">
                <span className="text-[10px] text-slate-400">Assigned Floor</span>
                <p className="mt-0.5 font-mono font-semibold text-indigo-300">
                  {currentFloor ? `Floor ${currentFloor}` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-2.5">
                <span className="text-[10px] text-slate-400">Assigned Seat</span>
                <p className="mt-0.5 font-mono font-bold text-cyan-300">
                  {currentSeatCode ?? 'Unassigned'}
                </p>
              </div>
            </div>

            {currentSeatCode && (
              <button
                onClick={() => resumeSeatIn3D(currentSeatCode)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Armchair className="h-4 w-4" />
                Resume 3D Character at Seat {currentSeatCode}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-7">
            {[
              {
                label: 'Borrowed Books',
                value: activeBorrows.length,
                icon: BookOpen,
                color: 'text-cyan-400',
              },
              {
                label: 'Overdue Alerts',
                value: overdueCount,
                icon: AlertTriangle,
                color: 'text-amber-400',
              },
              {
                label: 'Pending Fines',
                value: `₹${unpaidFineTotal}`,
                icon: CreditCard,
                color: 'text-rose-400',
              },
              {
                label: 'Library Visits',
                value: visitHistory.length,
                icon: MapPin,
                color: 'text-emerald-400',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="glass-panel flex flex-col justify-between rounded-2xl p-4"
              >
                <card.icon className={`h-5 w-5 ${card.color}`} />
                <div className="mt-4">
                  <p className="font-display text-2xl font-bold text-white">
                    {card.value}
                  </p>
                  <p className="text-xs text-slate-400">{card.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Navigation Tabs (Single-row swipe on landscape mobile + collapsible drawer menu) */}
        <div className="mt-5 border-b border-white/10 pb-2.5 sm:mt-6 sm:pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNavMenuOpen((v) => !v)}
              aria-label="Toggle dashboard sections"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 lg:hidden"
            >
              {navMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
              Sections
            </button>
            <div className="no-scrollbar flex flex-1 flex-nowrap gap-1.5 overflow-x-auto lg:flex-wrap lg:gap-2">
              {(
                [
                  { id: 'overview', label: 'Overview & Searches', icon: Sparkles },
                  { id: 'book_history', label: 'My Book History', icon: History },
                  { id: 'visits', label: `Visit History (${visitHistory.length})`, icon: MapPin },
                  { id: 'borrowed', label: `Active Loans (${activeBorrows.length})`, icon: BookCheck },
                  { id: 'reservations', label: `Reservations (${myReservations.length})`, icon: Calendar },
                  { id: 'fines', label: `Fines (₹${unpaidFineTotal})`, icon: CreditCard },
                  { id: 'catalog', label: 'Browse Catalog', icon: Search },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setTab(item.id);
                    setNavMenuOpen(false);
                  }}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
                    tab === item.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {navMenuOpen && (
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-950/90 p-2 sm:grid-cols-3 lg:hidden">
              {(
                [
                  { id: 'overview', label: 'Overview', icon: Sparkles },
                  { id: 'book_history', label: 'Book History', icon: History },
                  { id: 'visits', label: `Visits (${visitHistory.length})`, icon: MapPin },
                  { id: 'borrowed', label: `Loans (${activeBorrows.length})`, icon: BookCheck },
                  { id: 'reservations', label: `Reserved (${myReservations.length})`, icon: Calendar },
                  { id: 'fines', label: `Fines (₹${unpaidFineTotal})`, icon: CreditCard },
                  { id: 'catalog', label: 'Catalog', icon: Search },
                ] as const
              ).map((item) => (
                <button
                  key={`menu-${item.id}`}
                  onClick={() => {
                    setTab(item.id);
                    setNavMenuOpen(false);
                  }}
                  className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold ${
                    tab === item.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-white/5 text-slate-300'
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Content */}
        {tab === 'overview' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
              <h3 className="font-display text-sm font-bold text-white">
                Recent Search History
              </h3>
              <div className="mt-3 space-y-2">
                {state.searchHistory.slice(0, 6).map((sh) => (
                  <div
                    key={sh.searchId}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {sh.query}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(sh.timestamp).toLocaleString()}
                      </p>
                    </div>
                    {sh.matchedBookId && (
                      <button
                        onClick={() => guideToBookIn3D(sh.matchedBookId!)}
                        className="ml-2 shrink-0 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500 hover:text-slate-950"
                      >
                        3D Locate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
              <h3 className="font-display text-sm font-bold text-white">
                Saved Favorite Books
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {favoriteBooks.map((book) => (
                  <div
                    key={book.bookId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <BookCoverArtwork
                        book={book}
                        compact
                        className="h-14 w-10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">
                          {book.title}
                        </p>
                        <p className="font-mono text-[10px] text-cyan-300">
                          F{book.floorNumber} • {book.shelfId} • {book.rackId}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => guideToBookIn3D(book.bookId)}
                      className="shrink-0 rounded-lg bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500 hover:text-slate-950"
                    >
                      3D Guide
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'visits' && (
          <div className="mt-6 glass-panel overflow-x-auto rounded-2xl p-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 pr-4">Visit ID</th>
                  <th className="py-2.5 pr-4">Entry Time</th>
                  <th className="py-2.5 pr-4">Exit Time</th>
                  <th className="py-2.5 pr-4">Floor / Seat</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {visitHistory.map((v) => (
                  <tr key={v.id} className="border-b border-white/5">
                    <td className="py-3 pr-4 font-mono text-cyan-300">#{v.id}</td>
                    <td className="py-3 pr-4 text-slate-200">
                      {new Date(v.entryTime).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 text-slate-300">
                      {v.exitTime ? new Date(v.exitTime).toLocaleString() : 'Active'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-white">
                      {v.seatCode ? `F${v.floorNumber} • ${v.seatCode}` : '—'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          v.visitStatus === 'active'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700/60 text-slate-300'
                        }`}
                      >
                        {v.visitStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'borrowed' && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {activeBorrows.map((rec) => {
              const book = state.books.find((b) => b.bookId === rec.bookId);
              return (
                <div
                  key={rec.recordId}
                  className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5"
                >
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        rec.status === 'overdue'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {rec.status}
                    </span>
                    <h3 className="mt-2 font-display text-base font-bold text-white">
                      {rec.bookTitle}
                    </h3>
                    <p className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-cyan-400" />
                      Issued: {rec.issueDate} • Due: {rec.dueDate}
                    </p>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-3">
                    <button
                      onClick={() => void renewBook(rec.recordId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Renew (+7d)
                    </button>
                    {book && (
                      <button
                        onClick={() => guideToBookIn3D(book.bookId)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Navigation className="h-3.5 w-3.5 text-cyan-300" />
                        Locate in 3D
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'book_history' && (
          <div className="mt-6 space-y-5">
            {heldBooks.length > 0 && (
              <div className="rounded-2xl border border-cyan-400/40 bg-cyan-500/10 p-4 text-xs">
                <p className="font-bold text-cyan-200">
                  Currently Held in 3D Library ({heldBooks.length} unconfirmed book(s))
                </p>
                <p className="mt-1 text-slate-300">
                  {heldBooks.map((h) => `${h.title} (${h.copyCode})`).join(', ')} — Return
                  to 3D Library Exit Desk to confirm borrowing.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">
                MY BOOK HISTORY
              </h3>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Currently Borrowed' },
                  { id: 'returned', label: 'Returned' },
                  { id: 'overdue', label: 'Overdue' },
                  { id: 'damaged', label: 'Damaged' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setHistoryFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                      historyFilter === f.id
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-panel overflow-x-auto rounded-2xl p-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 pr-3">Book & ID</th>
                    <th className="py-2.5 pr-3">Borrowed</th>
                    <th className="py-2.5 pr-3">Due</th>
                    <th className="py-2.5 pr-3">Returned</th>
                    <th className="py-2.5 pr-3">Rental / Fine</th>
                    <th className="py-2.5 pr-3">Payment</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailedHistory.length ? detailedHistory : myRecords).map((rec) => (
                    <tr key={rec.recordId} className="border-b border-white/5">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-white">{rec.bookTitle}</p>
                        <p className="font-mono text-[10px] text-cyan-300">
                          {rec.bookId} {rec.copyCode ? `(${rec.copyCode})` : ''} •{' '}
                          {rec.bookAuthor || rec.recordId}
                        </p>
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-300">
                        {rec.issueDate}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-300">
                        {rec.dueDate}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-300">
                        {rec.returnDate ?? '—'}
                      </td>
                      <td className="py-3 pr-3 font-mono">
                        <span className="text-cyan-300">₹{rec.rentalFee ?? 0}</span>
                        {(rec.lateFine ?? 0) > 0 && (
                          <span className="ml-1 text-rose-300">
                            + ₹{rec.lateFine} fine
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[11px] text-slate-300">
                        {rec.paymentStatus ?? 'PAID'} ({rec.paymentMethod ?? 'CASH'})
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            rec.status === 'returned'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : rec.status === 'overdue' || rec.status === 'damaged'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-cyan-500/20 text-cyan-300'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => void openReceiptDetail(rec.recordId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-white/20"
                        >
                          <FileText className="h-3 w-3" />
                          Transaction
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {paymentHistory.length > 0 && (
              <div className="glass-panel rounded-2xl p-4">
                <h4 className="mb-3 font-display text-sm font-bold text-white">
                  My Payment Transactions
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {paymentHistory.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-mono font-semibold text-cyan-300">
                          {p.transactionId}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {p.paymentType} • {p.paymentMethod} •{' '}
                          {new Date(p.paidAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="font-display text-sm font-bold text-emerald-300">
                        ₹{p.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'reservations' && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {myReservations.map((res) => (
              <div
                key={res.reservationId}
                className="glass-panel flex items-center justify-between gap-4 rounded-2xl p-4"
              >
                <div>
                  <span className="font-mono text-[10px] uppercase text-cyan-300">
                    {res.reservationId} • {res.status}
                  </span>
                  <h4 className="mt-1 font-display text-sm font-bold text-white">
                    {res.bookTitle}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Expires: {res.expiresAt.slice(0, 10)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => guideToBookIn3D(res.bookId)}
                    className="rounded-xl bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200"
                  >
                    Locate
                  </button>
                  {res.status !== 'cancelled' && (
                    <button
                      onClick={() => cancelReservation(res.reservationId)}
                      className="rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs text-rose-300"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'fines' && (
          <div className="mt-6 space-y-3">
            {myFines.map((fine) => (
              <div
                key={fine.fineId}
                className="glass-panel flex items-center justify-between gap-4 rounded-2xl p-4"
              >
                <div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {fine.fineId} • {fine.recordId}
                  </span>
                  <h4 className="font-display text-sm font-bold text-white">
                    {fine.bookTitle}
                  </h4>
                  <p className="text-xs text-slate-400">{fine.reason}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg font-bold text-white">
                    ₹{fine.amount}
                  </span>
                  {fine.status === 'unpaid' ? (
                    <button
                      onClick={() => payFine(fine.fineId)}
                      className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                    >
                      Pay Now
                    </button>
                  ) : (
                    <span className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                      Paid
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'catalog' && (
          <div className="mt-6">
            <div className="glass-panel mb-5 flex items-center gap-3 rounded-2xl p-3">
              <Search className="ml-2 h-4 w-4 text-cyan-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter available books..."
                className="w-full bg-transparent text-sm text-white outline-none"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {availableBooks.map((book) => (
                <div
                  key={book.bookId}
                  className="glass-panel flex flex-col justify-between gap-3 rounded-2xl p-4"
                >
                  <div className="flex gap-3">
                    <BookCoverArtwork
                      book={book}
                      compact
                      className="h-24 w-16 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-cyan-300">
                        F{book.floorNumber} • {book.shelfId} • {book.rackId}
                      </span>
                      <h4 className="mt-0.5 line-clamp-2 font-display text-sm font-bold text-white">
                        {book.title}
                      </h4>
                      <p className="truncate text-xs text-slate-400">
                        {book.author}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <button
                      onClick={() => toggleFavoriteBook(book.bookId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-slate-300"
                    >
                      <Heart className="h-3.5 w-3.5" /> Save
                    </button>
                    <button
                      onClick={() => requestReservation(book.bookId)}
                      className="rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      Reserve
                    </button>
                    <button
                      onClick={() => guideToBookIn3D(book.bookId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                    >
                      <Navigation className="h-3 w-3" />
                      Guide Me
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Transaction Detail Modal */}
      {selectedTxnDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
          <div className="glass-panel-strong relative w-full max-w-md rounded-2xl p-6 text-xs">
            <button
              onClick={() => setSelectedTxnDetail(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-base font-bold text-cyan-300">
              Borrowing Transaction Details
            </h3>
            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-white/5 p-4 font-mono">
              <p>Receipt #: {String(selectedTxnDetail.receiptNumber)}</p>
              <p>Record ID: {String(selectedTxnDetail.recordCode)}</p>
              <p>Book: {String(selectedTxnDetail.bookTitle)}</p>
              <p>Copy: {String(selectedTxnDetail.copyCode || '—')}</p>
              <p>Borrowed: {String(selectedTxnDetail.issueDate)}</p>
              <p>Due Date: {String(selectedTxnDetail.dueDate)}</p>
              <p>Returned: {String(selectedTxnDetail.returnDate || 'Not yet returned')}</p>
              <p>Rental Fee: ₹{String(selectedTxnDetail.rentalFee)}</p>
              <p>Late Fine: ₹{String(selectedTxnDetail.lateFine)}</p>
              <p>Damage Fee: ₹{String(selectedTxnDetail.damageFee)}</p>
              <p className="font-bold text-emerald-300">
                Total Paid: ₹{String(selectedTxnDetail.totalPaid)} (
                {String(selectedTxnDetail.paymentMethod)})
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
