import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Armchair,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  Edit3,
  Layers,
  LogOut,
  Menu,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { apiRequest } from '../../services/apiClient';
import { uploadBookCoverFile } from '../../services/libraryService';
import type { Book, SeatRecord, StudentProfile } from '../../types/library';
import { BookCoverArtwork } from '../common/BookCoverArtwork';
import { BookBorrowingManager } from './BookBorrowingManager';
import { LayoutEditor3D } from './LayoutEditor3D';

type AdminTab =
  | 'monitoring'
  | 'analytics'
  | 'borrowing'
  | 'seats'
  | 'floors'
  | 'books'
  | 'students'
  | 'circulation'
  | 'layout3d';

interface AdminDashboardAnalytics {
  totals: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    totalStudents: number;
    activeLoans: number;
    overdueLoans: number;
    totalVisits: number;
    dailyVisits: number;
    monthlyVisits: number;
    avgDurationMinutes: number;
    totalSeats: number;
    occupiedSeats: number;
    availableSeats: number;
    seatUtilizationPct: number;
  };
  floorOccupancy: Array<{
    floorNumber: number;
    floorName: string;
    total: number;
    occupied: number;
  }>;
  popularZones: Array<{
    name: string;
    floorNumber: number;
    totalSeats: number;
    occupiedSeats: number;
  }>;
  mostBorrowed: Array<{ bookId: string; title: string; borrowCount: number }>;
  mostSearched: Array<{ bookId: string; title: string; searchCount: number }>;
  dailyVisits: Array<{ day: string; visits: number }>;
  peakHours: Array<{ hour: number; visits: number }>;
}

interface LiveOccupancyPayload {
  totalStudentsInside: number;
  floors: Array<{
    floorNumber: number;
    total: number;
    available: number;
    occupied: number;
    maintenance: number;
  }>;
  currentCheckIns: Array<{
    visitId: number;
    studentDbId: number;
    studentCode: string;
    usn: string;
    fullName: string;
    department: string;
    branch: string;
    semester: number;
    seatCode: string | null;
    floorNumber: number;
    entryTime: string;
  }>;
  recentCheckouts: Array<{
    visitId: number;
    studentCode: string;
    usn: string;
    fullName: string;
    entryTime: string;
    exitTime: string | null;
  }>;
}

