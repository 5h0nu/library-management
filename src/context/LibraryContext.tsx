import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  SEED_ADMINS,
  SEED_BOOKS,
  SEED_BORROW_RECORDS,
  SEED_CATEGORIES,
  SEED_DEPARTMENTS,
  SEED_FINES,
  SEED_LAYOUT,
  SEED_RESERVATIONS,
  SEED_SEARCH_HISTORY,
  SEED_SEATS,
  SEED_STUDENTS,
} from '../data/seedLibrary';
import {
  apiRequest,
  getAuthToken,
  setAuthToken,
} from '../services/apiClient';
import { getLibrarySocket } from '../services/socketClient';
import type {
  AdminProfile,
  AppView,
  Book,
  BookReturnReceipt,
  BookshelfData,
  BorrowRecord,
  BorrowingReceipt,
  CategoryRecord,
  DepartmentRecord,
  ElevatorState,
  FineRecord,
  HeldBookItem,
  LibraryLayoutConfig,
  LibraryVisit,
  LibraryZone,
  LiveStudentActor,
  PaymentMethod,
  PaymentRecord,
  Reservation,
  ReturnEligibleItem,
  SearchHistoryEntry,
  SeatRecord,
  StudentProfile,
  UserSession,
} from '../types/library';
import { computeBookWorldPosition } from '../utils/spatial';

const SESSION_KEY = 'libraverse_session_v2';

export interface LibraryStateData {
  books: Book[];
  students: StudentProfile[];
  admins: AdminProfile[];
  categories: CategoryRecord[];
  departments: DepartmentRecord[];
  borrowRecords: BorrowRecord[];
  reservations: Reservation[];
  fines: FineRecord[];
  searchHistory: SearchHistoryEntry[];
  layout: LibraryLayoutConfig;
  seats: SeatRecord[];
  elevatorState: ElevatorState;
  liveActors: LiveStudentActor[];
}

export interface UsnVerifyResult {
  verified: boolean;
  alreadyCheckedIn: boolean;
  message: string;
  token: string;
  student: StudentProfile;
  activeVisit: {
    id: number;
    entryTime: string;
    seatId: number | null;
    seatCode: string | null;
    floorNumber: 1 | 2 | null;
  } | null;
}

interface LibraryContextValue {
  state: LibraryStateData;
  session: UserSession | null;
  activeVisit: LibraryVisit | null;
  assignedSeat: SeatRecord | null;
  heldBooks: HeldBookItem[];
  backendConnected: boolean;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  authModalOpen: boolean;
  openAuthModal: (defaultRole?: 'student' | 'admin') => void;
  closeAuthModal: () => void;
  authDefaultRole: 'student' | 'admin';

  pendingGuideBookId: string | null;
  clearPendingGuideBook: () => void;
  guideToBookIn3D: (bookId: string) => void;
  pendingGuideSeatCode: string | null;
  clearPendingGuideSeat: () => void;
  resumeSeatIn3D: (seatCode: string) => void;
  open3DLibraryWithQuery: (query?: string) => void;
  initial3DSearchQuery: string;
  setInitial3DSearchQuery: (q: string) => void;

  // Auth
  login: (email: string, password: string) => Promise<UserSession>;
  loginDemo: (role: 'student' | 'admin') => Promise<UserSession>;
  registerStudent: (params: {
    name: string;
    email: string;
    password: string;
    usn: string;
    department: string;
    semester: number;
  }) => Promise<UserSession>;
  logout: () => Promise<void>;

  // Check-in, Seat Booking, Elevator, Checkout
  verifyStudentUsn: (usn: string) => Promise<UsnVerifyResult>;
  checkInStudent: (studentId: number, usn?: string) => Promise<LibraryVisit>;
  bookSeat: (seatId: number) => Promise<SeatRecord>;
  checkOutStudent: () => Promise<{
    releasedSeats: Array<{ seatId: number; seatCode: string; floorNumber: number }>;
    activeBorrowReminders: Array<{
      recordCode: string;
      title: string;
      dueDate: string;
      status: string;
    }>;
  }>;
  moveElevator: (targetFloor: 1 | 2) => Promise<ElevatorState>;
  markSeated: (seatCode: string) => Promise<void>;
  markStandUp: () => Promise<void>;
  broadcastMyActorState: (actor: LiveStudentActor) => void;
  refreshSeats: () => Promise<void>;
  refreshAllData: () => Promise<void>;

