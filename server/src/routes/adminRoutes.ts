import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { resolveBranchCode } from '../../../src/data/seedLibrary.js';
import { computeBookWorldPosition, getFloorY } from '../../../src/utils/spatial.js';
import { pool } from '../db/pool.js';
import { emitSocketEvent, getLiveActors } from '../realtime/liveState.js';
import { requireAdmin, toPublicFirstName } from '../utils/auth.js';

export const adminRoutes = Router();

adminRoutes.use(requireAdmin);

// Analytics Dashboard
adminRoutes.get('/dashboard', async (_req, res) => {
  try {
    const [
      [bookAgg],
      [stuAgg],
      [borrowAgg],
      [visitAgg],
      [seatAgg],
      [floorOcc],
      [zonePop],
      [mostBorrowed],
      [mostSearched],
      [dailyVisits],
      [peakHours],
    ] = await Promise.all([
      pool.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS titles, COALESCE(SUM(total_copies),0) AS totalCopies, COALESCE(SUM(available_copies),0) AS availableCopies FROM books'
      ),
      pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS totalStudents FROM students WHERE status = 'active'"
      ),
      pool.query<RowDataPacket[]>(
        "SELECT SUM(CASE WHEN status != 'returned' THEN 1 ELSE 0 END) AS activeLoans, SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END) AS overdueLoans FROM borrow_records"
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS totalVisits,
           SUM(CASE WHEN DATE(entry_time) = CURDATE() THEN 1 ELSE 0 END) AS dailyVisits,
           SUM(CASE WHEN entry_time >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) AS monthlyVisits,
           COALESCE(AVG(TIMESTAMPDIFF(MINUTE, entry_time, COALESCE(exit_time, NOW()))), 0) AS avgDurationMinutes
         FROM library_visits`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS totalSeats,
           SUM(CASE WHEN status = 'occupied' THEN 1 ELSE 0 END) AS occupiedSeats,
           SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS availableSeats
         FROM seats`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           fl.floor_number,
           fl.floor_name,
           COUNT(se.id) AS total,
           SUM(CASE WHEN se.status = 'occupied' THEN 1 ELSE 0 END) AS occupied
         FROM floors fl
         LEFT JOIN seats se ON se.floor_id = fl.id
         GROUP BY fl.id
         ORDER BY fl.floor_number ASC`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           z.name,
           fl.floor_number,
           COUNT(se.id) AS totalSeats,
           SUM(CASE WHEN se.status = 'occupied' THEN 1 ELSE 0 END) AS occupiedSeats
         FROM library_zones z
         JOIN floors fl ON fl.id = z.floor_id
         LEFT JOIN seats se ON se.zone_id = z.id
         GROUP BY z.id
         HAVING totalSeats > 0
         ORDER BY occupiedSeats DESC, totalSeats DESC`
      ),
      pool.query<RowDataPacket[]>(
        'SELECT book_code, title, borrow_count FROM books ORDER BY borrow_count DESC LIMIT 5'
      ),
      pool.query<RowDataPacket[]>(
        'SELECT book_code, title, search_count FROM books ORDER BY search_count DESC LIMIT 5'
      ),
      pool.query<RowDataPacket[]>(
        `SELECT DATE(entry_time) AS day, COUNT(*) AS visits
         FROM library_visits
         GROUP BY DATE(entry_time)
         ORDER BY day DESC LIMIT 7`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT HOUR(entry_time) AS hour, COUNT(*) AS visits
         FROM library_visits
         GROUP BY HOUR(entry_time)
         ORDER BY visits DESC LIMIT 6`
      ),
    ]);

    const totalSeats = Number(seatAgg[0]?.totalSeats || 0);
    const occupiedSeats = Number(seatAgg[0]?.occupiedSeats || 0);
    const seatUtilizationPct =
      totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

    res.json({
      totals: {
        totalTitles: Number(bookAgg[0]?.titles || 0),
        totalCopies: Number(bookAgg[0]?.totalCopies || 0),
        availableCopies: Number(bookAgg[0]?.availableCopies || 0),
        totalStudents: Number(stuAgg[0]?.totalStudents || 0),
        activeLoans: Number(borrowAgg[0]?.activeLoans || 0),
        overdueLoans: Number(borrowAgg[0]?.overdueLoans || 0),
        totalVisits: Number(visitAgg[0]?.totalVisits || 0),
        dailyVisits: Number(visitAgg[0]?.dailyVisits || 0),
        monthlyVisits: Number(visitAgg[0]?.monthlyVisits || 0),
        avgDurationMinutes: Math.round(Number(visitAgg[0]?.avgDurationMinutes || 0)),
        totalSeats,
        occupiedSeats,
        availableSeats: Number(seatAgg[0]?.availableSeats || 0),
        seatUtilizationPct,
      },
      floorOccupancy: floorOcc.map((f) => ({
        floorNumber: Number(f.floor_number),
        floorName: String(f.floor_name),
        total: Number(f.total),
        occupied: Number(f.occupied),
      })),
      popularZones: zonePop.map((z) => ({
        name: String(z.name),
        floorNumber: Number(z.floor_number),
        totalSeats: Number(z.totalSeats),
        occupiedSeats: Number(z.occupiedSeats),
      })),
      mostBorrowed: mostBorrowed.map((b) => ({
        bookId: String(b.book_code),
        title: String(b.title),
        borrowCount: Number(b.borrow_count),
      })),
      mostSearched: mostSearched.map((b) => ({
        bookId: String(b.book_code),
        title: String(b.title),
        searchCount: Number(b.search_count),
      })),
      dailyVisits: dailyVisits.map((d) => ({
        day: String(d.day).slice(0, 10),
        visits: Number(d.visits),
      })),
      peakHours: peakHours.map((h) => ({
        hour: Number(h.hour),
        visits: Number(h.visits),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Live Library Occupancy
adminRoutes.get('/live-occupancy', async (_req, res) => {
  try {
    const [[seatSummary], [activeVisits], [recentCheckouts]] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT
           fl.floor_number,
           COUNT(se.id) AS total,
           SUM(CASE WHEN se.status = 'available' THEN 1 ELSE 0 END) AS available,
           SUM(CASE WHEN se.status = 'occupied' THEN 1 ELSE 0 END) AS occupied,
           SUM(CASE WHEN se.status = 'maintenance' THEN 1 ELSE 0 END) AS maintenance
         FROM floors fl
         LEFT JOIN seats se ON se.floor_id = fl.id
         GROUP BY fl.floor_number
         ORDER BY fl.floor_number ASC`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           v.id AS visit_id,
           v.entry_time,
           st.id AS student_db_id,
           st.student_code,
           st.usn,
           st.full_name,
           st.department,
           st.branch,
           st.semester,
           se.seat_code,
           fl.floor_number
         FROM library_visits v
         JOIN students st ON st.id = v.student_id
         LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
         LEFT JOIN seats se ON se.id = sb.seat_id
         LEFT JOIN floors fl ON fl.id = se.floor_id
         WHERE v.visit_status = 'active'
         ORDER BY v.entry_time DESC`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           v.id AS visit_id,
           v.entry_time,
           v.exit_time,
           st.student_code,
           st.usn,
           st.full_name
         FROM library_visits v
         JOIN students st ON st.id = v.student_id
         WHERE v.visit_status = 'checked_out'
         ORDER BY v.exit_time DESC LIMIT 12`
      ),
    ]);

    res.json({
      totalStudentsInside: activeVisits.length,
      floors: seatSummary.map((f) => ({
        floorNumber: Number(f.floor_number),
        total: Number(f.total),
        available: Number(f.available),
        occupied: Number(f.occupied),
        maintenance: Number(f.maintenance),
      })),
      currentCheckIns: activeVisits.map((v) => ({
        visitId: Number(v.visit_id),
        studentDbId: Number(v.student_db_id),
        studentCode: String(v.student_code),
        usn: String(v.usn),
        fullName: String(v.full_name),
        department: String(v.department),
        branch: String(v.branch),
        semester: Number(v.semester),
        seatCode: v.seat_code ? String(v.seat_code) : null,
        floorNumber: v.floor_number ? Number(v.floor_number) : 1,
        entryTime: new Date(v.entry_time as string).toISOString(),
      })),
      recentCheckouts: recentCheckouts.map((c) => ({
        visitId: Number(c.visit_id),
        studentCode: String(c.student_code),
        usn: String(c.usn),
        fullName: String(c.full_name),
        entryTime: new Date(c.entry_time as string).toISOString(),
        exitTime: c.exit_time ? new Date(c.exit_time as string).toISOString() : null,
      })),
      liveActors: getLiveActors(),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Visits History
adminRoutes.get('/visits', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         v.*,
         st.student_code,
         st.usn,
         st.full_name,
         st.department,
         se.seat_code,
         fl.floor_number
       FROM library_visits v
       JOIN students st ON st.id = v.student_id
       LEFT JOIN seat_bookings sb ON sb.visit_id = v.id
       LEFT JOIN seats se ON se.id = sb.seat_id
       LEFT JOIN floors fl ON fl.id = se.floor_id
       ORDER BY v.entry_time DESC LIMIT 100`
    );
    res.json(
      rows.map((r) => ({
        id: Number(r.id),
        studentCode: String(r.student_code),
        usn: String(r.usn),
        fullName: String(r.full_name),
        department: String(r.department),
        seatCode: r.seat_code ? String(r.seat_code) : null,
        floorNumber: r.floor_number ? Number(r.floor_number) : null,
        entryTime: new Date(r.entry_time as string).toISOString(),
        exitTime: r.exit_time ? new Date(r.exit_time as string).toISOString() : null,
        visitStatus: r.visit_status,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Students CRUD + CSV Import
adminRoutes.get('/students', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const branch = String(req.query.branch || '').trim();
    const semester = req.query.semester ? Number(req.query.semester) : null;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (q) {
      conditions.push('(usn LIKE ? OR full_name LIKE ? OR email LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (branch && branch !== 'All') {
      conditions.push('branch = ?');
      params.push(branch);
    }
    if (semester) {
      conditions.push('semester = ?');
      params.push(semester);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM students ${where} ORDER BY id DESC`,
      params
    );

    res.json(
      rows.map((s) => ({
        id: Number(s.id),
        studentId: String(s.student_code),
        uid: `stu-${s.id}`,
        name: String(s.full_name),
        usn: String(s.usn),
        department: String(s.department),
        branch: String(s.branch),
        semester: Number(s.semester),
        email: String(s.email),
        profileImage: String(s.profile_image || ''),
        avatarColor: String(s.avatar_color || '#06b6d4'),
        status: s.status,
        favoriteBookIds: s.favorite_books_json
          ? (JSON.parse(String(s.favorite_books_json)) as string[])
          : [],
        recentlyViewedIds: s.recent_books_json
          ? (JSON.parse(String(s.recent_books_json)) as string[])
          : [],
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

adminRoutes.post('/students', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const code =
      String(body.studentId || '').trim() ||
      `STU${Math.floor(100 + Math.random() * 900)}`;
    const usn = String(body.usn || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const department = String(body.department || 'Computer Science').trim();
    const branch = resolveBranchCode(department, body.branch);
    const semester = Number(body.semester || 1);

    const [resDb] = await pool.query(
      `INSERT INTO students (student_code, usn, full_name, email, department, branch, semester, status, favorite_books_json, recent_books_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', '[]', '[]')`,
      [code, usn, name, email, department, branch, semester]
    );
    res.status(201).json({ id: (resDb as { insertId: number }).insertId, studentId: code });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

adminRoutes.post('/students/import-csv', async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.students) ? req.body.students : [];
    let imported = 0;
    for (const r of rows as Array<Record<string, unknown>>) {
      const usn = String(r.usn || '').trim().toUpperCase();
      const name = String(r.name || r.full_name || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      const department = String(r.department || 'Computer Science').trim();
      const branch = resolveBranchCode(department, r.branch);
      const semester = Number(r.semester || 1);
      if (!usn || !name || !email) continue;
      const code = `STU${Math.floor(1000 + Math.random() * 8999)}`;
      await pool.query(
        `INSERT INTO students (student_code, usn, full_name, email, department, branch, semester, status, favorite_books_json, recent_books_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', '[]', '[]')
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), department = VALUES(department), branch = VALUES(branch), semester = VALUES(semester)`,
        [code, usn, name, email, department, branch, semester]
      );
      imported++;
    }
    res.json({ imported });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

adminRoutes.put('/students/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body as Record<string, unknown>;
    await pool.query(
      `UPDATE students
       SET full_name = ?, usn = ?, email = ?, department = ?, branch = ?, semester = ?, status = ?
       WHERE id = ? OR student_code = ?`,
      [
        String(body.name || ''),
        String(body.usn || '').toUpperCase(),
        String(body.email || '').toLowerCase(),
        String(body.department || ''),
        String(body.branch || 'CSE'),
        Number(body.semester || 1),
        String(body.status || 'active'),
        id || 0,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

adminRoutes.delete('/students/:id', async (req, res) => {
  try {
    await pool.query(
      `UPDATE students SET status = 'inactive' WHERE id = ? OR student_code = ?`,
      [Number(req.params.id) || 0, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Seats Management
adminRoutes.get('/seats', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         se.*,
         fl.floor_number,
         z.zone_code,
         z.name AS zone_name,
         sb.visit_id,
         st.student_code,
         st.usn,
         st.full_name AS student_name
       FROM seats se
       JOIN floors fl ON fl.id = se.floor_id
       JOIN library_zones z ON z.id = se.zone_id
       LEFT JOIN seat_bookings sb ON sb.seat_id = se.id AND sb.status = 'active'
       LEFT JOIN students st ON st.id = sb.student_id
       ORDER BY fl.floor_number ASC, se.seat_code ASC`
    );
    res.json(
      rows.map((r) => ({
        id: Number(r.id),
        seatCode: String(r.seat_code),
        floorId: Number(r.floor_id),
        floorNumber: Number(r.floor_number) as 1 | 2,
        zoneId: String(r.zone_code),
        zoneName: String(r.zone_name),
        tableCode: String(r.table_code),
        seatType: r.seat_type,
        position: {
          x: Number(r.position_x),
          y: Number(r.position_y),
          z: Number(r.position_z),
        },
        facingYaw: Number(r.facing_yaw),
        status: r.status,
        visitId: r.visit_id ? Number(r.visit_id) : null,
        occupiedByDisplayName: r.student_name
          ? toPublicFirstName(String(r.student_name))
          : null,
        occupiedByFullName: r.student_name ? String(r.student_name) : null,
        occupiedByUsn: r.usn ? String(r.usn) : null,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

adminRoutes.post('/seats', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const floorNumber: 1 | 2 = Number(body.floorNumber) === 2 ? 2 : 1;
    const [flRows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM floors WHERE floor_number = ? LIMIT 1',
      [floorNumber]
    );
    const [znRows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM library_zones WHERE zone_code = ? OR floor_id = ? LIMIT 1',
      [String(body.zoneId || ''), Number(flRows[0]?.id || 1)]
    );
    const pos = (body.position || {}) as { x?: number; z?: number };
    const [ins] = await pool.query(
      `INSERT INTO seats (seat_code, floor_id, zone_id, table_code, seat_type, position_x, position_y, position_z, facing_yaw, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(body.seatCode || '').toUpperCase(),
        Number(flRows[0]?.id || 1),
        Number(znRows[0]?.id || 1),
        String(body.tableCode || 'custom-table'),
        String(body.seatType || 'reading'),
        Number(pos.x || 0),
        getFloorY(floorNumber),
        Number(pos.z || 0),
        Number(body.facingYaw || 0),
        String(body.status || 'available'),
      ]
    );
    emitSocketEvent('seat_released', { refresh: true });
    res.status(201).json({ id: (ins as { insertId: number }).insertId });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

adminRoutes.put('/seats/:id', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const floorNumber: 1 | 2 = Number(body.floorNumber) === 2 ? 2 : 1;
    const [flRows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM floors WHERE floor_number = ? LIMIT 1',
      [floorNumber]
    );
    const [znRows] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM library_zones WHERE zone_code = ? LIMIT 1',
      [String(body.zoneId || '')]
    );
    const pos = (body.position || {}) as { x?: number; z?: number };
    await pool.query(
      `UPDATE seats
       SET floor_id = ?, zone_id = COALESCE(?, zone_id), seat_type = ?, position_x = ?, position_y = ?, position_z = ?, status = ?
       WHERE id = ? OR seat_code = ?`,
      [
        Number(flRows[0]?.id || 1),
        znRows[0]?.id ? Number(znRows[0].id) : null,
        String(body.seatType || 'reading'),
        Number(pos.x ?? 0),
        getFloorY(floorNumber),
        Number(pos.z ?? 0),
        String(body.status || 'available'),
        Number(req.params.id) || 0,
        req.params.id,
      ]
    );
    emitSocketEvent('seat_released', { refresh: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

adminRoutes.delete('/seats/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM seats WHERE id = ? OR seat_code = ?', [
      Number(req.params.id) || 0,
      req.params.id,
    ]);
    emitSocketEvent('seat_released', { refresh: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Floor Management
adminRoutes.put('/floors/:id', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    await pool.query(
      'UPDATE floors SET floor_name = ?, height_y = ?, status = ? WHERE id = ? OR floor_number = ?',
      [
        String(body.floorName || ''),
        Number(body.heightY ?? 0),
        String(body.status || 'active'),
        Number(req.params.id) || 0,
        Number(req.params.id) || 0,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Books CRUD
adminRoutes.post('/books', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const b = req.body as Record<string, unknown>;
    await conn.beginTransaction();

    const [catRows] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM book_categories WHERE name = ? LIMIT 1',
      [String(b.category || 'Programming')]
    );
    const catId = Number(catRows[0]?.id || 1);

    const [shelfRows] = await conn.query<RowDataPacket[]>(
      `SELECT bs.*, fl.floor_number
       FROM bookshelves bs
       JOIN floors fl ON fl.id = bs.floor_id
       WHERE bs.shelf_code = ? LIMIT 1`,
      [String(b.shelfId || 'F1-A01')]
    );
    const shelf = shelfRows[0];
    const worldPos = shelf
      ? computeBookWorldPosition(
          {
            shelfId: String(shelf.shelf_code),
            floorNumber: Number(shelf.floor_number) === 2 ? 2 : 1,
            zoneId: '',
            label: String(shelf.label),
            category: String(shelf.category),
            department: String(shelf.department),
            position: {
              x: Number(shelf.position_x),
              y: Number(shelf.position_y),
              z: Number(shelf.position_z),
            },
            rotationY: Number(shelf.rotation_y),
            levels: Number(shelf.levels),
            racksPerLevel: Number(shelf.racks_per_level),
            width: Number(shelf.width),
            height: Number(shelf.height),
            depth: Number(shelf.depth),
            accentColor: String(shelf.accent_color),
          },
          String(b.rackId || 'R01'),
          Number(b.level || 1),
          Number(b.position || 1)
        )
      : { x: 0, y: 1.2, z: 0 };

    const [insBook] = await conn.query(
      `INSERT INTO books (book_code, title, author, isbn, publisher, pub_year, category_id, department, description, cover_url, cover_color, total_copies, available_copies, rental_fee, borrow_days, late_fee_per_day)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title = VALUES(title), author = VALUES(author), isbn = VALUES(isbn), publisher = VALUES(publisher),
         pub_year = VALUES(pub_year), category_id = VALUES(category_id), department = VALUES(department),
         description = VALUES(description), cover_url = VALUES(cover_url), cover_color = VALUES(cover_color),
         total_copies = VALUES(total_copies), available_copies = VALUES(available_copies),
         rental_fee = VALUES(rental_fee), borrow_days = VALUES(borrow_days), late_fee_per_day = VALUES(late_fee_per_day)`,
      [
        String(b.bookId),
        String(b.title),
        String(b.author),
        String(b.isbn),
        String(b.publisher || ''),
        Number(b.year || 2024),
        catId,
        String(b.department || 'Computer Science'),
        String(b.description || ''),
        String(b.coverUrl || ''),
        String(b.coverColor || '#0284c7'),
        Number(b.totalCopies || 1),
        Number(b.availableCopies ?? 1),
        Number(b.rentalFee ?? 20),
        Number(b.borrowDays ?? 7),
        Number(b.lateFeePerDay ?? 5),
      ]
    );

    const [bookRow] = await conn.query<RowDataPacket[]>(
      'SELECT id, total_copies, available_copies FROM books WHERE book_code = ? LIMIT 1',
      [String(b.bookId)]
    );
    const bookDbId = Number(bookRow[0]?.id || (insBook as { insertId: number }).insertId);

    if (shelf) {
      await conn.query(
        `INSERT INTO book_locations (book_id, bookshelf_id, rack_number, shelf_level, position_number, world_x, world_y, world_z)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           bookshelf_id = VALUES(bookshelf_id), rack_number = VALUES(rack_number),
           shelf_level = VALUES(shelf_level), position_number = VALUES(position_number),
           world_x = VALUES(world_x), world_y = VALUES(world_y), world_z = VALUES(world_z)`,
        [
          bookDbId,
          Number(shelf.id),
          String(b.rackId || 'R01'),
          Number(b.level || 1),
          Number(b.position || 1),
          worldPos.x,
          worldPos.y,
          worldPos.z,
        ]
      );
    }

    const totalC = Number(b.totalCopies || 1);
    for (let c = 1; c <= totalC; c++) {
      const copyCode = `${String(b.bookId)}-C${String(c).padStart(2, '0')}`;
      await conn.query(
        `INSERT IGNORE INTO book_copies (book_id, copy_code, status) VALUES (?, ?, 'AVAILABLE')`,
        [bookDbId, copyCode]
      );
    }

    await conn.commit();
    res.status(201).json({ ok: true, bookId: String(b.bookId), worldPosition: worldPos });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

adminRoutes.delete('/books/:bookCode', async (req, res) => {
  try {
    await pool.query('DELETE FROM books WHERE book_code = ?', [req.params.bookCode]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Issue & Return Books
adminRoutes.get('/borrow-records', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT br.*, b.book_code, b.title AS book_title, st.student_code, st.full_name AS student_name
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       ORDER BY br.id DESC`
    );
    res.json(
      rows.map((r) => ({
        recordId: String(r.record_code),
        bookId: String(r.book_code),
        studentId: String(r.student_code),
        studentName: String(r.student_name),
        bookTitle: String(r.book_title),
        issueDate: String(r.issue_date).slice(0, 10),
        dueDate: String(r.due_date).slice(0, 10),
        returnDate: r.return_date ? String(r.return_date).slice(0, 10) : undefined,
        renewCount: Number(r.renew_count),
        status: r.status,
        fineAmount: Number(r.fine_amount),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

adminRoutes.post('/borrow/issue', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const bookCode = String(req.body?.bookId || '');
    const studentCode = String(req.body?.studentId || '');
    const days = Math.max(1, Math.min(60, Number(req.body?.days || 14)));

    await conn.beginTransaction();
    const [bRows] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM books WHERE book_code = ? LIMIT 1 FOR UPDATE',
      [bookCode]
    );
    const [sRows] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM students WHERE student_code = ? LIMIT 1',
      [studentCode]
    );
    const book = bRows[0];
    const stu = sRows[0];
    if (!book || !stu) {
      await conn.rollback();
      res.status(404).json({ error: 'Book or student not found.' });
      return;
    }
    if (Number(book.available_copies) <= 0) {
      await conn.rollback();
      res.status(409).json({ error: 'No available copies left on shelf.' });
      return;
    }

    const recordCode = `BRW-${Math.floor(1000 + Math.random() * 9000)}`;
    await conn.query(
      `INSERT INTO borrow_records (record_code, book_id, student_id, issue_date, due_date, status)
       VALUES (?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), 'active')`,
      [recordCode, book.id, stu.id, days]
    );
    await conn.query(
      'UPDATE books SET available_copies = available_copies - 1, borrow_count = borrow_count + 1 WHERE id = ?',
      [book.id]
    );
    await conn.commit();
    res.status(201).json({ ok: true, recordId: recordCode });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

adminRoutes.post('/borrow/:recordCode/return', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT * FROM borrow_records WHERE record_code = ? AND status != 'returned' LIMIT 1 FOR UPDATE",
      [req.params.recordCode]
    );
    const rec = rows[0];
    if (!rec) {
      await conn.rollback();
      res.status(404).json({ error: 'Active borrow record not found.' });
      return;
    }
    await conn.query(
      "UPDATE borrow_records SET status = 'returned', return_date = CURDATE() WHERE id = ?",
      [rec.id]
    );
    await conn.query(
      'UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = ?',
      [rec.book_id]
    );
    await conn.commit();
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// Layout & Bookshelf Persistence
adminRoutes.put('/layout', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const layout = req.body as {
      layoutId?: string;
      name?: string;
      floorHeight?: number;
      furniture?: unknown[];
      bookshelves?: Array<Record<string, unknown>>;
    };
    await conn.beginTransaction();

    await conn.query(
      `UPDATE library_layout SET furniture_json = ?, floor_height = ?, published = 1 WHERE layout_code = ? OR id = 1`,
      [
        JSON.stringify(layout.furniture || []),
        Number(layout.floorHeight || 5.6),
        String(layout.layoutId || 'main-campus-library-v2'),
      ]
    );

    if (Array.isArray(layout.bookshelves)) {
      for (const sh of layout.bookshelves) {
        const pos = (sh.position || {}) as { x?: number; y?: number; z?: number };
        const floorNum: 1 | 2 = Number(sh.floorNumber) === 2 ? 2 : 1;
        const [flRows] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM floors WHERE floor_number = ? LIMIT 1',
          [floorNum]
        );
        const [znRows] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM library_zones WHERE zone_code = ? OR floor_id = ? LIMIT 1',
          [String(sh.zoneId || ''), Number(flRows[0]?.id || 1)]
        );
        await conn.query(
          `INSERT INTO bookshelves
           (shelf_code, floor_id, zone_id, label, category, department, position_x, position_y, position_z, rotation_y, levels, racks_per_level, width, height, depth, accent_color)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             floor_id = VALUES(floor_id), zone_id = VALUES(zone_id), label = VALUES(label),
             position_x = VALUES(position_x), position_y = VALUES(position_y), position_z = VALUES(position_z),
             rotation_y = VALUES(rotation_y)`,
          [
            String(sh.shelfId),
            Number(flRows[0]?.id || 1),
            Number(znRows[0]?.id || 1),
            String(sh.label || sh.shelfId),
            String(sh.category || 'Computer Science'),
            String(sh.department || 'Computer Science'),
            Number(pos.x || 0),
            getFloorY(floorNum),
            Number(pos.z || 0),
            Number(sh.rotationY || 0),
            Number(sh.levels || 4),
            Number(sh.racksPerLevel || 3),
            Number(sh.width || 3.2),
            Number(sh.height || 2.3),
            Number(sh.depth || 0.72),
            String(sh.accentColor || '#38bdf8'),
          ]
        );
      }
    }

    await conn.commit();
    emitSocketEvent('layout_updated', { updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

adminRoutes.delete('/bookshelves/:shelfCode', async (req, res) => {
  try {
    await pool.query('DELETE FROM bookshelves WHERE shelf_code = ?', [
      req.params.shelfCode,
    ]);
    emitSocketEvent('layout_updated', { updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});
