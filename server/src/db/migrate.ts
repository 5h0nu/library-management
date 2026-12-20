import { fileURLToPath } from 'node:url';
import type { RowDataPacket } from 'mysql2/promise';
import { dbConfig, ensureDatabaseExists, pool } from './pool.js';

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_code VARCHAR(32) NOT NULL UNIQUE,
    usn VARCHAR(32) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    department VARCHAR(100) NOT NULL,
    branch VARCHAR(40) NOT NULL,
    semester INT NOT NULL DEFAULT 1,
    profile_image VARCHAR(500) DEFAULT '',
    avatar_color VARCHAR(24) DEFAULT '#06b6d4',
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    favorite_books_json LONGTEXT DEFAULT NULL,
    recent_books_json LONGTEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_students_usn (usn),
    INDEX idx_students_branch_sem (branch, semester)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_code VARCHAR(32) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    title VARCHAR(120) NOT NULL DEFAULT 'Librarian',
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    department_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL UNIQUE,
    branch_code VARCHAR(24) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS floors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    floor_number INT NOT NULL UNIQUE,
    floor_name VARCHAR(160) NOT NULL,
    height_y DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    status ENUM('active', 'maintenance') NOT NULL DEFAULT 'active'
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS library_zones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    zone_code VARCHAR(64) NOT NULL UNIQUE,
    floor_id INT NOT NULL,
    name VARCHAR(140) NOT NULL,
    short_code VARCHAR(24) NOT NULL,
    description TEXT,
    color VARCHAR(24) NOT NULL DEFAULT '#38bdf8',
    min_x DECIMAL(8,2) NOT NULL,
    max_x DECIMAL(8,2) NOT NULL,
    min_z DECIMAL(8,2) NOT NULL,
    max_z DECIMAL(8,2) NOT NULL,
    center_x DECIMAL(8,2) NOT NULL,
    center_z DECIMAL(8,2) NOT NULL,
    CONSTRAINT fk_zone_floor FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE,
    INDEX idx_zones_floor (floor_id)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS seats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seat_code VARCHAR(32) NOT NULL UNIQUE,
    floor_id INT NOT NULL,
    zone_id INT NOT NULL,
    table_code VARCHAR(64) NOT NULL,
    seat_type ENUM('reading', 'quiet_cubicle', 'group_study', 'computer_desk') NOT NULL DEFAULT 'reading',
    position_x DECIMAL(8,2) NOT NULL,
    position_y DECIMAL(8,2) NOT NULL,
    position_z DECIMAL(8,2) NOT NULL,
    facing_yaw DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
    status ENUM('available', 'occupied', 'reserved', 'maintenance') NOT NULL DEFAULT 'available',
    CONSTRAINT fk_seat_floor FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE,
    CONSTRAINT fk_seat_zone FOREIGN KEY (zone_id) REFERENCES library_zones(id) ON DELETE CASCADE,
    INDEX idx_seats_floor_status (floor_id, status),
    INDEX idx_seats_code (seat_code)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS library_visits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    entry_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    exit_time TIMESTAMP NULL DEFAULT NULL,
    visit_status ENUM('active', 'checked_out') NOT NULL DEFAULT 'active',
    is_seated TINYINT(1) NOT NULL DEFAULT 0,
    CONSTRAINT fk_visit_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    INDEX idx_visits_student_status (student_id, visit_status),
    INDEX idx_visits_entry (entry_time)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS seat_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    visit_id INT NOT NULL,
    student_id INT NOT NULL,
    seat_id INT NOT NULL,
    booking_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    release_time TIMESTAMP NULL DEFAULT NULL,
    status ENUM('active', 'released', 'cancelled') NOT NULL DEFAULT 'active',
    CONSTRAINT fk_booking_visit FOREIGN KEY (visit_id) REFERENCES library_visits(id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_seat FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
    INDEX idx_booking_seat_status (seat_id, status),
    INDEX idx_booking_visit_status (visit_id, status)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS book_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(24) NOT NULL DEFAULT '#06b6d4'
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    book_code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(200) NOT NULL,
    isbn VARCHAR(32) NOT NULL,
    publisher VARCHAR(160) DEFAULT '',
    pub_year INT NOT NULL DEFAULT 2024,
    category_id INT NOT NULL,
    department VARCHAR(120) NOT NULL,
    description TEXT,
    cover_url LONGTEXT,
    cover_color VARCHAR(24) DEFAULT '#0284c7',
    total_copies INT NOT NULL DEFAULT 1,
    available_copies INT NOT NULL DEFAULT 1,
    search_count INT NOT NULL DEFAULT 0,
    borrow_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_book_category FOREIGN KEY (category_id) REFERENCES book_categories(id),
    INDEX idx_books_title (title),
    INDEX idx_books_isbn (isbn),
    INDEX idx_books_dept (department)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS bookshelves (
    id INT AUTO_INCREMENT PRIMARY KEY,
    shelf_code VARCHAR(32) NOT NULL UNIQUE,
    floor_id INT NOT NULL,
    zone_id INT NOT NULL,
    label VARCHAR(160) NOT NULL,
    category VARCHAR(100) NOT NULL,
    department VARCHAR(120) NOT NULL,
    position_x DECIMAL(8,2) NOT NULL,
    position_y DECIMAL(8,2) NOT NULL,
    position_z DECIMAL(8,2) NOT NULL,
    rotation_y DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
    levels INT NOT NULL DEFAULT 4,
    racks_per_level INT NOT NULL DEFAULT 3,
    width DECIMAL(6,2) NOT NULL DEFAULT 3.20,
    height DECIMAL(6,2) NOT NULL DEFAULT 2.30,
    depth DECIMAL(6,2) NOT NULL DEFAULT 0.72,
    accent_color VARCHAR(24) NOT NULL DEFAULT '#06b6d4',
    CONSTRAINT fk_shelf_floor FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE,
    CONSTRAINT fk_shelf_zone FOREIGN KEY (zone_id) REFERENCES library_zones(id) ON DELETE CASCADE,
    INDEX idx_shelf_floor (floor_id)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS book_locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    book_id INT NOT NULL UNIQUE,
    bookshelf_id INT NOT NULL,
    rack_number VARCHAR(16) NOT NULL,
    shelf_level INT NOT NULL DEFAULT 1,
    position_number INT NOT NULL DEFAULT 1,
    world_x DECIMAL(8,2) NOT NULL,
    world_y DECIMAL(8,2) NOT NULL,
    world_z DECIMAL(8,2) NOT NULL,
    CONSTRAINT fk_loc_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    CONSTRAINT fk_loc_shelf FOREIGN KEY (bookshelf_id) REFERENCES bookshelves(id) ON DELETE CASCADE,
    INDEX idx_loc_shelf (bookshelf_id)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS borrow_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    record_code VARCHAR(32) NOT NULL UNIQUE,
    book_id INT NOT NULL,
    student_id INT NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    return_date DATE NULL DEFAULT NULL,
    renew_count INT NOT NULL DEFAULT 0,
    status ENUM('active', 'returned', 'overdue') NOT NULL DEFAULT 'active',
    fine_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    CONSTRAINT fk_borrow_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    CONSTRAINT fk_borrow_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    INDEX idx_borrow_student_status (student_id, status)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reservation_code VARCHAR(32) NOT NULL UNIQUE,
    book_id INT NOT NULL,
    student_id INT NOT NULL,
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    status ENUM('pending', 'ready', 'fulfilled', 'cancelled') NOT NULL DEFAULT 'pending',
    CONSTRAINT fk_res_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    CONSTRAINT fk_res_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    INDEX idx_res_student (student_id)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS fines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fine_code VARCHAR(32) NOT NULL UNIQUE,
    student_id INT NOT NULL,
    borrow_record_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status ENUM('unpaid', 'paid') NOT NULL DEFAULT 'unpaid',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fine_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_fine_borrow FOREIGN KEY (borrow_record_id) REFERENCES borrow_records(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS library_layout (
    id INT AUTO_INCREMENT PRIMARY KEY,
    layout_code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    building_width DECIMAL(8,2) NOT NULL DEFAULT 44.00,
    building_depth DECIMAL(8,2) NOT NULL DEFAULT 34.00,
    floor_height DECIMAL(8,2) NOT NULL DEFAULT 5.60,
    furniture_json LONGTEXT NOT NULL,
    published TINYINT(1) NOT NULL DEFAULT 1,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS elevator_state (
    id INT PRIMARY KEY,
    current_floor INT NOT NULL DEFAULT 1,
    target_floor INT NOT NULL DEFAULT 1,
    status VARCHAR(24) NOT NULL DEFAULT 'IDLE',
    door_state ENUM('open', 'opening', 'closing', 'closed') NOT NULL DEFAULT 'open',
    door_open_progress DECIMAL(4,3) NOT NULL DEFAULT 1.000,
    cabin_y DECIMAL(6,3) NOT NULL DEFAULT 0.000,
    is_moving TINYINT(1) NOT NULL DEFAULT 0,
    active_student_id INT NULL DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    actor_type ENUM('student', 'admin', 'system') NOT NULL DEFAULT 'system',
    actor_id VARCHAR(64) NOT NULL,
    action VARCHAR(80) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_activity_created (created_at)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS search_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    search_code VARCHAR(40) NOT NULL UNIQUE,
    query_text VARCHAR(255) NOT NULL,
    matched_book_id INT NULL DEFAULT NULL,
    student_id INT NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_search_student (student_id)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS book_copies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    book_id INT NOT NULL,
    copy_code VARCHAR(48) NOT NULL UNIQUE,
    shelf_location_id INT NULL DEFAULT NULL,
    status ENUM('AVAILABLE', 'HELD_BY_STUDENT', 'BORROWED', 'RETURNED', 'OVERDUE', 'DAMAGED', 'LOST') NOT NULL DEFAULT 'AVAILABLE',
    condition_notes VARCHAR(255) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_copy_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    CONSTRAINT fk_copy_loc FOREIGN KEY (shelf_location_id) REFERENCES book_locations(id) ON DELETE SET NULL,
    INDEX idx_copy_book_status (book_id, status)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS student_book_holds (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    visit_id INT NOT NULL,
    book_copy_id INT NOT NULL,
    held_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    released_at TIMESTAMP NULL DEFAULT NULL,
    status ENUM('ACTIVE', 'CONVERTED', 'RELEASED') NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT fk_hold_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_hold_visit FOREIGN KEY (visit_id) REFERENCES library_visits(id) ON DELETE CASCADE,
    CONSTRAINT fk_hold_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id) ON DELETE CASCADE,
    INDEX idx_hold_student_status (student_id, status),
    INDEX idx_hold_copy_status (book_copy_id, status)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    borrow_record_id INT NULL DEFAULT NULL,
    payment_type ENUM('RENTAL', 'LATE_FINE', 'DAMAGE_FEE') NOT NULL,
    payment_method ENUM('CASH', 'ONLINE_DEMO') NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    transaction_id VARCHAR(80) NOT NULL UNIQUE,
    idempotency_key VARCHAR(100) NULL DEFAULT NULL UNIQUE,
    payment_status ENUM('PENDING', 'PAID', 'FAILED') NOT NULL DEFAULT 'PAID',
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    payment_metadata LONGTEXT DEFAULT NULL,
    CONSTRAINT fk_pay_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_pay_borrow FOREIGN KEY (borrow_record_id) REFERENCES borrow_records(id) ON DELETE SET NULL,
    INDEX idx_pay_student (student_id),
    INDEX idx_pay_type_method (payment_type, payment_method)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS book_return_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    borrow_record_id INT NOT NULL UNIQUE,
    student_id INT NOT NULL,
    book_copy_id INT NULL DEFAULT NULL,
    return_date DATE NOT NULL,
    condition_status ENUM('GOOD', 'DAMAGED', 'LOST') NOT NULL DEFAULT 'GOOD',
    late_days INT NOT NULL DEFAULT 0,
    late_fine DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    damage_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    payment_id INT NULL DEFAULT NULL,
    return_status ENUM('COMPLETED', 'PENDING_INSPECTION') NOT NULL DEFAULT 'COMPLETED',
    reshelved TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ret_borrow FOREIGN KEY (borrow_record_id) REFERENCES borrow_records(id) ON DELETE CASCADE,
    CONSTRAINT fk_ret_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_ret_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id) ON DELETE SET NULL,
    CONSTRAINT fk_ret_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS library_activity_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NULL DEFAULT NULL,
    visit_id INT NULL DEFAULT NULL,
    activity_type VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_hist_student (student_id),
    INDEX idx_hist_created (created_at)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS email_notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    receipt_number VARCHAR(64) NOT NULL,
    recipient_email VARCHAR(190) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    status ENUM('PENDING', 'SENT', 'FAILED', 'NOT_CONFIGURED') NOT NULL DEFAULT 'PENDING',
    error_message TEXT NULL DEFAULT NULL,
    idempotency_key VARCHAR(120) NOT NULL UNIQUE,
    payload_json LONGTEXT NOT NULL,
    retry_count INT NOT NULL DEFAULT 0,
    sent_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_email_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    INDEX idx_email_receipt (receipt_number),
    INDEX idx_email_student_status (student_id, status)
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS library_settings (
    id INT PRIMARY KEY,
    library_name VARCHAR(160) NOT NULL DEFAULT 'LIBRAVERSE Smart College Library',
    contact_email VARCHAR(190) NOT NULL DEFAULT 'library@libraverse.edu',
    contact_phone VARCHAR(64) NOT NULL DEFAULT '+91-80-4092-1100',
    campus_address VARCHAR(255) NOT NULL DEFAULT 'Central Knowledge Block, Main University Campus',
    return_desk_location VARCHAR(160) NOT NULL DEFAULT 'Ground Floor (Floor 1) — East Atrium Book Return Counter',
    late_policy_summary VARCHAR(255) NOT NULL DEFAULT 'Late fee applies per overdue day as per book tariff (default ₹5/day).',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,
];

async function addColumnIfMissing(
  table: string,
  column: string,
  definitionSql: string
): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbConfig.database, table, column]
  );
  if (Number(rows[0]?.cnt ?? 0) === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definitionSql}`);
  }
}

export async function runMigrations(): Promise<void> {
  // Fast-path check (1 RTT via pool): if DB + latest tables/columns already exist, skip DDL and extra TLS connection
  try {
    const [markerRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ?
         AND (
           (TABLE_NAME = 'departments' AND COLUMN_NAME = 'branch_code') OR
           (TABLE_NAME = 'email_notifications' AND COLUMN_NAME = 'idempotency_key') OR
           (TABLE_NAME = 'library_settings' AND COLUMN_NAME = 'return_desk_location') OR
           (TABLE_NAME = 'borrow_records' AND COLUMN_NAME = 'condition_status') OR
           (TABLE_NAME = 'elevator_state' AND COLUMN_NAME = 'cabin_y') OR
           (TABLE_NAME = 'library_visits' AND COLUMN_NAME = 'is_seated') OR
           (TABLE_NAME = 'books' AND COLUMN_NAME = 'late_fee_per_day')
         )`,
      [dbConfig.database]
    );
    if (Number(markerRows[0]?.cnt ?? 0) >= 7) {
      return;
    }
  } catch {
    // Database may not exist yet; fall through to ensureDatabaseExists()
  }

  await ensureDatabaseExists();

  for (const sql of SCHEMA_STATEMENTS) {
    await pool.query(sql);
  }

  // Upgrade existing books & borrow_records columns idempotently
  await addColumnIfMissing('books', 'rental_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 20.00');
  await addColumnIfMissing('books', 'borrow_days', 'INT NOT NULL DEFAULT 7');
  await addColumnIfMissing('books', 'late_fee_per_day', 'DECIMAL(10,2) NOT NULL DEFAULT 5.00');

  await addColumnIfMissing('borrow_records', 'visit_id', 'INT NULL DEFAULT NULL');
  await addColumnIfMissing('borrow_records', 'book_copy_id', 'INT NULL DEFAULT NULL');
  await addColumnIfMissing('borrow_records', 'borrowed_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP');
  await addColumnIfMissing('borrow_records', 'returned_at', 'TIMESTAMP NULL DEFAULT NULL');
  await addColumnIfMissing('borrow_records', 'rental_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await addColumnIfMissing('borrow_records', 'late_fine', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await addColumnIfMissing('borrow_records', 'damage_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await addColumnIfMissing('borrow_records', 'total_paid', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await addColumnIfMissing('borrow_records', 'receipt_number', 'VARCHAR(64) NULL DEFAULT NULL');
  await addColumnIfMissing('borrow_records', 'payment_status', "VARCHAR(24) NOT NULL DEFAULT 'PAID'");
  await addColumnIfMissing('borrow_records', 'payment_method', "VARCHAR(24) NOT NULL DEFAULT 'CASH'");
  await addColumnIfMissing('borrow_records', 'condition_status', "VARCHAR(24) NOT NULL DEFAULT 'GOOD'");

  await addColumnIfMissing('library_visits', 'is_seated', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('elevator_state', 'status', "VARCHAR(24) NOT NULL DEFAULT 'IDLE'");
  await addColumnIfMissing('elevator_state', 'door_open_progress', 'DECIMAL(4,3) NOT NULL DEFAULT 1.000');
  await addColumnIfMissing('elevator_state', 'cabin_y', 'DECIMAL(6,3) NOT NULL DEFAULT 0.000');

  await pool.query(
    `INSERT IGNORE INTO library_settings (id, library_name, contact_email, contact_phone, campus_address, return_desk_location, late_policy_summary)
     VALUES (1, 'LIBRAVERSE Smart College Library', 'library@libraverse.edu', '+91-80-4092-1100', 'Central Knowledge Block, Main University Campus', 'Ground Floor (Floor 1) — East Atrium Book Return Counter', 'Late fee applies per overdue day as per book tariff (default ₹5/day).')`
  );

  await pool.query(
    `ALTER TABLE borrow_records MODIFY COLUMN status ENUM('active','returned','overdue','damaged','lost') NOT NULL DEFAULT 'active'`
  );
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  runMigrations()
    .then(() => {
      console.log('LIBRAVERSE MySQL migrations completed (18 tables ready).');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
