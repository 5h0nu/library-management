export type UserRole = 'student' | 'admin';

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface FloorConfig {
  id: number;
  floorNumber: 1 | 2;
  floorName: string;
  heightY: number;
  status: 'active' | 'maintenance';
}

export interface LibraryZone {
  zoneId: string;
  floorNumber: 1 | 2;
  name: string;
  shortCode: string;
  description: string;
  color: string;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  center: Vector3Data;
}

export type SeatStatus = 'available' | 'occupied' | 'reserved' | 'maintenance';

export type SeatType =
  | 'reading'
  | 'quiet_cubicle'
  | 'group_study'
  | 'computer_desk';

export interface SeatRecord {
  id: number;
  seatCode: string;
  floorId: number;
  floorNumber: 1 | 2;
  zoneId: string;
  zoneName: string;
  tableCode: string;
  seatType: SeatType;
  position: Vector3Data;
  facingYaw: number;
  status: SeatStatus;
  occupiedByStudentId?: number | null;
  occupiedByDisplayName?: string | null;
}

export interface BookshelfData {
  id?: number;
  shelfId: string;
  floorNumber: 1 | 2;
  zoneId: string;
  label: string;
  category: string;
  department: string;
  position: Vector3Data;
  rotationY: number;
  levels: number;
  racksPerLevel: number;
  width: number;
  height: number;
  depth: number;
  accentColor: string;
}

export type FurnitureType =
  | 'study_table'
  | 'group_table'
  | 'computer_desk'
  | 'cubicle_desk'
  | 'checkin_desk'
  | 'checkout_desk'
  | 'return_desk'
  | 'reception_counter'
  | 'info_desk'
  | 'newspaper_stand'
  | 'chair'
  | 'pillar'
  | 'plant';

export interface FurnitureItem {
  id: string;
  floorNumber: 1 | 2;
  type: FurnitureType;
  label: string;
  zoneId: string;
  position: Vector3Data;
  rotationY: number;
  size: {
    width: number;
    height: number;
    depth: number;
  };
  chairCount?: number;
}

export interface BookLocationRecord {
  locationId: string;
  bookId: string;
  shelfId: string;
  floorNumber: 1 | 2;
  rackId: string;
  level: number;
  position: number;
  worldPosition: Vector3Data;
}

export type BookStatus = 'available' | 'borrowed' | 'reserved';

export type BookCopyStatus =
  | 'AVAILABLE'
  | 'HELD_BY_STUDENT'
  | 'BORROWED'
  | 'RETURNED'
  | 'OVERDUE'
  | 'DAMAGED'
  | 'LOST';

export interface Book {
  id?: number;
  bookId: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  year: number;
  category: string;
  department: string;
  description: string;
  coverUrl: string;
  coverColor: string;
  totalCopies: number;
  availableCopies: number;
  rentalFee: number;
  borrowDays: number;
  lateFeePerDay: number;
  floorNumber: 1 | 2;
  shelfId: string;
  rackId: string;
  level: number;
  position: number;
  worldPosition: Vector3Data;
  status: BookStatus;
  searchCount: number;
  borrowCount: number;
  createdAt: string;
}

export interface HeldBookItem {
  holdId: number;
  bookCopyId: number;
  copyCode: string;
  bookDbId: number;
  bookId: string;
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  coverColor: string;
  shelfId: string;
  floorNumber: 1 | 2;
  rentalFee: number;
  borrowDays: number;
  lateFeePerDay: number;
  dueDate: string;
  heldAt: string;
  status: 'ACTIVE' | 'CONVERTED' | 'RELEASED';
}

export type PaymentMethod = 'CASH' | 'ONLINE_DEMO';
export type PaymentType = 'RENTAL' | 'LATE_FINE' | 'DAMAGE_FEE';