  // Book Take (Hold), Borrow, Rental Payment, Exit Verification & Return
  refreshHeldBooks: () => Promise<void>;
  holdBook: (bookId: string) => Promise<HeldBookItem>;
  releaseHeldBook: (holdId: number) => Promise<void>;
  confirmBorrowHeldBooks: (
    paymentMethod: PaymentMethod,
    idempotencyKey: string,
    holdIds?: number[]
  ) => Promise<BorrowingReceipt>;
  fetchReturnEligible: (studentId?: number) => Promise<ReturnEligibleItem[]>;
  payReturnFinesDemo: (
    method: PaymentMethod,
    borrowRecordIds: number[],
    idempotencyKey: string,
    studentId?: number
  ) => Promise<{ paymentId: number; transactionId: string; amount: number }>;
  confirmReturnBooks: (params: {
    studentId?: number;
    borrowRecordIds: number[];
    paymentId?: number;
    paymentMethod?: PaymentMethod | 'NONE';
    transactionId?: string;
    conditionByBorrowId?: Record<string, 'GOOD' | 'DAMAGED'>;
  }) => Promise<BookReturnReceipt>;
  fetchPaymentHistory: (studentId?: number) => Promise<PaymentRecord[]>;
  fetchBorrowHistory: (studentId?: number, status?: string) => Promise<BorrowRecord[]>;
  retryReceiptEmail: (
    receiptNumber: string
  ) => Promise<NonNullable<BorrowingReceipt['emailDelivery']>>;

  // Student & Search
  recordSearch: (query: string, matchedBook?: Book) => void;
  recordBookView: (bookId: string) => void;
  toggleFavoriteBook: (bookId: string) => void;
  requestReservation: (bookId: string) => void;
  cancelReservation: (reservationId: string) => void;
  payFine: (fineId: string) => void;

