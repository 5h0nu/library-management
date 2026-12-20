import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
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
  SEED_STUDENTS,
} from '../data/seedLibrary';
import type {
  AdminProfile,
  Book,
  BookLocationRecord,
  BorrowRecord,
  CategoryRecord,
  DepartmentRecord,
  FineRecord,
  LibraryLayoutConfig,
  Reservation,
  SearchHistoryEntry,
  StudentProfile,
  UserSession,
} from '../types/library';
import { computeBookWorldPosition } from '../utils/spatial';
import { auth, db, isFirebaseConfigured, storage } from './firebase';

const STORAGE_KEY = 'libraverse_state_v1';
const SESSION_KEY = 'libraverse_session_v1';

export interface PersistedLibraryState {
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
}

function buildInitialState(): PersistedLibraryState {
  return {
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
  };
}

export function loadLocalState(): PersistedLibraryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = buildInitialState();
      saveLocalState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedLibraryState>;
    const fallback = buildInitialState();
    return {
      books: parsed.books && parsed.books.length > 0 ? parsed.books : fallback.books,
      students: parsed.students ?? fallback.students,
      admins: parsed.admins ?? fallback.admins,
      categories: parsed.categories ?? fallback.categories,
      departments: parsed.departments ?? fallback.departments,
      borrowRecords: parsed.borrowRecords ?? fallback.borrowRecords,
      reservations: parsed.reservations ?? fallback.reservations,
      fines: parsed.fines ?? fallback.fines,
      searchHistory: parsed.searchHistory ?? fallback.searchHistory,
      layout: parsed.layout ?? fallback.layout,
    };
  } catch {
    return buildInitialState();
  }
}

export function saveLocalState(state: PersistedLibraryState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function resetLocalState(): PersistedLibraryState {
  const initial = buildInitialState();
  saveLocalState(initial);
  return initial;
}

export function loadStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: UserSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore
  }
}

export async function syncStateFromFirestore(): Promise<PersistedLibraryState | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    const [
      booksSnap,
      studentsSnap,
      borrowSnap,
      resSnap,
      finesSnap,
      searchSnap,
      layoutSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'books')),
      getDocs(collection(db, 'students')),
      getDocs(collection(db, 'borrow_records')),
      getDocs(collection(db, 'reservations')),
      getDocs(collection(db, 'fines')),
      getDocs(collection(db, 'search_history')),
      getDocs(collection(db, 'library_layout')),
    ]);

    if (booksSnap.empty) {
      // Seed Firestore on first run
      const initial = buildInitialState();
      await seedFirestore(initial);
      return initial;
    }

    const fallback = buildInitialState();
    const layoutDoc = layoutSnap.docs[0]?.data() as LibraryLayoutConfig | undefined;

    return {
      books: booksSnap.docs.map((d) => d.data() as Book),
      students: studentsSnap.empty
        ? fallback.students
        : studentsSnap.docs.map((d) => d.data() as StudentProfile),
      admins: fallback.admins,
      categories: fallback.categories,
      departments: fallback.departments,
      borrowRecords: borrowSnap.docs.map((d) => d.data() as BorrowRecord),
      reservations: resSnap.docs.map((d) => d.data() as Reservation),
      fines: finesSnap.docs.map((d) => d.data() as FineRecord),
      searchHistory: searchSnap.docs.map((d) => d.data() as SearchHistoryEntry),
      layout: layoutDoc ?? fallback.layout,
    };
  } catch (err) {
    console.warn('Firestore sync failed, falling back to local adapter:', err);
    return null;
  }
}

export async function seedFirestore(state: PersistedLibraryState): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const batch = writeBatch(db);

  state.books.forEach((book) => {
    batch.set(doc(db!, 'books', book.bookId), book);
    const loc: BookLocationRecord = {
      locationId: `LOC-${book.bookId}`,
      bookId: book.bookId,
      shelfId: book.shelfId,
      floorNumber: book.floorNumber,
      rackId: book.rackId,
      level: book.level,
      position: book.position,
      worldPosition: book.worldPosition,
    };
    batch.set(doc(db!, 'book_locations', loc.locationId), loc);
  });

  state.students.forEach((student) => {
    batch.set(doc(db!, 'students', student.studentId), student);
    batch.set(doc(db!, 'users', student.uid), {
      uid: student.uid,
      email: student.email,
      name: student.name,
      role: 'student',
      studentId: student.studentId,
    });
  });

  state.admins.forEach((admin) => {
    batch.set(doc(db!, 'admins', admin.adminId), admin);
    batch.set(doc(db!, 'users', admin.uid), {
      uid: admin.uid,
      email: admin.email,
      name: admin.name,
      role: 'admin',
    });
  });

  state.categories.forEach((cat) =>
    batch.set(doc(db!, 'categories', cat.categoryId), cat)
  );
  state.departments.forEach((dept) =>
    batch.set(doc(db!, 'departments', dept.departmentId), dept)
  );
  state.layout.zones.forEach((zone) =>
    batch.set(doc(db!, 'library_zones', zone.zoneId), zone)
  );
  state.layout.bookshelves.forEach((shelf) =>
    batch.set(doc(db!, 'bookshelves', shelf.shelfId), shelf)
  );
  batch.set(doc(db!, 'library_layout', state.layout.layoutId), state.layout);

  state.borrowRecords.forEach((rec) =>
    batch.set(doc(db!, 'borrow_records', rec.recordId), rec)
  );
  state.reservations.forEach((res) =>
    batch.set(doc(db!, 'reservations', res.reservationId), res)
  );
  state.fines.forEach((fine) =>
    batch.set(doc(db!, 'fines', fine.fineId), fine)
  );
  state.searchHistory.forEach((item) =>
    batch.set(doc(db!, 'search_history', item.searchId), item)
  );

  await batch.commit();
}