export interface PaymentRecord {
  id: number;
  studentId: number;
  borrowRecordId: number;
  recordCode?: string;
  bookTitle?: string;
  paymentType: PaymentType;
  paymentMethod: PaymentMethod;
  amount: number;
  transactionId: string;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';
  paidAt: string;
  paymentMetadata?: string;
}

export interface ReturnEligibleItem {
  borrowId: number;
  recordCode: string;
  bookCopyId: number;
  copyCode: string;
  bookId: string;
  title: string;
  author: string;
  coverUrl: string;
  coverColor: string;
  borrowedAt: string;
  dueDate: string;
  rentalFeePaid: number;
  lateDays: number;
  lateFeePerDay: number;
  lateFine: number;
  damageFee: number;
  totalPayable: number;
  status: 'active' | 'overdue' | 'damaged';
}

export interface BorrowingReceipt {
  receiptNumber: string;
  transactionId: string;
  paymentMethod: PaymentMethod;
  studentName: string;
  usn: string;
  department: string;
  borrowedAt: string;
  totalRentalPaid: number;
  items: Array<{
    recordCode: string;
    bookId: string;
    copyCode: string;
    title: string;
    author: string;
    rentalFee: number;
    borrowDays: number;
    dueDate: string;
  }>;
  emailDelivery?: {
    status: EmailDeliveryStatus;
    recipientEmail: string;
    errorMessage: string | null;
    sentAt: string | null;
    duplicatePrevented?: boolean;
  };
}

export interface BookReturnReceipt {
  returnReceiptNumber?: string;
  transactionId: string;
  paymentMethod: PaymentMethod | 'NONE';
  studentName: string;
  usn: string;
  returnDate: string;
  totalFinePaid: number;
  items: Array<{
    recordCode: string;
    bookId: string;
    copyCode: string;
    title: string;
    borrowedAt: string;
    dueDate: string;
    returnDate: string;
    rentalFeePaid: number;
    lateDays: number;
    lateFine: number;
    damageFee: number;
    condition: 'GOOD' | 'DAMAGED' | 'LOST';
    finalStatus: string;
  }>;
  emailDelivery?: {
    status: EmailDeliveryStatus;
    recipientEmail: string;
    errorMessage: string | null;
    sentAt: string | null;
    duplicatePrevented?: boolean;
  };
}

export interface StudentProfile {
  id?: number;
  studentId: string;
  uid: string;
  name: string;
  usn: string;
  department: string;
  branch: string;
  semester: number;
  email: string;
  profileImage?: string;
  avatarColor: string;
  status?: 'active' | 'inactive';
  favoriteBookIds: string[];
  recentlyViewedIds: string[];
}

export interface AdminProfile {
  id?: number;
  adminId: string;
  uid: string;
  name: string;
  email: string;
  title: string;
}

export interface UserSession {
  uid: string;
  dbStudentId?: number;
  token?: string;
  email: string;
  name: string;
  role: UserRole;
  studentId?: string;
  usn?: string;
  department?: string;
  branch?: string;
  semester?: number;
}

export interface LibraryVisit {
  id: number;
  studentId: number;
  studentCode: string;
  displayName: string;
  usn?: string;
  entryTime: string;
  exitTime?: string | null;
  visitStatus: 'active' | 'checked_out';
  isSeated?: boolean;
  seatId?: number | null;
  seatCode?: string | null;
  floorNumber?: 1 | 2 | null;
}

export interface SeatBookingRecord {
  id: number;
  visitId: number;
  studentId: number;
  seatId: number;
  seatCode: string;
  floorNumber: 1 | 2;
  bookingTime: string;
  releaseTime?: string | null;
  status: 'active' | 'released' | 'cancelled';
}

export type CharacterAnimState =
  | 'idle'
  | 'walking'
  | 'running'
  | 'jumping'
  | 'elevator_waiting'
  | 'elevator_riding'
  | 'sitting_down'
  | 'sitting_idle'
  | 'standing_up'
  | 'pointing'
  | 'picking_book'
  | 'handover_book';