export const AdminDashboard: React.FC = () => {
  const {
    state,
    session,
    setActiveView,
    openAuthModal,
    logout,
    guideToBookIn3D,
    upsertBook,
    deleteBook,
    upsertStudent,
    deleteStudent,
    issueBook,
    returnBook,
    renewBook,
    refreshSeats,
    refreshAllData,
  } = useLibrary();

  const [tab, setTab] = useState<AdminTab>('monitoring');
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [analyticsData, setAnalyticsData] =
    useState<AdminDashboardAnalytics | null>(null);
  const [liveOcc, setLiveOcc] = useState<LiveOccupancyPayload | null>(null);
  const [adminSeats, setAdminSeats] = useState<
    Array<
      SeatRecord & {
        occupiedByFullName?: string | null;
        occupiedByUsn?: string | null;
      }
    >
  >([]);

  // Book Form
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookForm, setBookForm] = useState({
    bookId: `BK${String(state.books.length + 1).padStart(3, '0')}`,
    title: '',
    author: '',
    isbn: '',
    publisher: '',
    year: 2025,
    category: 'Programming',
    department: 'Computer Science',
    description: '',
    coverUrl: '',
    coverColor: '#0284c7',
    totalCopies: 5,
    availableCopies: 5,
    rentalFee: 20,
    borrowDays: 7,
    lateFeePerDay: 5,
    floorNumber: 1 as 1 | 2,
    shelfId: state.layout.bookshelves[0]?.shelfId ?? 'F1-A01',
    rackId: 'R01',
    level: 2,
    position: 4,
  });

  // Student Filter & Form
  const [stuSearch, setStuSearch] = useState('');
  const [stuBranchFilter, setStuBranchFilter] = useState('All');
  const [stuSemFilter, setStuSemFilter] = useState<number>(0);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    id: 0,
    studentId: '',
    name: '',
    usn: '',
    department: 'Computer Science',
    branch: 'CSE',
    semester: 5,
    email: '',
  });

  // Seat Creation Form
  const [newSeatForm, setNewSeatForm] = useState({
    seatCode: 'F2-E01',
    floorNumber: 2 as 1 | 2,
    zoneId: 'zone-f2-reading',
    seatType: 'reading' as SeatRecord['seatType'],
    x: 0,
    z: -13.2,
  });

  // Issue Book Form
  const [issueBookId, setIssueBookId] = useState(
    state.books[0]?.bookId ?? 'BK001'
  );
  const [issueStudentId, setIssueStudentId] = useState(
    state.students[0]?.studentId ?? 'STU001'
  );
  const [issueDays, setIssueDays] = useState(14);

  const loadAdminMetrics = useCallback(async () => {
    if (!session || session.role !== 'admin') return;
    try {
      const [dash, occ, seatsResp] = await Promise.all([
        apiRequest<AdminDashboardAnalytics>('/api/admin/dashboard'),
        apiRequest<LiveOccupancyPayload>('/api/admin/live-occupancy'),
        apiRequest<
          Array<
            SeatRecord & {
              occupiedByFullName?: string | null;
              occupiedByUsn?: string | null;
            }
          >
        >('/api/admin/seats'),
      ]);
      setAnalyticsData(dash);
      setLiveOcc(occ);
      setAdminSeats(seatsResp);
    } catch {
      // Ignore transient load error
    }
  }, [session]);

  useEffect(() => {
    void loadAdminMetrics();
  }, [loadAdminMetrics, state.seats, state.liveActors]);

  if (!session || session.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060b16] p-6 cyber-grid-bg">
        <div className="glass-panel-strong max-w-md rounded-2xl p-7 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-amber-400" />
          <h2 className="mt-4 font-display text-xl font-bold text-white">
            Protected Admin Route
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Only authorized library administrators can access MySQL seat
            management, student records, and live 3D monitoring.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => setActiveView('landing')}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200"
            >
              Back to Home
            </button>
            <button
              onClick={() => openAuthModal('admin')}
              className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Admin Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3800);
  };

  const filteredStudents = state.students.filter((s) => {
    const q = stuSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      s.usn.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q);
    const matchBranch =
      stuBranchFilter === 'All' || s.branch === stuBranchFilter;
    const matchSem = stuSemFilter === 0 || s.semester === stuSemFilter;
    return matchQ && matchBranch && matchSem;
  });

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = state.books.find((b) => b.bookId === editingBookId);
    await upsertBook({
      ...bookForm,
      searchCount: existing?.searchCount ?? 0,
      borrowCount: existing?.borrowCount ?? 0,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    notify(`Saved "${bookForm.title}" in MySQL.`);
    setEditingBookId(null);
    await loadAdminMetrics();
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadBookCoverFile(bookForm.bookId, file);
    setBookForm((prev) => ({ ...prev, coverUrl: url }));
    notify('Cover attached.');
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: StudentProfile = {
      id: editingStudentId ? studentForm.id : undefined,
      studentId:
        editingStudentId ||
        studentForm.studentId ||
        `STU${String(state.students.length + 1).padStart(3, '0')}`,
      uid: `stu-${Date.now()}`,
      name: studentForm.name,
      usn: studentForm.usn.toUpperCase(),
      department: studentForm.department,
      branch: studentForm.branch.toUpperCase(),
      semester: studentForm.semester,
      email: studentForm.email.toLowerCase(),
      avatarColor: '#06b6d4',
      favoriteBookIds: [],
      recentlyViewedIds: [],
    };
    await upsertStudent(payload);
    notify(`Saved student ${payload.name} (${payload.usn}) in MySQL.`);
    setEditingStudentId(null);
    setStudentForm({
      id: 0,
      studentId: '',
      name: '',
      usn: '',
      department: 'Computer Science',
      branch: 'CSE',
      semester: 5,
      email: '',
    });
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      notify('CSV must include header row and at least 1 student row.');
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const students = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] ?? '';
      });
      return {
        usn: obj.usn || '',
        name: obj.name || obj.full_name || '',
        email: obj.email || '',
        department: obj.department || 'Computer Science',
        branch: obj.branch || 'CSE',
        semester: Number(obj.semester || 1),
      };
    });

    const resp = await apiRequest<{ imported: number }>(
      '/api/admin/students/import-csv',
      {
        method: 'POST',
        body: JSON.stringify({ students }),
      }
    );
    notify(`Imported ${resp.imported} student(s) from CSV into MySQL.`);
    await refreshAllData();
    await loadAdminMetrics();
  };

  const handleToggleSeatStatus = async (seat: SeatRecord) => {
    const nextStatus =
      seat.status === 'maintenance' ? 'available' : 'maintenance';
    await apiRequest(`/api/admin/seats/${seat.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        floorNumber: seat.floorNumber,
        zoneId: seat.zoneId,
        seatType: seat.seatType,
        position: seat.position,
        status: nextStatus,
      }),
    });
    await refreshSeats();
    await loadAdminMetrics();
    notify(`Seat ${seat.seatCode} set to ${nextStatus}.`);
  };

  const handleCreateSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/seats', {
      method: 'POST',
      body: JSON.stringify({
        seatCode: newSeatForm.seatCode,
        floorNumber: newSeatForm.floorNumber,
        zoneId: newSeatForm.zoneId,
        seatType: newSeatForm.seatType,
        position: { x: newSeatForm.x, z: newSeatForm.z },
        status: 'available',
      }),
    });
    await refreshSeats();
    await loadAdminMetrics();
    notify(`Created seat ${newSeatForm.seatCode} in MySQL.`);
  };

  const handleUpdateFloor = async (
    floorNumber: number,
    floorName: string,
    heightY: number,
    status: string
  ) => {
    await apiRequest(`/api/admin/floors/${floorNumber}`, {
      method: 'PUT',
      body: JSON.stringify({ floorName, heightY, status }),
    });
    await refreshAllData();
    notify(`Updated Floor ${floorNumber} configuration.`);
  };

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
              <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 sm:flex">
                <ShieldCheck className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                  LIBRAVERSE Admin Command Center
                </h1>
                <p className="landscape-hide-sub truncate text-[11px] text-indigo-300">
                  {session.name} • MySQL 2-Floor Live Telemetry
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => void loadAdminMetrics()}
              aria-label="Refresh metrics"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 sm:px-3"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>
            <button
              onClick={() => setActiveView('library3d')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 sm:px-3.5"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Enter 3D Library</span>
              <span className="sm:hidden">3D</span>
            </button>
            <button
              onClick={() => void logout()}
              aria-label="Sign out"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-slate-900/80 p-2 text-slate-300 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="safe-inset-x mx-auto max-w-7xl py-4 sm:px-6 sm:py-6">
        {statusMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {statusMsg}
          </div>
        )}

        {/* Tabs (Single-row swipe on landscape mobile + collapsible drawer menu) */}
        <div className="mb-5 border-b border-white/10 pb-2.5 sm:mb-6 sm:pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNavMenuOpen((v) => !v)}
              aria-label="Toggle admin sections"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-200 lg:hidden"
            >
              {navMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
              Modules
            </button>
            <div className="no-scrollbar flex flex-1 flex-nowrap gap-1.5 overflow-x-auto lg:flex-wrap lg:gap-2">
              {(
                [
                  { id: 'monitoring', label: 'Live Monitoring', icon: Activity },
                  { id: 'analytics', label: 'Library Analytics', icon: BarChart3 },
                  { id: 'borrowing', label: 'Book Borrowing & Revenue', icon: BookOpen },
                  { id: 'seats', label: `Seats (${state.seats.length})`, icon: Armchair },
                  { id: 'floors', label: 'Floor Management', icon: Building2 },
                  { id: 'students', label: `Students (${state.students.length})`, icon: Users },
                  { id: 'books', label: `Books (${state.books.length})`, icon: BookOpen },
                  { id: 'circulation', label: 'Issue & Return', icon: Layers },
                  { id: 'layout3d', label: 'Live 3D Admin View', icon: Boxes },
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
                      ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/25'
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
                  { id: 'monitoring', label: 'Monitoring', icon: Activity },
                  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                  { id: 'borrowing', label: 'Borrowing', icon: BookOpen },
                  { id: 'seats', label: `Seats (${state.seats.length})`, icon: Armchair },
                  { id: 'floors', label: 'Floors', icon: Building2 },
                  { id: 'students', label: `Students (${state.students.length})`, icon: Users },
                  { id: 'books', label: `Books (${state.books.length})`, icon: BookOpen },
                  { id: 'circulation', label: 'Circulation', icon: Layers },
                  { id: 'layout3d', label: '3D Admin View', icon: Boxes },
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
                      ? 'bg-indigo-500 text-white'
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

        {/* LIVE MONITORING TAB */}
        {tab === 'monitoring' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              {[
                {
                  label: 'Students Inside Now',
                  value: liveOcc?.totalStudentsInside ?? state.liveActors.length,
                  accent: 'text-cyan-400',
                },
                {
                  label: 'Floor 1 Occupied',
                  value: `${liveOcc?.floors[0]?.occupied ?? 0}/${liveOcc?.floors[0]?.total ?? 32}`,
                  accent: 'text-sky-400',
                },
                {
                  label: 'Floor 2 Occupied',
                  value: `${liveOcc?.floors[1]?.occupied ?? 0}/${liveOcc?.floors[1]?.total ?? 54}`,
                  accent: 'text-indigo-400',
                },
                {
                  label: 'Available Seats',
                  value:
                    (liveOcc?.floors[0]?.available ?? 0) +
                    (liveOcc?.floors[1]?.available ?? 0),
                  accent: 'text-emerald-400',
                },
                {
                  label: 'Elevator Floor',
                  value: `Floor ${state.elevatorState.currentFloor}`,
                  accent: 'text-amber-400',
                },
              ].map((stat) => (
                <div key={stat.label} className="glass-panel rounded-2xl p-4">
                  <p className={`font-display text-2xl font-bold ${stat.accent}`}>
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="glass-panel rounded-2xl p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  Current Active Check-Ins
                </h3>
                <div className="mt-3 space-y-2.5">
                  {liveOcc?.currentCheckIns.length ? (
                    liveOcc.currentCheckIns.map((ci) => (
                      <div
                        key={ci.visitId}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">
                            {ci.fullName}{' '}
                            <span className="font-mono text-cyan-300">
                              ({ci.usn})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {ci.branch} • Sem {ci.semester} • In{' '}
                            {new Date(ci.entryTime).toLocaleTimeString()}
                          </p>
                        </div>
                        <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 font-mono font-bold text-cyan-200">
                          {ci.seatCode ? `F${ci.floorNumber} • ${ci.seatCode}` : 'Lobby'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      No students currently checked in.
                    </p>
                  )}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  Recent Checkouts
                </h3>
                <div className="mt-3 space-y-2.5">
                  {liveOcc?.recentCheckouts.length ? (
                    liveOcc.recentCheckouts.map((co) => (
                      <div
                        key={co.visitId}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">
                            {co.fullName}{' '}
                            <span className="font-mono text-slate-400">
                              ({co.usn})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Checked out:{' '}
                            {co.exitTime
                              ? new Date(co.exitTime).toLocaleString()
                              : '—'}
                          </p>
                        </div>
                        <span className="rounded-lg bg-slate-700/50 px-2 py-1 text-[10px] text-slate-300">
                          Completed
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      No completed checkouts yet today.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ANALYTICS TAB */}
        {tab === 'analytics' && analyticsData && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Daily Visits', value: analyticsData.totals.dailyVisits },
                { label: 'Monthly Visits', value: analyticsData.totals.monthlyVisits },
                {
                  label: 'Avg Session',
                  value: `${analyticsData.totals.avgDurationMinutes}m`,
                },
                {
                  label: 'Seat Utilization',
                  value: `${analyticsData.totals.seatUtilizationPct}%`,
                },
                { label: 'Active Loans', value: analyticsData.totals.activeLoans },
                { label: 'Overdue Books', value: analyticsData.totals.overdueLoans },
              ].map((m) => (
                <div key={m.label} className="glass-panel rounded-2xl p-4">
                  <p className="font-display text-2xl font-bold text-white">
                    {m.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{m.label}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="glass-panel rounded-2xl p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  Floor & Zone Popularity
                </h3>
                <div className="mt-3 space-y-3 text-xs">
                  {analyticsData.popularZones.map((z) => (
                    <div key={z.name}>
                      <div className="mb-1 flex justify-between">
                        <span className="text-slate-200">
                          F{z.floorNumber} • {z.name}
                        </span>
                        <span className="font-mono text-cyan-300">
                          {z.occupiedSeats}/{z.totalSeats}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-cyan-400"
                          style={{
                            width: `${Math.max(
                              5,
                              Math.round((z.occupiedSeats / z.totalSeats) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  Most Borrowed Books
                </h3>
                <div className="mt-3 space-y-2.5 text-xs">
                  {analyticsData.mostBorrowed.map((b) => (
                    <div key={b.bookId} className="flex justify-between">
                      <span className="truncate pr-2 text-slate-200">
                        {b.title}
                      </span>
                      <span className="font-mono text-cyan-300">
                        {b.borrowCount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <h3 className="font-display text-sm font-bold text-white">
                  Peak Library Hours
                </h3>
                <div className="mt-3 space-y-2 text-xs">
                  {analyticsData.peakHours.map((h) => (
                    <div key={h.hour} className="flex justify-between">
                      <span className="font-mono text-slate-300">
                        {String(h.hour).padStart(2, '0')}:00
                      </span>
                      <span className="font-mono text-indigo-300">
                        {h.visits} visits
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BOOK BORROWING MANAGEMENT TAB */}
        {tab === 'borrowing' && <BookBorrowingManager onNotify={notify} />}

        {/* SEATS MANAGEMENT TAB */}
        {tab === 'seats' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleCreateSeat(e)}
              className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-4"
            >
              <h3 className="font-display text-sm font-bold text-white">
                Create New Physical Seat
              </h3>
              <input
                required
                value={newSeatForm.seatCode}
                onChange={(e) =>
                  setNewSeatForm({
                    ...newSeatForm,
                    seatCode: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Seat Code (e.g. F2-E01)"
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newSeatForm.floorNumber}
                  onChange={(e) =>
                    setNewSeatForm({
                      ...newSeatForm,
                      floorNumber: Number(e.target.value) === 2 ? 2 : 1,
                    })
                  }
                  className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 text-white"
                >
                  <option value={1}>Floor 1</option>
                  <option value={2}>Floor 2</option>
                </select>
                <select
                  value={newSeatForm.seatType}
                  onChange={(e) =>
                    setNewSeatForm({
                      ...newSeatForm,
                      seatType: e.target.value as SeatRecord['seatType'],
                    })
                  }
                  className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 text-white"
                >
                  <option value="reading">Reading</option>
                  <option value="quiet_cubicle">Quiet Cubicle</option>
                  <option value="computer_desk">Computer Desk</option>
                  <option value="group_study">Group Study</option>
                </select>
              </div>
              <select
                value={newSeatForm.zoneId}
                onChange={(e) =>
                  setNewSeatForm({ ...newSeatForm, zoneId: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 text-white"
              >
                {state.layout.zones.map((z) => (
                  <option key={z.zoneId} value={z.zoneId}>
                    F{z.floorNumber} • {z.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step={0.5}
                  value={newSeatForm.x}
                  onChange={(e) =>
                    setNewSeatForm({ ...newSeatForm, x: Number(e.target.value) })
                  }
                  placeholder="World X"
                  className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
                />
                <input
                  type="number"
                  step={0.5}
                  value={newSeatForm.z}
                  onChange={(e) =>
                    setNewSeatForm({ ...newSeatForm, z: Number(e.target.value) })
                  }
                  placeholder="World Z"
                  className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 py-2.5 font-bold text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Add Seat to MySQL
              </button>
            </form>

            <div className="glass-panel max-h-[600px] overflow-y-auto rounded-2xl p-4 lg:col-span-8">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2 pr-3">Seat</th>
                    <th className="py-2 pr-3">Floor / Zone</th>
                    <th className="py-2 pr-3">3D Position</th>
                    <th className="py-2 pr-3">Status / Occupant</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(adminSeats.length ? adminSeats : state.seats).map((s) => (
                    <tr key={s.id} className="border-b border-white/5">
                      <td className="py-2.5 pr-3 font-mono font-bold text-cyan-300">
                        {s.seatCode}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200">
                        F{s.floorNumber} • {s.zoneName}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">
                        ({s.position.x}, {s.position.y}, {s.position.z})
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            s.status === 'available'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : s.status === 'occupied'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-slate-600/40 text-slate-300'
                          }`}
                        >
                          {s.status}
                        </span>
                        {s.occupiedByDisplayName && (
                          <span className="ml-2 text-[11px] text-slate-300">
                            ({s.occupiedByDisplayName})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {s.status !== 'occupied' && (
                          <button
                            onClick={() => void handleToggleSeatStatus(s)}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/20"
                          >
                            {s.status === 'maintenance' ? 'Enable' : 'Disable'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FLOORS MANAGEMENT TAB */}
        {tab === 'floors' && (
          <div className="grid gap-5 md:grid-cols-2">
            {state.layout.floors.map((fl) => (
              <div key={fl.id} className="glass-panel space-y-3 rounded-2xl p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-cyan-300">
                    FLOOR {fl.floorNumber}
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    {fl.status}
                  </span>
                </div>
                <p className="font-display text-base font-bold text-white">
                  {fl.floorName}
                </p>
                <p className="font-mono text-slate-400">
                  3D Elevation Y: {fl.heightY}m • Shelves:{' '}
                  {
                    state.layout.bookshelves.filter(
                      (s) => s.floorNumber === fl.floorNumber
                    ).length
                  }{' '}
                  • Seats:{' '}
                  {
                    state.seats.filter((s) => s.floorNumber === fl.floorNumber)
                      .length
                  }
                </p>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() =>
                      void handleUpdateFloor(
                        fl.floorNumber,
                        fl.floorName,
                        fl.heightY,
                        fl.status === 'active' ? 'maintenance' : 'active'
                      )
                    }
                    className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    Toggle Floor Status
                  </button>
                  <button
                    onClick={() => setTab('layout3d')}
                    className="rounded-xl bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30"
                  >
                    Edit in 3D Layout Manager
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STUDENTS MANAGEMENT TAB */}
        {tab === 'students' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-4">
              <form
                onSubmit={(e) => void handleSaveStudent(e)}
                className="glass-panel space-y-3 rounded-2xl p-5 text-xs"
              >
                <h3 className="font-display text-sm font-bold text-white">
                  {editingStudentId ? 'Edit Student' : 'Add Student to MySQL'}
                </h3>
                <input
                  required
                  value={studentForm.name}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, name: e.target.value })
                  }
                  placeholder="Full Name"
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
                />
                <input
                  required
                  value={studentForm.usn}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, usn: e.target.value })
                  }
                  placeholder="USN (e.g. 1LV24CS099)"
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
                />
                <input
                  type="email"
                  required
                  value={studentForm.email}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, email: e.target.value })
                  }
                  placeholder="Email"
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={studentForm.branch}
                    onChange={(e) =>
                      setStudentForm({
                        ...studentForm,
                        branch: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="Branch"
                    className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 font-mono text-white"
                  />
                  <select
                    value={studentForm.department}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      const matched = state.departments.find(
                        (d) => d.name === nextDept
                      );
                      setStudentForm({
                        ...studentForm,
                        department: nextDept,
                        branch: matched ? matched.code : studentForm.branch,
                      });
                    }}
                    className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white"
                  >
                    {state.departments.map((d) => (
                      <option key={d.departmentId} value={d.name}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                  <select
                    value={studentForm.semester}
                    onChange={(e) =>
                      setStudentForm({
                        ...studentForm,
                        semester: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Sem {s}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-500 py-2.5 font-bold text-white"
                >
                  {editingStudentId ? 'Update Student' : 'Save Student'}
                </button>
              </form>

              {/* CSV Import Box */}
              <div className="glass-panel rounded-2xl p-4 text-xs">
                <p className="font-display font-bold text-white">
                  Bulk Import Students (CSV)
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Headers: <code>usn,name,email,department,branch,semester</code>
                </p>
                <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3.5 py-2 font-semibold text-cyan-200 hover:bg-cyan-500/25">
                  <Upload className="h-4 w-4" />
                  Upload CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleCsvUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="glass-panel space-y-3 rounded-2xl p-4 lg:col-span-8">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={stuSearch}
                    onChange={(e) => setStuSearch(e.target.value)}
                    placeholder="Search by USN, Name, Email..."
                    className="w-full rounded-xl border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white"
                  />
                </div>
                <select
                  value={stuBranchFilter}
                  onChange={(e) => setStuBranchFilter(e.target.value)}
                  className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="All">All Branches</option>
                  {Array.from(
                    new Set([
                      ...state.departments.map((d) => d.code),
                      'AIML',
                      ...state.students.map((s) => s.branch).filter(Boolean),
                    ])
                  ).map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
                <select
                  value={stuSemFilter}
                  onChange={(e) => setStuSemFilter(Number(e.target.value))}
                  className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value={0}>All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>
                      Sem {sem}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3">USN</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Branch</th>
                      <th className="py-2 pr-3">Sem</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((stu) => (
                      <tr key={stu.studentId} className="border-b border-white/5">
                        <td className="py-2.5 pr-3 font-mono text-cyan-300">
                          {stu.usn}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-white">
                          {stu.name}
                          <span className="block text-[10px] text-slate-400">
                            {stu.email}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          {stu.branch}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          {stu.semester}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => {
                              setEditingStudentId(stu.studentId);
                              setStudentForm({
                                id: stu.id ?? 0,
                                studentId: stu.studentId,
                                name: stu.name,
                                usn: stu.usn,
                                department: stu.department,
                                branch: stu.branch,
                                semester: stu.semester,
                                email: stu.email,
                              });
                            }}
                            className="mr-1 rounded-lg bg-white/10 p-1.5 text-slate-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              void deleteStudent(stu.studentId);
                              notify(`Deactivated ${stu.name}.`);
                            }}
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* BOOKS MANAGEMENT TAB */}
        {tab === 'books' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleSaveBook(e)}
              className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-5"
            >
              <h3 className="font-display text-sm font-bold text-white">
                {editingBookId ? `Edit Book (${editingBookId})` : 'Add Book to MySQL'}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={bookForm.bookId}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      bookId: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="Book ID"
                  className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
                />
                <input
                  required
                  value={bookForm.isbn}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, isbn: e.target.value })
                  }
                  placeholder="ISBN"
                  className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-white"
                />
              </div>
              <input
                required
                value={bookForm.title}
                onChange={(e) =>
                  setBookForm({ ...bookForm, title: e.target.value })
                }
                placeholder="Book Title"
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
              />
              <input
                required
                value={bookForm.author}
                onChange={(e) =>
                  setBookForm({ ...bookForm, author: e.target.value })
                }
                placeholder="Author"
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={bookForm.category}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, category: e.target.value })
                  }
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white"
                >
                  {state.categories.map((c) => (
                    <option key={c.categoryId} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={bookForm.shelfId}
                  onChange={(e) => {
                    const sh = state.layout.bookshelves.find(
                      (s) => s.shelfId === e.target.value
                    );
                    setBookForm({
                      ...bookForm,
                      shelfId: e.target.value,
                      floorNumber: sh?.floorNumber ?? 1,
                    });
                  }}
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 font-mono text-white"
                >
                  {state.layout.bookshelves.map((s) => (
                    <option key={s.shelfId} value={s.shelfId}>
                      F{s.floorNumber} • {s.shelfId}
                    </option>
                  ))}
                </select>
                <select
                  value={bookForm.rackId}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, rackId: e.target.value })
                  }
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 font-mono text-white"
                >
                  <option value="R01">R01</option>
                  <option value="R02">R02</option>
                  <option value="R03">R03</option>
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={bookForm.level}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, level: Number(e.target.value) })
                  }
                  placeholder="Level"
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 font-mono text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={bookForm.position}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      position: Number(e.target.value),
                    })
                  }
                  placeholder="Pos"
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 font-mono text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={bookForm.totalCopies}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      totalCopies: Number(e.target.value),
                    })
                  }
                  placeholder="Total"
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={bookForm.availableCopies}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      availableCopies: Number(e.target.value),
                    })
                  }
                  placeholder="Avail"
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2">
                <Upload className="h-3.5 w-3.5 text-cyan-400" />
                Upload Cover
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleCoverUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 py-2.5 font-bold text-white"
              >
                {editingBookId ? 'Update Book' : 'Add Book'}
              </button>
            </form>

            <div className="glass-panel max-h-[600px] space-y-2.5 overflow-y-auto rounded-2xl p-4 lg:col-span-7">
              {state.books.map((book: Book) => (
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
                      <p className="truncate text-xs font-bold text-white">
                        {book.title}
                      </p>
                      <p className="font-mono text-[10px] text-cyan-300">
                        Floor {book.floorNumber} • {book.shelfId} • {book.rackId}{' '}
                        • L{book.level} • Pos {book.position}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      onClick={() => guideToBookIn3D(book.bookId)}
                      className="rounded-lg bg-cyan-500/20 p-2 text-cyan-300"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingBookId(book.bookId);
                        setBookForm({
                          ...book,
                          floorNumber: book.floorNumber,
                        });
                      }}
                      className="rounded-lg bg-white/10 p-2 text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void deleteBook(book.bookId)}
                      className="rounded-lg bg-rose-500/15 p-2 text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CIRCULATION TAB */}
        {tab === 'circulation' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void issueBook(issueBookId, issueStudentId, issueDays).then(
                  (r) => notify(r.message)
                );
              }}
              className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-4"
            >
              <h3 className="font-display text-sm font-bold text-white">
                Issue Book
              </h3>
              <select
                value={issueBookId}
                onChange={(e) => setIssueBookId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
              >
                {state.books.map((b) => (
                  <option key={b.bookId} value={b.bookId}>
                    {b.bookId} — {b.title} ({b.availableCopies} avail)
                  </option>
                ))}
              </select>
              <select
                value={issueStudentId}
                onChange={(e) => setIssueStudentId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
              >
                {state.students.map((s) => (
                  <option key={s.studentId} value={s.studentId}>
                    {s.usn} — {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={60}
                value={issueDays}
                onChange={(e) => setIssueDays(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-cyan-500 py-2.5 font-bold text-slate-950"
              >
                Issue Book
              </button>
            </form>

            <div className="glass-panel overflow-x-auto rounded-2xl p-4 lg:col-span-8">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Book</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Due</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {state.borrowRecords.map((rec) => (
                    <tr key={rec.recordId} className="border-b border-white/5">
                      <td className="py-2.5 pr-3 font-mono text-cyan-300">
                        {rec.recordId}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        {rec.bookTitle}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {rec.studentName}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">
                        {rec.dueDate}
                      </td>
                      <td className="py-2.5 pr-3 uppercase">{rec.status}</td>
                      <td className="py-2.5 text-right">
                        {rec.status !== 'returned' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => void renewBook(rec.recordId)}
                              className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px]"
                            >
                              Renew
                            </button>
                            <button
                              onClick={() => void returnBook(rec.recordId)}
                              className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                            >
                              Return
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LIVE 3D ADMIN VIEW TAB */}
        {tab === 'layout3d' && <LayoutEditor3D />}
      </main>
    </div>
  );
};