export async function firestoreUpsert(
  collectionName: string,
  docId: string,
  data: unknown
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await setDoc(doc(db, collectionName, docId), data as Record<string, unknown>);
  } catch (err) {
    console.warn(`Firestore write failed for ${collectionName}/${docId}:`, err);
  }
}

export async function firestoreDelete(
  collectionName: string,
  docId: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (err) {
    console.warn(`Firestore delete failed for ${collectionName}/${docId}:`, err);
  }
}

export async function uploadBookCoverFile(
  bookId: string,
  file: File
): Promise<string> {
  if (isFirebaseConfigured && storage) {
    const storageRef = ref(storage, `book-covers/${bookId}-${file.name}`);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  }

  // Local fallback: convert image to data URL
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read cover image'));
    reader.readAsDataURL(file);
  });
}

export async function authenticateUser(
  email: string,
  password: string,
  students: StudentProfile[],
  admins: AdminProfile[]
): Promise<UserSession> {
  const cleanEmail = email.trim().toLowerCase();

  if (isFirebaseConfigured && auth) {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const admin = admins.find((a) => a.email.toLowerCase() === cleanEmail);
    if (admin) {
      return {
        uid: cred.user.uid,
        email: admin.email,
        name: admin.name,
        role: 'admin',
      };
    }
    const student = students.find((s) => s.email.toLowerCase() === cleanEmail);
    return {
      uid: cred.user.uid,
      email: cleanEmail,
      name: student?.name ?? cleanEmail.split('@')[0],
      role: 'student',
      studentId: student?.studentId,
      usn: student?.usn,
      department: student?.department,
      semester: student?.semester,
    };
  }

  // Local adapter authentication
  const adminMatch = admins.find((a) => a.email.toLowerCase() === cleanEmail);
  if (adminMatch) {
    if (password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    return {
      uid: adminMatch.uid,
      email: adminMatch.email,
      name: adminMatch.name,
      role: 'admin',
    };
  }

  const studentMatch = students.find((s) => s.email.toLowerCase() === cleanEmail);
  if (studentMatch) {
    if (password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    return {
      uid: studentMatch.uid,
      email: studentMatch.email,
      name: studentMatch.name,
      role: 'student',
      studentId: studentMatch.studentId,
      usn: studentMatch.usn,
      department: studentMatch.department,
      semester: studentMatch.semester,
    };
  }

  throw new Error(
    'Account not found. Try student@libraverse.edu or admin@libraverse.edu, or register a new student account.'
  );
}

export async function registerStudentAccount(params: {
  name: string;
  email: string;
  password: string;
  usn: string;
  department: string;
  semester: number;
}): Promise<StudentProfile> {
  const cleanEmail = params.email.trim().toLowerCase();
  let uid = `uid-${Date.now()}`;

  if (isFirebaseConfigured && auth) {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    uid = cred.user.uid;
  }

  const student: StudentProfile = {
    studentId: `STU${Math.floor(100 + Math.random() * 900)}`,
    uid,
    name: params.name.trim(),
    usn: params.usn.trim().toUpperCase(),
    department: params.department,
    branch: params.department.slice(0, 3).toUpperCase(),
    semester: params.semester,
    email: cleanEmail,
    avatarColor: '#06b6d4',
    favoriteBookIds: [],
    recentlyViewedIds: [],
  };

  await firestoreUpsert('students', student.studentId, student);
  await firestoreUpsert('users', student.uid, {
    uid: student.uid,
    email: student.email,
    name: student.name,
    role: 'student',
    studentId: student.studentId,
  });

  return student;
}

export async function signOutUser(): Promise<void> {
  if (isFirebaseConfigured && auth) {
    await signOut(auth);
  }
  saveStoredSession(null);
}

export function searchBooksQuery(books: Book[], query: string): Book[] {
  const q = query.trim().toLowerCase();
  if (!q) return books;
  return books.filter((book) => {
    return (
      book.title.toLowerCase().includes(q) ||
      book.author.toLowerCase().includes(q) ||
      book.isbn.toLowerCase().includes(q) ||
      book.category.toLowerCase().includes(q) ||
      book.department.toLowerCase().includes(q) ||
      book.bookId.toLowerCase().includes(q) ||
      book.shelfId.toLowerCase().includes(q)
    );
  });
}

export function recalculateBookWorldPositions(
  books: Book[],
  layout: LibraryLayoutConfig
): Book[] {
  return books.map((book) => {
    const shelf = layout.bookshelves.find((s) => s.shelfId === book.shelfId);
    if (!shelf) return book;
    return {
      ...book,
      worldPosition: computeBookWorldPosition(
        shelf,
        book.rackId,
        book.level,
        book.position
      ),
    };
  });
}
