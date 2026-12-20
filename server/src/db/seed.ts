import { fileURLToPath } from 'node:url';
import type { RowDataPacket } from 'mysql2/promise';
import {
  SEED_ADMINS,
  SEED_BOOKS,
  SEED_BOOKSHELVES,
  SEED_BORROW_RECORDS,
  SEED_CATEGORIES,
  SEED_DEPARTMENTS,
  SEED_FINES,
  SEED_FLOORS,
  SEED_FURNITURE,
  SEED_LAYOUT,
  SEED_RESERVATIONS,
  SEED_SEARCH_HISTORY,
  SEED_SEATS,
  SEED_STUDENTS,
  SEED_ZONES,
} from '../../../src/data/seedLibrary.js';
import { hashPassword } from '../utils/auth.js';
import { runMigrations } from './migrate.js';
import { pool } from './pool.js';

export async function ensureSeeded(force = false): Promise<void> {
  await runMigrations();

  const [floorRows] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM floors'
  );
  if (!force && Number(floorRows[0]?.cnt ?? 0) > 0) {
    await ensureBookCopiesAndPricingBackfilled();
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (force) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const tables = [
        'email_notifications',
        'library_activity_history',
        'book_return_records',
        'payments',
        'student_book_holds',
        'book_copies',
        'activity_logs',
        'search_history',
        'seat_bookings',
        'library_visits',
        'fines',
        'reservations',
        'borrow_records',
        'book_locations',
        'books',
        'book_categories',
        'departments',
        'bookshelves',
        'seats',
        'library_zones',
        'floors',
        'students',
        'admins',
        'library_layout',
        'elevator_state',
      ];
      for (const t of tables) {
        await conn.query(`TRUNCATE TABLE \`${t}\``);
      }
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    // 1. Floors
    const floorIdMap = new Map<number, number>();
    for (const f of SEED_FLOORS) {
      const [res] = await conn.query(
        'INSERT INTO floors (floor_number, floor_name, height_y, status) VALUES (?, ?, ?, ?)',
        [f.floorNumber, f.floorName, f.heightY, f.status]
      );
      floorIdMap.set(f.floorNumber, (res as { insertId: number }).insertId);
    }

    // 2. Zones
    const zoneIdMap = new Map<string, number>();
    for (const z of SEED_ZONES) {
      const floorId = floorIdMap.get(z.floorNumber) ?? 1;
      const [res] = await conn.query(
        `INSERT INTO library_zones
         (zone_code, floor_id, name, short_code, description, color, min_x, max_x, min_z, max_z, center_x, center_z)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          z.zoneId,
          floorId,
          z.name,
          z.shortCode,
          z.description,
          z.color,
          z.bounds.minX,
          z.bounds.maxX,
          z.bounds.minZ,
          z.bounds.maxZ,
          z.center.x,
          z.center.z,
        ]
      );
      zoneIdMap.set(z.zoneId, (res as { insertId: number }).insertId);
    }

    // 3. Seats (86 seats across Floor 1 & Floor 2)
    const seatIdMap = new Map<string, number>();
    for (const s of SEED_SEATS) {
      const floorId = floorIdMap.get(s.floorNumber) ?? 1;
      const zoneId = zoneIdMap.get(s.zoneId) ?? 1;
      // Mark one quiet cubicle in maintenance so all seat states are testable
      const seatStatus = s.seatCode === 'F2-B12' ? 'maintenance' : 'available';
      const [res] = await conn.query(
        `INSERT INTO seats
         (seat_code, floor_id, zone_id, table_code, seat_type, position_x, position_y, position_z, facing_yaw, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.seatCode,
          floorId,
          zoneId,
          s.tableCode,
          s.seatType,
          s.position.x,
          s.position.y,
          s.position.z,
          s.facingYaw,
          seatStatus,
        ]
      );
      seatIdMap.set(s.seatCode, (res as { insertId: number }).insertId);
    }

    // 4. Bookshelves
    const shelfIdMap = new Map<string, number>();
    for (const sh of SEED_BOOKSHELVES) {
      const floorId = floorIdMap.get(sh.floorNumber) ?? 1;
      const zoneId = zoneIdMap.get(sh.zoneId) ?? 1;
      const [res] = await conn.query(
        `INSERT INTO bookshelves
         (shelf_code, floor_id, zone_id, label, category, department, position_x, position_y, position_z, rotation_y, levels, racks_per_level, width, height, depth, accent_color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sh.shelfId,
          floorId,
          zoneId,
          sh.label,
          sh.category,
          sh.department,
          sh.position.x,
          sh.position.y,
          sh.position.z,
          sh.rotationY,
          sh.levels,
          sh.racksPerLevel,
          sh.width,
          sh.height,
          sh.depth,
          sh.accentColor,
        ]
      );
      shelfIdMap.set(sh.shelfId, (res as { insertId: number }).insertId);
    }

    // 5. Categories
    const categoryIdMap = new Map<string, number>();
    for (const c of SEED_CATEGORIES) {
      const [res] = await conn.query(
        'INSERT INTO book_categories (category_code, name, color) VALUES (?, ?, ?)',
        [c.categoryId, c.name, c.color]
      );
      categoryIdMap.set(c.name, (res as { insertId: number }).insertId);
    }

    // 5b. Departments / Branches
    for (const d of SEED_DEPARTMENTS) {
      await conn.query(
        'INSERT IGNORE INTO departments (department_code, name, branch_code) VALUES (?, ?, ?)',
        [d.departmentId, d.name, d.code]
      );
    }

    // 6. Books & Book Locations
    const bookIdMap = new Map<string, number>();
    for (const b of SEED_BOOKS) {
      const catId = categoryIdMap.get(b.category) ?? 1;
      const [res] = await conn.query(
        `INSERT INTO books
         (book_code, title, author, isbn, publisher, pub_year, category_id, department, description, cover_url, cover_color, total_copies, available_copies, rental_fee, borrow_days, late_fee_per_day, search_count, borrow_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          b.bookId,
          b.title,
          b.author,
          b.isbn,
          b.publisher,
          b.year,
          catId,
          b.department,
          b.description,
          b.coverUrl,
          b.coverColor,
          b.totalCopies,
          b.availableCopies,
          b.rentalFee,
          b.borrowDays,
          b.lateFeePerDay,
          b.searchCount,
          b.borrowCount,
        ]
      );
      const bookDbId = (res as { insertId: number }).insertId;
      bookIdMap.set(b.bookId, bookDbId);

      const shelfDbId = shelfIdMap.get(b.shelfId) ?? 1;
      const [locRes] = await conn.query(
        `INSERT INTO book_locations
         (book_id, bookshelf_id, rack_number, shelf_level, position_number, world_x, world_y, world_z)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          bookDbId,
          shelfDbId,
          b.rackId,
          b.level,
          b.position,
          b.worldPosition.x,
          b.worldPosition.y,
          b.worldPosition.z,
        ]
      );
      const locId = (locRes as { insertId: number }).insertId;

      for (let c = 1; c <= b.totalCopies; c++) {
        const copyCode = `${b.bookId}-C${String(c).padStart(2, '0')}`;
        const copyStatus = c <= b.availableCopies ? 'AVAILABLE' : 'BORROWED';
        await conn.query(
          `INSERT INTO book_copies (book_id, copy_code, shelf_location_id, status)
           VALUES (?, ?, ?, ?)`,
          [bookDbId, copyCode, locId, copyStatus]
        );
      }
    }

    // 7. Students
    const studentIdMap = new Map<string, number>();
    for (const st of SEED_STUDENTS) {
      const [res] = await conn.query(
        `INSERT INTO students
         (student_code, usn, full_name, email, department, branch, semester, profile_image, avatar_color, status, favorite_books_json, recent_books_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          st.studentId,
          st.usn,
          st.name,
          st.email,
          st.department,
          st.branch,
          st.semester,
          st.profileImage ?? '',
          st.avatarColor,
          st.status ?? 'active',
          JSON.stringify(st.favoriteBookIds),
          JSON.stringify(st.recentlyViewedIds),
        ]
      );
      studentIdMap.set(st.studentId, (res as { insertId: number }).insertId);
    }

    // 8. Admins
    const defaultAdminHash = hashPassword('libraverse123');
    for (const adm of SEED_ADMINS) {
      await conn.query(
        'INSERT INTO admins (admin_code, email, full_name, title, password_hash) VALUES (?, ?, ?, ?, ?)',
        [adm.adminId, adm.email, adm.name, adm.title, defaultAdminHash]
      );
    }

    // 9. Borrow Records & Fines
    const borrowIdMap = new Map<string, number>();
    for (const br of SEED_BORROW_RECORDS) {
      const bookDbId = bookIdMap.get(br.bookId);
      const stuDbId = studentIdMap.get(br.studentId);
      if (!bookDbId || !stuDbId) continue;
      const [copyRows] = await conn.query<RowDataPacket[]>(
        'SELECT id FROM book_copies WHERE book_id = ? ORDER BY id ASC LIMIT 1',
        [bookDbId]
      );
      const copyDbId = copyRows[0]?.id ? Number(copyRows[0].id) : null;
      const [res] = await conn.query(
        `INSERT INTO borrow_records
         (record_code, book_id, book_copy_id, student_id, issue_date, due_date, return_date, renew_count, rental_fee, late_fine, damage_fee, total_paid, receipt_number, payment_status, payment_method, status, fine_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          br.recordId,
          bookDbId,
          copyDbId,
          stuDbId,
          br.issueDate,
          br.dueDate,
          br.returnDate ?? null,
          br.renewCount,
          br.rentalFee ?? 20,
          br.lateFine ?? br.fineAmount ?? 0,
          br.damageFee ?? 0,
          br.totalPaid ?? br.rentalFee ?? 20,
          br.receiptNumber ?? `RCP-2026-${br.recordId}`,
          br.paymentStatus ?? 'PAID',
          br.paymentMethod ?? 'CASH',
          br.status,
          br.fineAmount,
        ]
      );
      const brDbId = (res as { insertId: number }).insertId;
      borrowIdMap.set(br.recordId, brDbId);

      await conn.query(
        `INSERT INTO payments (student_id, borrow_record_id, payment_type, payment_method, amount, transaction_id, idempotency_key, payment_status)
         VALUES (?, ?, 'RENTAL', ?, ?, ?, ?, 'PAID')`,
        [
          stuDbId,
          brDbId,
          br.paymentMethod === 'ONLINE_DEMO' ? 'ONLINE_DEMO' : 'CASH',
          br.rentalFee ?? 20,
          `TXN-SEED-${br.recordId}`,
          `seed-${br.recordId}`,
        ]
      );
    }

    for (const f of SEED_FINES) {
      const stuDbId = studentIdMap.get(f.studentId);
      const brDbId = borrowIdMap.get(f.recordId);
      if (!stuDbId || !brDbId) continue;
      await conn.query(
        'INSERT INTO fines (fine_code, student_id, borrow_record_id, amount, reason, status) VALUES (?, ?, ?, ?, ?, ?)',
        [f.fineId, stuDbId, brDbId, f.amount, f.reason, f.status]
      );
    }

    for (const r of SEED_RESERVATIONS) {
      const bookDbId = bookIdMap.get(r.bookId);
      const stuDbId = studentIdMap.get(r.studentId);
      if (!bookDbId || !stuDbId) continue;
      await conn.query(
        'INSERT INTO reservations (reservation_code, book_id, student_id, expires_at, status) VALUES (?, ?, ?, ?, ?)',
        [
          r.reservationId,
          bookDbId,
          stuDbId,
          r.expiresAt.slice(0, 19).replace('T', ' '),
          r.status,
        ]
      );
    }

    // 10. Library Layout & Elevator State
    await conn.query(
      `INSERT INTO library_layout (layout_code, name, building_width, building_depth, floor_height, furniture_json, published)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        SEED_LAYOUT.layoutId,
        SEED_LAYOUT.name,
        SEED_LAYOUT.buildingWidth,
        SEED_LAYOUT.buildingDepth,
        SEED_LAYOUT.floorHeight,
        JSON.stringify(SEED_FURNITURE),
      ]
    );

    await conn.query(
      `INSERT INTO elevator_state (id, current_floor, target_floor, status, door_state, door_open_progress, cabin_y, is_moving, active_student_id)
       VALUES (1, 1, 1, 'IDLE', 'open', 1.000, 0.000, 0, NULL)`
    );

    // 11. Pre-seed 2 active student visits & seat bookings so Floor 1 & Floor 2 feel alive
    const activeSeedVisits: Array<{ studentCode: string; seatCode: string }> = [
      { studentCode: 'STU002', seatCode: 'F2-A04' },
      { studentCode: 'STU005', seatCode: 'F1-B02' },
    ];
    for (const av of activeSeedVisits) {
      const stuDbId = studentIdMap.get(av.studentCode);
      const seatDbId = seatIdMap.get(av.seatCode);
      if (!stuDbId || !seatDbId) continue;
      const [visitRes] = await conn.query(
        `INSERT INTO library_visits (student_id, visit_status, is_seated) VALUES (?, 'active', 1)`,
        [stuDbId]
      );
      const visitId = (visitRes as { insertId: number }).insertId;
      await conn.query(
        `INSERT INTO seat_bookings (visit_id, student_id, seat_id, status) VALUES (?, ?, ?, 'active')`,
        [visitId, stuDbId, seatDbId]
      );
      await conn.query(`UPDATE seats SET status = 'occupied' WHERE id = ?`, [
        seatDbId,
      ]);
    }

    // 12. Search History & Activity Logs
    for (const sh of SEED_SEARCH_HISTORY) {
      const bookDbId = sh.matchedBookId ? bookIdMap.get(sh.matchedBookId) : null;
      const stuDbId = sh.studentId ? studentIdMap.get(sh.studentId) : null;
      await conn.query(
        'INSERT INTO search_history (search_code, query_text, matched_book_id, student_id) VALUES (?, ?, ?, ?)',
        [sh.searchId, sh.query, bookDbId ?? null, stuDbId ?? null]
      );
    }

    await conn.query(
      `INSERT INTO activity_logs (actor_type, actor_id, action, details)
       VALUES ('system', 'SEED', 'INIT_DATABASE', 'Seeded two-floor LIBRAVERSE MySQL database with 86 seats and 40 books.')`
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function ensureBookCopiesAndPricingBackfilled(): Promise<void> {
  // Ensure departments (including AIML) are seeded even on already-populated DBs
  const [deptCountRows] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM departments'
  );
  if (Number(deptCountRows[0]?.cnt ?? 0) < SEED_DEPARTMENTS.length) {
    const placeholders = SEED_DEPARTMENTS.map(() => '(?, ?, ?)').join(', ');
    const values = SEED_DEPARTMENTS.flatMap((d) => [d.departmentId, d.name, d.code]);
    await pool.query(
      `INSERT IGNORE INTO departments (department_code, name, branch_code) VALUES ${placeholders}`,
      values
    );
  }

  // Fast skip when cloud DB already has all book_copies and all seats (avoids 130+ remote RTTs on cold start)
  const [[copyCountRows], [seatCountRows]] = await Promise.all([
    pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM book_copies'),
    pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM seats'),
  ]);
  const hasCopies = Number(copyCountRows[0]?.cnt ?? 0) > 0;
  const hasAllSeats = Number(seatCountRows[0]?.cnt ?? 0) >= SEED_SEATS.length;
  if (hasCopies && hasAllSeats) {
    return;
  }

  // Backfill rental pricing & physical book_copies for upgraded existing databases
  for (const b of SEED_BOOKS) {
    await pool.query(
      `UPDATE books SET rental_fee = ?, borrow_days = ?, late_fee_per_day = ?
       WHERE book_code = ? AND rental_fee = 20.00 AND ? != 20`,
      [b.rentalFee, b.borrowDays, b.lateFeePerDay, b.bookId, b.rentalFee]
    );
  }

  if (!hasCopies) {
    const [booksRows] = await pool.query<RowDataPacket[]>(
      `SELECT b.id, b.book_code, b.total_copies, b.available_copies, bl.id AS loc_id
       FROM books b
       LEFT JOIN book_locations bl ON bl.book_id = b.id`
    );
    for (const bk of booksRows) {
      const total = Number(bk.total_copies || 1);
      const avail = Number(bk.available_copies || 0);
      for (let c = 1; c <= total; c++) {
        const copyCode = `${bk.book_code}-C${String(c).padStart(2, '0')}`;
        const status = c <= avail ? 'AVAILABLE' : 'BORROWED';
        await pool.query(
          `INSERT IGNORE INTO book_copies (book_id, copy_code, shelf_location_id, status)
           VALUES (?, ?, ?, ?)`,
          [bk.id, copyCode, bk.loc_id ?? null, status]
        );
      }
    }

    // Link existing borrow_records to copies and backfill rental_fee
    const [brRows] = await pool.query<RowDataPacket[]>(
      `SELECT br.id, br.record_code, br.student_id, br.book_id, b.rental_fee
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       WHERE br.book_copy_id IS NULL`
    );
    for (const br of brRows) {
      const [cRows] = await pool.query<RowDataPacket[]>(
        'SELECT id FROM book_copies WHERE book_id = ? ORDER BY id ASC LIMIT 1',
        [br.book_id]
      );
      await pool.query(
        `UPDATE borrow_records
         SET book_copy_id = ?, rental_fee = ?, total_paid = ?, receipt_number = COALESCE(receipt_number, ?)
         WHERE id = ?`,
        [
          cRows[0]?.id ?? null,
          br.rental_fee,
          br.rental_fee,
          `RCP-2026-${br.record_code}`,
          br.id,
        ]
      );
      await pool.query(
        `INSERT IGNORE INTO payments (student_id, borrow_record_id, payment_type, payment_method, amount, transaction_id, idempotency_key, payment_status)
         VALUES (?, ?, 'RENTAL', 'CASH', ?, ?, ?, 'PAID')`,
        [
          br.student_id,
          br.id,
          br.rental_fee,
          `TXN-BACKFILL-${br.record_code}`,
          `backfill-${br.record_code}`,
        ]
      );
    }
  }

  // Ensure any new SEED_FURNITURE items & SEED_SEATS (e.g. duo/solo desks) exist in DB
  const [layoutRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, furniture_json FROM library_layout ORDER BY id DESC LIMIT 1'
  );
  if (layoutRows[0]) {
    const furn = JSON.parse(String(layoutRows[0].furniture_json || '[]')) as Array<{
      id: string;
      type: string;
      position: { x: number; y: number; z: number };
    }>;
    let layoutDirty = false;
    const existingIds = new Set(furn.map((f) => f.id));
    for (const seedItem of SEED_FURNITURE) {
      if (!existingIds.has(seedItem.id)) {
        furn.push(seedItem);
        existingIds.add(seedItem.id);
        layoutDirty = true;
      }
    }
    const updatedFurn = furn.map((f) =>
      f.id === 'furn-f1-info'
        ? { ...f, position: { x: 13.6, y: 0, z: 12.2 } }
        : f
    );
    if (layoutDirty) {
      await pool.query('UPDATE library_layout SET furniture_json = ? WHERE id = ?', [
        JSON.stringify(updatedFurn),
        layoutRows[0].id,
      ]);
    }
  }

  // Insert any newly added SEED_SEATS cleanly
  const [floorRowsForSeats] = await pool.query<RowDataPacket[]>('SELECT id, floor_number FROM floors');
  const [zoneRowsForSeats] = await pool.query<RowDataPacket[]>('SELECT id, zone_code FROM library_zones');
  const fMap = new Map(floorRowsForSeats.map((r) => [Number(r.floor_number), Number(r.id)]));
  const zMap = new Map(zoneRowsForSeats.map((r) => [String(r.zone_code), Number(r.id)]));
  for (const s of SEED_SEATS) {
    await pool.query(
      `INSERT IGNORE INTO seats
       (seat_code, floor_id, zone_id, table_code, seat_type, position_x, position_y, position_z, facing_yaw, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`,
      [
        s.seatCode,
        fMap.get(s.floorNumber) ?? 1,
        zMap.get(s.zoneId) ?? 1,
        s.tableCode,
        s.seatType,
        s.position.x,
        s.position.y,
        s.position.z,
        s.facingYaw,
      ]
    );
  }
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  const force = process.argv.includes('--force');
  ensureSeeded(force)
    .then(() => {
      console.log('LIBRAVERSE MySQL seed completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