export interface LiveStudentActor {
  studentDbId: number;
  studentCode: string;
  displayName: string;
  avatarColor: string;
  floorNumber: 1 | 2;
  position: Vector3Data;
  yaw: number;
  seatId?: number | null;
  seatCode?: string | null;
  carriedCount?: number;
  animState: CharacterAnimState;
}

export type ElevatorStatus =
  | 'IDLE'
  | 'DOORS_OPENING'
  | 'DOORS_OPEN'
  | 'DOORS_CLOSING'
  | 'MOVING_UP'
  | 'MOVING_DOWN'
  | 'ARRIVING'
  | 'ERROR';

export interface ElevatorState {
  currentFloor: 1 | 2;
  targetFloor: 1 | 2;
  status: ElevatorStatus;
  doorState: 'open' | 'opening' | 'closing' | 'closed';
  doorOpenProgress: number;
  isMoving: boolean;
  activeStudentId: number | null;
  cabinY: number;
  errorMessage?: string | null;
}

export type EmailDeliveryStatus =
  | 'PENDING'
  | 'SENT'
  | 'FAILED'
  | 'NOT_CONFIGURED';

export interface EmailNotificationRecord {
  id: number;
  studentId: number;
  receiptNumber: string;
  recipientEmail: string;
  subject: string;
  status: EmailDeliveryStatus;
  errorMessage?: string | null;
  idempotencyKey: string;
  retryCount: number;
  sentAt?: string | null;
  createdAt: string;
}

export interface LibrarySettings {
  libraryName: string;
  contactEmail: string;
  contactPhone: string;
  campusAddress: string;
  returnDeskLocation: string;
  latePolicySummary: string;
}

export interface BorrowRecord {
  id?: number;
  recordId: string;
  bookId: string;
  copyCode?: string;
  studentId: string;
  studentName: string;
  studentUsn?: string;
  bookTitle: string;
  bookAuthor?: string;
  issueDate: string;
  dueDate: string;
  returnDate?: string;
  renewCount: number;
  rentalFee: number;
  lateFine: number;
  damageFee: number;
  totalPaid: number;
  paymentMethod?: PaymentMethod | string;
  paymentStatus?: string;
  receiptNumber?: string;
  conditionStatus?: 'GOOD' | 'DAMAGED' | 'LOST';
  status: 'active' | 'returned' | 'overdue' | 'damaged' | 'lost';
  fineAmount: number;
}

export interface Reservation {
  reservationId: string;
  bookId: string;
  bookTitle: string;
  studentId: string;
  studentName: string;
  requestedAt: string;
  expiresAt: string;
  status: 'pending' | 'ready' | 'fulfilled' | 'cancelled';
}

export interface FineRecord {
  fineId: string;
  studentId: string;
  studentName: string;
  recordId: string;
  bookTitle: string;
  amount: number;
  reason: string;
  status: 'unpaid' | 'paid';
  createdAt: string;
}

export interface SearchHistoryEntry {
  searchId: string;
  query: string;
  matchedBookId?: string;
  matchedTitle?: string;
  studentId?: string;
  timestamp: string;
}

export interface ActivityLogEntry {
  id: number;
  actorType: 'student' | 'admin' | 'system';
  actorId: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface LibraryLayoutConfig {
  layoutId: string;
  name: string;
  buildingWidth: number;
  buildingDepth: number;
  floorHeight: number;
  updatedAt: string;
  published: boolean;
  floors: FloorConfig[];
  zones: LibraryZone[];
  bookshelves: BookshelfData[];
  furniture: FurnitureItem[];
}

export interface CategoryRecord {
  categoryId: string;
  name: string;
  color: string;
}

export interface DepartmentRecord {
  departmentId: string;
  name: string;
  code: string;
}

export type CameraMode = 'third-person' | 'first-person' | 'orbit';

export type AppView = 'landing' | 'library3d' | 'student' | 'admin';