  // Admin
  upsertBook: (book: Omit<Book, 'worldPosition' | 'status'>) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  upsertStudent: (student: StudentProfile) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  issueBook: (
    bookId: string,
    studentId: string,
    days?: number
  ) => Promise<{ ok: boolean; message: string }>;
  returnBook: (recordId: string) => Promise<void>;
  renewBook: (recordId: string) => Promise<void>;
  upsertZone: (zone: LibraryZone) => void;
  upsertShelf: (shelf: BookshelfData) => Promise<void>;
  deleteShelf: (shelfId: string) => Promise<void>;
  saveLayoutConfig: (layout: LibraryLayoutConfig) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function loadStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserSession) : null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: UserSession | null): void {
  try {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<LibraryStateData>({
    books: SEED_BOOKS,
    students: SEED_STUDENTS,
    admins: SEED_ADMINS,
    categories: SEED_CATEGORIES,
    departments: SEED_DEPARTMENTS,
    borrowRecords: SEED_BORROW_RECORDS,
    reservations: SEED_RESERVATIONS,
    fines: SEED_FINES,
    searchHistory: SEED_SEARCH_HISTORY,
    layout: SEED_LAYOUT,
    seats: SEED_SEATS,
    elevatorState: {
      currentFloor: 1,
      targetFloor: 1,
      status: 'IDLE',
      doorState: 'open',
      doorOpenProgress: 1,
      isMoving: false,
      activeStudentId: null,
      cabinY: 0,
      errorMessage: null,
    },
    liveActors: [],
  });

  const [session, setSession] = useState<UserSession | null>(() =>
    loadStoredSession()
  );
  const [activeVisit, setActiveVisit] = useState<LibraryVisit | null>(null);
  const [heldBooks, setHeldBooks] = useState<HeldBookItem[]>([]);
  const [backendConnected, setBackendConnected] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<'student' | 'admin'>(
    'student'
  );
  const [pendingGuideBookId, setPendingGuideBookId] = useState<string | null>(
    null
  );
  const [pendingGuideSeatCode, setPendingGuideSeatCode] = useState<string | null>(
    null
  );
  const [initial3DSearchQuery, setInitial3DSearchQuery] = useState('');

  const refreshSeats = useCallback(async () => {
    try {
      const seats = await apiRequest<SeatRecord[]>('/api/seats');
      setState((prev) => ({ ...prev, seats }));
    } catch {
      // Keep current seats if offline
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    try {
      const [layoutPayload, books, seats, elevatorState, liveActors] =
        await Promise.all([
          apiRequest<{
            layout: LibraryLayoutConfig;
            categories: CategoryRecord[];
            departments: DepartmentRecord[];
          }>('/api/layout'),
          apiRequest<Book[]>('/api/books'),
          apiRequest<SeatRecord[]>('/api/seats'),
          apiRequest<ElevatorState>('/api/elevator'),
          apiRequest<LiveStudentActor[]>('/api/visits/live-actors'),
        ]);

      setBackendConnected(true);
      setState((prev) => {
        const mergedDepts = [...(layoutPayload.departments || [])];
        for (const sd of SEED_DEPARTMENTS) {
          if (
            !mergedDepts.some(
              (d) => d.code.toUpperCase() === sd.code.toUpperCase()
            )
          ) {
            mergedDepts.push(sd);
          }
        }
        return {
          ...prev,
          layout: layoutPayload.layout,
          categories: layoutPayload.categories,
          departments: mergedDepts,
          books,
          seats,
          elevatorState,
          liveActors,
        };
      });
    } catch {
      setBackendConnected(false);
    }
  }, []);

  // Load admin-only datasets when signed in as admin
  const refreshAdminDatasets = useCallback(async () => {
    if (session?.role !== 'admin' || !getAuthToken()) return;
    try {
      const [students, borrowRecords] = await Promise.all([
        apiRequest<StudentProfile[]>('/api/admin/students'),
        apiRequest<BorrowRecord[]>('/api/admin/borrow-records'),
      ]);
      setState((prev) => ({ ...prev, students, borrowRecords }));
    } catch {
      // Ignore
    }
  }, [session?.role]);

  const refreshHeldBooks = useCallback(async () => {
    if (!session?.dbStudentId) {
      setHeldBooks([]);
      return;
    }
    try {
      const items = await apiRequest<HeldBookItem[]>(
        `/api/books/held/${session.dbStudentId}`
      );
      setHeldBooks(items);
    } catch {
      // Ignore
    }
  }, [session?.dbStudentId]);

  // Restore active visit & student dashboard data when signed in as student
  const refreshStudentVisitAndRecords = useCallback(async () => {
    if (!session?.dbStudentId) {
      setActiveVisit(null);
      setHeldBooks([]);
      return;
    }
    try {
      const [visitPayload, dash, held] = await Promise.all([
        apiRequest<{ active: boolean; visit: LibraryVisit | null }>(
          `/api/visits/active/${session.dbStudentId}`
        ),
        apiRequest<{
          student: StudentProfile;
          borrowRecords: BorrowRecord[];
          reservations: Reservation[];
          fines: FineRecord[];
          searchHistory: SearchHistoryEntry[];
        }>(`/api/student/dashboard/${session.dbStudentId}`),
        apiRequest<HeldBookItem[]>(`/api/books/held/${session.dbStudentId}`),
      ]);
      setActiveVisit(visitPayload.visit);
      setHeldBooks(held);
      setState((prev) => ({
        ...prev,
        borrowRecords: dash.borrowRecords,
        reservations: dash.reservations,
        fines: dash.fines,
        searchHistory: dash.searchHistory,
        students: prev.students.some((s) => s.studentId === dash.student.studentId)
          ? prev.students.map((s) =>
              s.studentId === dash.student.studentId ? dash.student : s
            )
          : [dash.student, ...prev.students],
      }));
    } catch {
      // Ignore
    }
  }, [session?.dbStudentId]);

  useEffect(() => {
    void refreshAllData();
  }, [refreshAllData]);

  useEffect(() => {
    void refreshStudentVisitAndRecords();
  }, [refreshStudentVisitAndRecords]);

  useEffect(() => {
    void refreshAdminDatasets();
  }, [refreshAdminDatasets]);

  // Socket.IO Real-time Updates (incremental updates without reloading the 3D scene!)
  useEffect(() => {
    const socket = getLibrarySocket();

    const onSnapshot = (actors: LiveStudentActor[]) => {
      setState((prev) => ({ ...prev, liveActors: actors }));
    };
    const onActorUpdate = (actor: LiveStudentActor) => {
      setState((prev) => {
        const exists = prev.liveActors.some(
          (a) => a.studentDbId === actor.studentDbId
        );
        const liveActors = exists
          ? prev.liveActors.map((a) =>
              a.studentDbId === actor.studentDbId ? actor : a
            )
          : [...prev.liveActors, actor];
        return { ...prev, liveActors };
      });
    };
    const onCheckedOut = ({ studentDbId }: { studentDbId: number }) => {
      setState((prev) => ({
        ...prev,
        liveActors: prev.liveActors.filter((a) => a.studentDbId !== studentDbId),
      }));
      setActiveVisit((prev) =>
        prev && prev.studentId === studentDbId ? null : prev
      );
    };
    const onSeatBooked = (seat: SeatRecord) => {
      setState((prev) => ({
        ...prev,
        seats: prev.seats.map((s) => (s.id === seat.id ? seat : s)),
      }));
    };
    const onSeatReleased = (payload: {
      seatId?: number;
      refresh?: boolean;
    }) => {
      if (payload.refresh) {
        void refreshSeats();
        return;
      }
      if (payload.seatId) {
        setState((prev) => ({
          ...prev,
          seats: prev.seats.map((s) =>
            s.id === payload.seatId
              ? {
                  ...s,
                  status: 'available',
                  occupiedByStudentId: null,
                  occupiedByDisplayName: null,
                }
              : s
          ),
        }));
      }
    };
    const onElevatorChanged = (elevatorState: ElevatorState) => {
      setState((prev) => ({ ...prev, elevatorState }));
    };
    const onLayoutUpdated = () => {
      void refreshAllData();
    };
    const onBookInventoryUpdated = () => {
      void apiRequest<Book[]>('/api/books')
        .then((books) => setState((prev) => ({ ...prev, books })))
        .catch(() => undefined);
      void refreshHeldBooks();
    };

    socket.on('live_actors_snapshot', onSnapshot);
    socket.on('actor_state_updated', onActorUpdate);
    socket.on('student_checked_in', onActorUpdate);
    socket.on('student_seated', onActorUpdate);
    socket.on('student_checked_out', onCheckedOut);
    socket.on('seat_booked', onSeatBooked);
    socket.on('seat_released', onSeatReleased);
    socket.on('elevator_floor_changed', onElevatorChanged);
    socket.on('layout_updated', onLayoutUpdated);
    socket.on('book_inventory_updated', onBookInventoryUpdated);

    return () => {
      socket.off('live_actors_snapshot', onSnapshot);
      socket.off('actor_state_updated', onActorUpdate);
      socket.off('student_checked_in', onActorUpdate);
      socket.off('student_seated', onActorUpdate);
      socket.off('student_checked_out', onCheckedOut);
      socket.off('seat_booked', onSeatBooked);
      socket.off('seat_released', onSeatReleased);
      socket.off('elevator_floor_changed', onElevatorChanged);
      socket.off('layout_updated', onLayoutUpdated);
      socket.off('book_inventory_updated', onBookInventoryUpdated);
    };
  }, [refreshAllData, refreshHeldBooks, refreshSeats]);

  const assignedSeat = useMemo(() => {
    if (!activeVisit?.seatId && !session?.dbStudentId) return null;
    return (
      state.seats.find(
        (s) =>
          (activeVisit?.seatId && s.id === activeVisit.seatId) ||
          (session?.dbStudentId && s.occupiedByStudentId === session.dbStudentId)
      ) ?? null
    );
  }, [activeVisit?.seatId, session?.dbStudentId, state.seats]);

  const openAuthModal = useCallback((defaultRole: 'student' | 'admin' = 'student') => {
    setAuthDefaultRole(defaultRole);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const isAdminEmail = cleanEmail.includes('admin');
    const endpoint = isAdminEmail
      ? '/api/auth/admin-login'
      : '/api/auth/student-login';

    const resp = await apiRequest<{ token: string; user: UserSession }>(endpoint, {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password }),
    });

    setAuthToken(resp.token);
    const fullSession = { ...resp.user, token: resp.token };
    setSession(fullSession);
    saveStoredSession(fullSession);
    setAuthModalOpen(false);
    return fullSession;
  }, []);

  const loginDemo = useCallback(
    async (role: 'student' | 'admin'): Promise<UserSession> => {
      if (role === 'admin') {
        return login('admin@libraverse.edu', 'libraverse123');
      }
      return login('student@libraverse.edu', 'libraverse123');
    },
    [login]
  );

  const registerStudent = useCallback(
    async (params: {
      name: string;
      email: string;
      password: string;
      usn: string;
      department: string;
      semester: number;
    }) => {
      const resp = await apiRequest<{ token: string; user: UserSession }>(
        '/api/students/register',
        {
          method: 'POST',
          body: JSON.stringify(params),
        }
      );
      setAuthToken(resp.token);
      const fullSession = { ...resp.user, token: resp.token };
      setSession(fullSession);
      saveStoredSession(fullSession);
      setAuthModalOpen(false);
      return fullSession;
    },
    []
  );

  const logout = useCallback(async () => {
    setAuthToken(null);
    saveStoredSession(null);
    setSession(null);
    setActiveVisit(null);
    setActiveView((prev) =>
      prev === 'admin' || prev === 'student' ? 'landing' : prev
    );
  }, []);

  const verifyStudentUsn = useCallback(async (usn: string) => {
    const res = await apiRequest<UsnVerifyResult>('/api/students/verify-usn', {
      method: 'POST',
      body: JSON.stringify({ usn }),
    });
    setAuthToken(res.token);
    const newSession: UserSession = {
      uid: `stu-${res.student.id}`,
      dbStudentId: res.student.id,
      token: res.token,
      email: res.student.email,
      name: res.student.name,
      role: 'student',
      studentId: res.student.studentId,
      usn: res.student.usn,
      department: res.student.department,
      branch: res.student.branch,
      semester: res.student.semester,
    };
    setSession(newSession);
    saveStoredSession(newSession);
    if (res.activeVisit) {
      setActiveVisit({
        id: res.activeVisit.id,
        studentId: Number(res.student.id),
        studentCode: res.student.studentId,
        displayName: res.student.name,
        usn: res.student.usn,
        entryTime: res.activeVisit.entryTime,
        visitStatus: 'active',
        seatId: res.activeVisit.seatId,
        seatCode: res.activeVisit.seatCode,
        floorNumber: res.activeVisit.floorNumber,
      });
    }
    return res;
  }, []);

  const checkInStudent = useCallback(async (studentId: number, usn?: string) => {
    const res = await apiRequest<{ alreadyActive: boolean; visit: LibraryVisit }>(
      '/api/visits/check-in',
      {
        method: 'POST',
        body: JSON.stringify({ studentId, usn }),
      }
    );
    setActiveVisit(res.visit);
    return res.visit;
  }, []);

  const bookSeat = useCallback(
    async (seatId: number) => {
      if (!session?.dbStudentId) {
        throw new Error('Please verify your USN at the Check-In Desk first.');
      }
      const res = await apiRequest<{ bookingId: number; seat: SeatRecord }>(
        '/api/seats/book',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: session.dbStudentId,
            seatId,
          }),
        }
      );
      setActiveVisit((prev) =>
        prev
          ? {
              ...prev,
              seatId: res.seat.id,
              seatCode: res.seat.seatCode,
              floorNumber: res.seat.floorNumber,
            }
          : prev
      );
      setState((prev) => ({
        ...prev,
        seats: prev.seats.map((s) => (s.id === res.seat.id ? res.seat : s)),
      }));
      return res.seat;
    },
    [session?.dbStudentId]
  );

  const checkOutStudent = useCallback(async () => {
    if (!session?.dbStudentId) {
      throw new Error('No active student session.');
    }
    try {
      const res = await apiRequest<{
        checkedOut: boolean;
        releasedSeats: Array<{ seatId: number; seatCode: string; floorNumber: number }>;
        activeBorrowReminders: Array<{
          recordCode: string;
          title: string;
          dueDate: string;
          status: string;
        }>;
      }>('/api/visits/check-out', {
        method: 'POST',
        body: JSON.stringify({ studentId: session.dbStudentId }),
      });
      setActiveVisit(null);
      setHeldBooks([]);
      await refreshSeats();
      return {
        releasedSeats: res.releasedSeats,
        activeBorrowReminders: res.activeBorrowReminders,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('no active library visit')) {
        setActiveVisit(null);
        setHeldBooks([]);
        await refreshSeats();
        return { releasedSeats: [], activeBorrowReminders: [] };
      }
      throw err;
    }
  }, [refreshSeats, session?.dbStudentId]);

  const holdBook = useCallback(
    async (bookId: string) => {
      if (!session?.dbStudentId) {
        throw new Error('Please check in at the Student Entry Desk before taking a book.');
      }
      const held = await apiRequest<HeldBookItem>(`/api/books/${bookId}/hold`, {
        method: 'POST',
        body: JSON.stringify({ studentId: session.dbStudentId }),
      });
      setHeldBooks((prev) => [...prev, held]);
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.bookId === bookId
            ? {
                ...b,
                availableCopies: Math.max(0, b.availableCopies - 1),
                status: b.availableCopies - 1 > 0 ? 'available' : 'borrowed',
              }
            : b
        ),
      }));
      return held;
    },
    [session?.dbStudentId]
  );

  const releaseHeldBook = useCallback(
    async (holdId: number) => {
      if (!session?.dbStudentId) return;
      const target = heldBooks.find((h) => h.holdId === holdId);
      await apiRequest('/api/books/release-hold', {
        method: 'POST',
        body: JSON.stringify({ studentId: session.dbStudentId, holdId }),
      });
      setHeldBooks((prev) => prev.filter((h) => h.holdId !== holdId));
      if (target) {
        setState((prev) => ({
          ...prev,
          books: prev.books.map((b) =>
            b.bookId === target.bookId
              ? {
                  ...b,
                  availableCopies: Math.min(b.totalCopies, b.availableCopies + 1),
                  status: 'available',
                }
              : b
          ),
        }));
      }
    },
    [heldBooks, session?.dbStudentId]
  );

  const confirmBorrowHeldBooks = useCallback(
    async (
      paymentMethod: PaymentMethod,
      idempotencyKey: string,
      holdIds?: number[]
    ) => {
      if (!session?.dbStudentId) {
        throw new Error('Active student session required.');
      }
      const resp = await apiRequest<{ receipt: BorrowingReceipt }>(
        '/api/borrow/confirm',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: session.dbStudentId,
            paymentMethod,
            idempotencyKey,
            holdIds,
          }),
        }
      );
      await Promise.all([refreshHeldBooks(), refreshStudentVisitAndRecords()]);
      return resp.receipt;
    },
    [refreshHeldBooks, refreshStudentVisitAndRecords, session?.dbStudentId]
  );

  const fetchReturnEligible = useCallback(
    async (studentId?: number) => {
      const sid = studentId ?? session?.dbStudentId;
      if (!sid) return [];
      return apiRequest<ReturnEligibleItem[]>(`/api/returns/eligible/${sid}`);
    },
    [session?.dbStudentId]
  );

  const payReturnFinesDemo = useCallback(
    async (
      method: PaymentMethod,
      borrowRecordIds: number[],
      idempotencyKey: string,
      studentId?: number
    ) => {
      const sid = studentId ?? session?.dbStudentId;
      if (!sid) throw new Error('Student session required.');
      const endpoint =
        method === 'ONLINE_DEMO'
          ? '/api/payments/online/demo'
          : '/api/payments/cash/demo';
      return apiRequest<{
        paymentId: number;
        transactionId: string;
        amount: number;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          studentId: sid,
          borrowRecordIds,
          idempotencyKey,
        }),
      });
    },
    [session?.dbStudentId]
  );

  const confirmReturnBooks = useCallback(
    async (params: {
      studentId?: number;
      borrowRecordIds: number[];
      paymentId?: number;
      paymentMethod?: PaymentMethod | 'NONE';
      transactionId?: string;
      conditionByBorrowId?: Record<string, 'GOOD' | 'DAMAGED'>;
    }) => {
      const sid = params.studentId ?? session?.dbStudentId;
      if (!sid) throw new Error('Student session required.');
      const resp = await apiRequest<{ receipt: BookReturnReceipt }>(
        '/api/returns/confirm',
        {
          method: 'POST',
          body: JSON.stringify({ ...params, studentId: sid }),
        }
      );
      await Promise.all([refreshAllData(), refreshStudentVisitAndRecords()]);
      return resp.receipt;
    },
    [refreshAllData, refreshStudentVisitAndRecords, session?.dbStudentId]
  );

  const fetchPaymentHistory = useCallback(
    async (studentId?: number) => {
      const sid = studentId ?? session?.dbStudentId;
      if (!sid) return [];
      return apiRequest<PaymentRecord[]>(`/api/payments/history/${sid}`);
    },
    [session?.dbStudentId]
  );

  const fetchBorrowHistory = useCallback(
    async (studentId?: number, status = 'all') => {
      const sid = studentId ?? session?.dbStudentId;
      if (!sid) return [];
      return apiRequest<BorrowRecord[]>(
        `/api/borrow/history/${sid}?status=${encodeURIComponent(status)}`
      );
    },
    [session?.dbStudentId]
  );

  const retryReceiptEmail = useCallback(async (receiptNumber: string) => {
    return apiRequest<NonNullable<BorrowingReceipt['emailDelivery']>>(
      `/api/emails/${encodeURIComponent(receiptNumber)}/retry`,
      { method: 'POST' }
    );
  }, []);

  const moveElevator = useCallback(
    async (targetFloor: 1 | 2) => {
      const next = await apiRequest<ElevatorState>('/api/elevator/move', {
        method: 'POST',
        body: JSON.stringify({
          targetFloor,
          studentId: session?.dbStudentId ?? null,
        }),
      });
      setState((prev) => ({ ...prev, elevatorState: next }));
      return next;
    },
    [session?.dbStudentId]
  );

  const markSeated = useCallback(
    async (seatCode: string) => {
      if (!session?.dbStudentId) return;
      setActiveVisit((prev) => (prev ? { ...prev, isSeated: true } : prev));
      try {
        await apiRequest('/api/visits/seated', {
          method: 'POST',
          body: JSON.stringify({
            studentId: session.dbStudentId,
            seatCode,
          }),
        });
      } catch {
        // Ignore
      }
    },
    [session?.dbStudentId]
  );

  const markStandUp = useCallback(async () => {
    if (!session?.dbStudentId) return;
    setActiveVisit((prev) => (prev ? { ...prev, isSeated: false } : prev));
    try {
      await apiRequest('/api/visits/stand-up', {
        method: 'POST',
        body: JSON.stringify({
          studentId: session.dbStudentId,
        }),
      });
    } catch {
      // Ignore
    }
  }, [session?.dbStudentId]);

  const broadcastMyActorState = useCallback((actor: LiveStudentActor) => {
    const socket = getLibrarySocket();
    socket.emit('actor_state_update', actor);
  }, []);

  const guideToBookIn3D = useCallback((bookId: string) => {
    setPendingGuideBookId(bookId);
    setActiveView('library3d');
  }, []);

  const clearPendingGuideBook = useCallback(() => {
    setPendingGuideBookId(null);
  }, []);

  const resumeSeatIn3D = useCallback((seatCode: string) => {
    setPendingGuideSeatCode(seatCode);
    setActiveView('library3d');
  }, []);

  const clearPendingGuideSeat = useCallback(() => {
    setPendingGuideSeatCode(null);
  }, []);

  const open3DLibraryWithQuery = useCallback((query = '') => {
    setInitial3DSearchQuery(query);
    setActiveView('library3d');
  }, []);

  const recordSearch = useCallback(
    (query: string, matchedBook?: Book) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      const entry: SearchHistoryEntry = {
        searchId: `SRCH-${Date.now()}`,
        query: trimmed,
        matchedBookId: matchedBook?.bookId,
        matchedTitle: matchedBook?.title,
        studentId: session?.studentId,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        searchHistory: [entry, ...prev.searchHistory.slice(0, 49)],
        books: matchedBook
          ? prev.books.map((b) =>
              b.bookId === matchedBook.bookId
                ? { ...b, searchCount: b.searchCount + 1 }
                : b
            )
          : prev.books,
      }));
      void apiRequest('/api/books/search-log', {
        method: 'POST',
        body: JSON.stringify({
          query: trimmed,
          bookId: matchedBook?.bookId,
          studentId: session?.studentId,
        }),
      }).catch(() => undefined);
    },
    [session?.studentId]
  );

  const recordBookView = useCallback(
    (bookId: string) => {
      if (!session?.studentId) return;
      const targetStudentId = session.studentId;
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => {
          if (s.studentId !== targetStudentId) return s;
          const updated = [
            bookId,
            ...s.recentlyViewedIds.filter((id) => id !== bookId),
          ].slice(0, 12);
          return { ...s, recentlyViewedIds: updated };
        }),
      }));
    },
    [session]
  );

  const toggleFavoriteBook = useCallback(
    (bookId: string) => {
      const targetStudent =
        state.students.find((s) => s.studentId === session?.studentId) ??
        state.students[0];
      if (!targetStudent) return;
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => {
          if (s.studentId !== targetStudent.studentId) return s;
          const exists = s.favoriteBookIds.includes(bookId);
          return {
            ...s,
            favoriteBookIds: exists
              ? s.favoriteBookIds.filter((id) => id !== bookId)
              : [bookId, ...s.favoriteBookIds],
          };
        }),
      }));
      if (targetStudent.id) {
        void apiRequest(`/api/student/favorites/${bookId}`, {
          method: 'POST',
          body: JSON.stringify({ studentId: targetStudent.id }),
        }).catch(() => undefined);
      }
    },
    [session?.studentId, state.students]
  );

  const requestReservation = useCallback(
    (bookId: string) => {
      const targetStudent =
        state.students.find((s) => s.studentId === session?.studentId) ??
        state.students[0];
      const book = state.books.find((b) => b.bookId === bookId);
      if (!targetStudent || !book) return;
      const now = new Date();
      const exp = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const reservation: Reservation = {
        reservationId: `RES-${Math.floor(1000 + Math.random() * 9000)}`,
        bookId: book.bookId,
        bookTitle: book.title,
        studentId: targetStudent.studentId,
        studentName: targetStudent.name,
        requestedAt: now.toISOString(),
        expiresAt: exp.toISOString(),
        status: book.availableCopies > 0 ? 'ready' : 'pending',
      };
      setState((prev) => ({
        ...prev,
        reservations: [reservation, ...prev.reservations],
      }));
      if (targetStudent.id) {
        void apiRequest(`/api/student/books/${bookId}/reserve`, {
          method: 'POST',
          body: JSON.stringify({ studentId: targetStudent.id }),
        }).catch(() => undefined);
      }
    },
    [session?.studentId, state.books, state.students]
  );

  const cancelReservation = useCallback((reservationId: string) => {
    setState((prev) => ({
      ...prev,
      reservations: prev.reservations.map((r) =>
        r.reservationId === reservationId ? { ...r, status: 'cancelled' } : r
      ),
    }));
    void apiRequest(`/api/student/reservations/${reservationId}/cancel`, {
      method: 'POST',
    }).catch(() => undefined);
  }, []);

  const payFine = useCallback((fineId: string) => {
    setState((prev) => ({
      ...prev,
      fines: prev.fines.map((f) =>
        f.fineId === fineId ? { ...f, status: 'paid' } : f
      ),
    }));
    void apiRequest(`/api/student/fines/${fineId}/pay`, {
      method: 'POST',
    }).catch(() => undefined);
  }, []);

  const upsertBook = useCallback(
    async (input: Omit<Book, 'worldPosition' | 'status'>) => {
      const shelf =
        state.layout.bookshelves.find((s) => s.shelfId === input.shelfId) ??
        state.layout.bookshelves[0];
      const worldPosition = shelf
        ? computeBookWorldPosition(shelf, input.rackId, input.level, input.position)
        : { x: 0, y: 1.2, z: 0 };

      const fullBook: Book = {
        ...input,
        floorNumber: shelf?.floorNumber ?? input.floorNumber ?? 1,
        worldPosition,
        status: input.availableCopies > 0 ? 'available' : 'borrowed',
      };

      setState((prev) => {
        const exists = prev.books.some((b) => b.bookId === fullBook.bookId);
        return {
          ...prev,
          books: exists
            ? prev.books.map((b) => (b.bookId === fullBook.bookId ? fullBook : b))
            : [fullBook, ...prev.books],
        };
      });

      await apiRequest('/api/admin/books', {
        method: 'POST',
        body: JSON.stringify(fullBook),
      });
    },
    [state.layout.bookshelves]
  );

  const deleteBook = useCallback(async (bookId: string) => {
    setState((prev) => ({
      ...prev,
      books: prev.books.filter((b) => b.bookId !== bookId),
    }));
    await apiRequest(`/api/admin/books/${bookId}`, { method: 'DELETE' });
  }, []);

  const upsertStudent = useCallback(async (student: StudentProfile) => {
    if (student.id) {
      await apiRequest(`/api/admin/students/${student.id}`, {
        method: 'PUT',
        body: JSON.stringify(student),
      });
    } else {
      await apiRequest('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify(student),
      });
    }
    await refreshAdminDatasets();
  }, [refreshAdminDatasets]);

  const deleteStudent = useCallback(async (studentId: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.studentId !== studentId),
    }));
    await apiRequest(`/api/admin/students/${studentId}`, { method: 'DELETE' });
  }, []);

  const issueBook = useCallback(
    async (bookId: string, studentId: string, days = 14) => {
      try {
        const res = await apiRequest<{ ok: boolean; recordId: string }>(
          '/api/admin/borrow/issue',
          {
            method: 'POST',
            body: JSON.stringify({ bookId, studentId, days }),
          }
        );
        await Promise.all([refreshAllData(), refreshAdminDatasets()]);
        return { ok: true, message: `Issued book (${res.recordId}).` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Failed to issue book.',
        };
      }
    },
    [refreshAdminDatasets, refreshAllData]
  );

  const returnBook = useCallback(
    async (recordId: string) => {
      await apiRequest(`/api/admin/borrow/${recordId}/return`, {
        method: 'POST',
      });
      await Promise.all([refreshAllData(), refreshAdminDatasets()]);
    },
    [refreshAdminDatasets, refreshAllData]
  );

  const renewBook = useCallback(async (recordId: string) => {
    await apiRequest(`/api/student/borrow/${recordId}/renew`, {
      method: 'POST',
    });
    setState((prev) => ({
      ...prev,
      borrowRecords: prev.borrowRecords.map((r) => {
        if (r.recordId !== recordId || r.status === 'returned') return r;
        const nextDue = new Date(
          new Date(r.dueDate).getTime() + 7 * 24 * 60 * 60 * 1000
        );
        return {
          ...r,
          dueDate: nextDue.toISOString().slice(0, 10),
          renewCount: r.renewCount + 1,
          status: 'active',
        };
      }),
    }));
  }, []);

  const upsertZone = useCallback((zone: LibraryZone) => {
    setState((prev) => {
      const exists = prev.layout.zones.some((z) => z.zoneId === zone.zoneId);
      const zones = exists
        ? prev.layout.zones.map((z) => (z.zoneId === zone.zoneId ? zone : z))
        : [...prev.layout.zones, zone];
      return {
        ...prev,
        layout: { ...prev.layout, zones },
      };
    });
  }, []);

  const upsertShelf = useCallback(
    async (shelf: BookshelfData) => {
      const nextShelves = state.layout.bookshelves.some(
        (s) => s.shelfId === shelf.shelfId
      )
        ? state.layout.bookshelves.map((s) =>
            s.shelfId === shelf.shelfId ? shelf : s
          )
        : [...state.layout.bookshelves, shelf];

      const nextLayout: LibraryLayoutConfig = {
        ...state.layout,
        bookshelves: nextShelves,
      };
      setState((prev) => ({ ...prev, layout: nextLayout }));
      await apiRequest('/api/admin/layout', {
        method: 'PUT',
        body: JSON.stringify(nextLayout),
      });
    },
    [state.layout]
  );

  const deleteShelf = useCallback(async (shelfId: string) => {
    setState((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        bookshelves: prev.layout.bookshelves.filter(
          (s) => s.shelfId !== shelfId
        ),
      },
    }));
    await apiRequest(`/api/admin/bookshelves/${shelfId}`, { method: 'DELETE' });
  }, []);

  const saveLayoutConfig = useCallback(async (layout: LibraryLayoutConfig) => {
    setState((prev) => ({ ...prev, layout }));
    await apiRequest('/api/admin/layout', {
      method: 'PUT',
      body: JSON.stringify(layout),
    });
    await refreshAllData();
  }, [refreshAllData]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      state,
      session,
      activeVisit,
      assignedSeat,
      heldBooks,
      backendConnected,
      activeView,
      setActiveView,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      authDefaultRole,
      pendingGuideBookId,
      clearPendingGuideBook,
      guideToBookIn3D,
      pendingGuideSeatCode,
      clearPendingGuideSeat,
      resumeSeatIn3D,
      open3DLibraryWithQuery,
      initial3DSearchQuery,
      setInitial3DSearchQuery,
      login,
      loginDemo,
      registerStudent,
      logout,
      verifyStudentUsn,
      checkInStudent,
      bookSeat,
      checkOutStudent,
      moveElevator,
      markSeated,
      markStandUp,
      broadcastMyActorState,
      refreshSeats,
      refreshAllData,
      refreshHeldBooks,
      holdBook,
      releaseHeldBook,
      confirmBorrowHeldBooks,
      fetchReturnEligible,
      payReturnFinesDemo,
      confirmReturnBooks,
      fetchPaymentHistory,
      fetchBorrowHistory,
      retryReceiptEmail,
      recordSearch,
      recordBookView,
      toggleFavoriteBook,
      requestReservation,
      cancelReservation,
      payFine,
      upsertBook,
      deleteBook,
      upsertStudent,
      deleteStudent,
      issueBook,
      returnBook,
      renewBook,
      upsertZone,
      upsertShelf,
      deleteShelf,
      saveLayoutConfig,
    }),
    [
      state,
      session,
      activeVisit,
      assignedSeat,
      heldBooks,
      backendConnected,
      activeView,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      authDefaultRole,
      pendingGuideBookId,
      clearPendingGuideBook,
      guideToBookIn3D,
      pendingGuideSeatCode,
      clearPendingGuideSeat,
      resumeSeatIn3D,
      open3DLibraryWithQuery,
      initial3DSearchQuery,
      login,
      loginDemo,
      registerStudent,
      logout,
      verifyStudentUsn,
      checkInStudent,
      bookSeat,
      checkOutStudent,
      moveElevator,
      markSeated,
      markStandUp,
      broadcastMyActorState,
      refreshSeats,
      refreshAllData,
      refreshHeldBooks,
      holdBook,
      releaseHeldBook,
      confirmBorrowHeldBooks,
      fetchReturnEligible,
      payReturnFinesDemo,
      confirmReturnBooks,
      fetchPaymentHistory,
      fetchBorrowHistory,
      retryReceiptEmail,
      recordSearch,
      recordBookView,
      toggleFavoriteBook,
      requestReservation,
      cancelReservation,
      payFine,
      upsertBook,
      deleteBook,
      upsertStudent,
      deleteStudent,
      issueBook,
      returnBook,
      renewBook,
      upsertZone,
      upsertShelf,
      deleteShelf,
      saveLayoutConfig,
    ]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
};

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
