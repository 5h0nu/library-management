import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import {
  sendStudentWelcomeEmail,
  sendVisitCheckInEmail,
} from '../../../backend/src/services/emailService.js';
import { validateEmailAddress } from '../../../config/mailer.js';
import { resolveBranchCode } from '../../../src/data/seedLibrary.js';
import { getFloorY } from '../../../src/utils/spatial.js';
import { pool } from '../db/pool.js';
import {
  emitSocketEvent,
  getLiveActors,
  hydrateLiveActorsFromDb,
  removeLiveActor,
  upsertLiveActor,
} from '../realtime/liveState.js';
import {
  requireAuth,
  signSessionToken,
  toPublicFirstName,
  type AuthenticatedRequest,
} from '../utils/auth.js';

export const studentFlowRoutes = Router();

// 1. USN VERIFICATION (checks MySQL students table, active visit, and active seat)
studentFlowRoutes.post('/students/verify-usn', async (req, res) => {
  try {
    const usn = String(req.body?.usn || '').trim().toUpperCase();
    if (!usn || usn.length < 4) {
      res.status(400).json({ error: 'Please enter a valid College USN.' });
      return;
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, student_code, usn, full_name, email, department, branch, semester, profile_image, avatar_color, status
       FROM students WHERE UPPER(usn) = ? LIMIT 1`,
      [usn]
    );
    const student = rows[0];
    if (!student || student.status !== 'active') {
      res.status(404).json({
        verified: false,
        error: 'Student record not found. Please verify your USN.',
      });
      return;
    }

    const [visitRows] = await pool.query<RowDataPacket[]>(
      `SELECT
         v.id AS visit_id,
         v.entry_time,
         sb.seat_id,
         se.seat_code,
         fl.floor_number
       FROM library_visits v
       LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
       LEFT JOIN seats se ON se.id = sb.seat_id
       LEFT JOIN floors fl ON fl.id = se.floor_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1`,
      [student.id]
    );

    const activeVisit = visitRows[0] || null;
    const token = signSessionToken({
      role: 'student',
      id: Number(student.id),
      code: String(student.student_code),
      email: String(student.email),
      name: String(student.full_name),
    });

    res.json({
      verified: true,
      alreadyCheckedIn: Boolean(activeVisit),
      message: activeVisit
        ? 'Welcome back! You already have an active library session.'
        : 'Your library entry has been approved.',
      token,
      student: {
        id: Number(student.id),
        studentId: String(student.student_code),
        usn: String(student.usn),
        name: String(student.full_name),
        department: String(student.department),
        branch: String(student.branch),
        semester: Number(student.semester),
        profileImage: String(student.profile_image || ''),
        avatarColor: String(student.avatar_color || '#06b6d4'),
        email: String(student.email),
      },
      activeVisit: activeVisit
        ? {
            id: Number(activeVisit.visit_id),
            entryTime: new Date(activeVisit.entry_time as string).toISOString(),
            seatId: activeVisit.seat_id ? Number(activeVisit.seat_id) : null,
            seatCode: activeVisit.seat_code ? String(activeVisit.seat_code) : null,
            floorNumber: activeVisit.floor_number
              ? (Number(activeVisit.floor_number) as 1 | 2)
              : null,
          }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Protected Student Lookup (never public without token)
studentFlowRoutes.get(
  '/students/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const key = req.params.id;
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT id, student_code, usn, full_name, email, department, branch, semester, profile_image, avatar_color, status
         FROM students WHERE id = ? OR student_code = ? LIMIT 1`,
        [Number(key) || 0, key]
      );
      const stu = rows[0];
      if (!stu) {
        res.status(404).json({ error: 'Student not found' });
        return;
      }
      if (req.authUser?.role !== 'admin' && req.authUser?.id !== Number(stu.id)) {
        res.status(403).json({ error: 'Unauthorized student record access' });
        return;
      }
      res.json({
        id: Number(stu.id),
        studentId: String(stu.student_code),
        usn: String(stu.usn),
        name: String(stu.full_name),
        email: String(stu.email),
        department: String(stu.department),
        branch: String(stu.branch),
        semester: Number(stu.semester),
        profileImage: String(stu.profile_image || ''),
        avatarColor: String(stu.avatar_color || '#06b6d4'),
        status: stu.status,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  }
);

// Student self-registration
studentFlowRoutes.post('/students/register', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const usn = String(req.body?.usn || '').trim().toUpperCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const department = String(req.body?.department || 'Computer Science').trim();
    const branch = resolveBranchCode(department, req.body?.branch);
    const semester = Math.max(1, Math.min(8, Number(req.body?.semester || 1)));

    if (!name || !usn || !email) {
      res.status(400).json({ error: 'Name, USN, and Email are required.' });
      return;
    }
    if (!validateEmailAddress(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const code = `STU${Math.floor(100 + Math.random() * 900)}`;
    const [result] = await pool.query(
      `INSERT INTO students (student_code, usn, full_name, email, department, branch, semester, avatar_color, favorite_books_json, recent_books_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, '#06b6d4', '[]', '[]')`,
      [code, usn, name, email, department, branch, semester]
    );
    const id = (result as { insertId: number }).insertId;

    const token = signSessionToken({
      role: 'student',
      id,
      code,
      email,
      name,
    });

    let emailDelivery;
    try {
      emailDelivery = await sendStudentWelcomeEmail({
        studentDbId: id,
        studentCode: code,
        studentName: name,
        usn,
        department,
        branch,
        semester,
        recipientEmail: email,
      });
    } catch {
      // Never roll back or fail registration if SMTP delivery fails
    }

    res.status(201).json({
      token,
      emailDelivery,
      user: {
        uid: `stu-${id}`,
        dbStudentId: id,
        studentId: code,
        usn,
        email,
        name,
        department,
        branch,
        semester,
        role: 'student',
      },
    });
  } catch (err) {
    res.status(400).json({
      error: 'Could not register student (USN or Email may already exist).',
      details: String(err),
    });
  }
});

// 2. CHECK-IN (Transactional visit creation, prevents duplicate active visits)
studentFlowRoutes.post('/visits/check-in', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const usn = String(req.body?.usn || '').trim().toUpperCase();
    const studentDbIdInput = Number(req.body?.studentId || 0);

    await conn.beginTransaction();

    const [stuRows] = await conn.query<RowDataPacket[]>(
      usn
        ? `SELECT * FROM students WHERE UPPER(usn) = ? AND status = 'active' LIMIT 1 FOR UPDATE`
        : `SELECT * FROM students WHERE id = ? AND status = 'active' LIMIT 1 FOR UPDATE`,
      [usn || studentDbIdInput]
    );
    const student = stuRows[0];
    if (!student) {
      await conn.rollback();
      res.status(404).json({ error: 'Student record not found. Please verify your USN.' });
      return;
    }

    const [existingRows] = await conn.query<RowDataPacket[]>(
      `SELECT v.*, sb.seat_id, se.seat_code, fl.floor_number
       FROM library_visits v
       LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
       LEFT JOIN seats se ON se.id = sb.seat_id
       LEFT JOIN floors fl ON fl.id = se.floor_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1 FOR UPDATE`,
      [student.id]
    );

    let visitId: number;
    let alreadyActive = false;
    let seatId: number | null = null;
    let seatCode: string | null = null;
    let floorNumber: 1 | 2 | null = null;
    let entryTime: string;

    if (existingRows[0]) {
      alreadyActive = true;
      visitId = Number(existingRows[0].id);
      entryTime = new Date(existingRows[0].entry_time as string).toISOString();
      seatId = existingRows[0].seat_id ? Number(existingRows[0].seat_id) : null;
      seatCode = existingRows[0].seat_code ? String(existingRows[0].seat_code) : null;
      floorNumber = existingRows[0].floor_number
        ? (Number(existingRows[0].floor_number) as 1 | 2)
        : null;
    } else {
      const [insertRes] = await conn.query(
        `INSERT INTO library_visits (student_id, visit_status) VALUES (?, 'active')`,
        [student.id]
      );
      visitId = (insertRes as { insertId: number }).insertId;
      entryTime = new Date().toISOString();

      await conn.query(
        `INSERT INTO activity_logs (actor_type, actor_id, action, details) VALUES ('student', ?, 'CHECK_IN', ?)`,
        [String(student.student_code), `Checked in at Student Entry Desk`]
      );
    }

    await conn.commit();

    const actor = {
      studentDbId: Number(student.id),
      studentCode: String(student.student_code),
      displayName: toPublicFirstName(String(student.full_name)),
      avatarColor: String(student.avatar_color || '#06b6d4'),
      floorNumber: floorNumber ?? (1 as const),
      position: { x: 0, y: 0, z: 14.5 },
      yaw: Math.PI,
      seatId,
      seatCode,
      animState: seatId ? ('sitting_idle' as const) : ('idle' as const),
    };
    if (!alreadyActive) {
      upsertLiveActor(actor);
      emitSocketEvent('student_checked_in', actor);
    } else {
      await hydrateLiveActorsFromDb();
    }

    let emailDelivery;
    if (!alreadyActive && student.email) {
      try {
        emailDelivery = await sendVisitCheckInEmail({
          studentDbId: Number(student.id),
          visitId,
          studentName: String(student.full_name),
          usn: String(student.usn),
          department: String(student.department || ''),
          recipientEmail: String(student.email),
          entryTime,
        });
      } catch {
        // Visit stays active even if SMTP fails or is unconfigured
      }
    }

    res.json({
      alreadyActive,
      emailDelivery,
      visit: {
        id: visitId,
        studentId: Number(student.id),
        studentCode: String(student.student_code),
        displayName: String(student.full_name),
        usn: String(student.usn),
        entryTime,
        visitStatus: 'active',
        seatId,
        seatCode,
        floorNumber,
      },
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 3. CHECK-OUT (Transactional visit close + automatic seat release)
studentFlowRoutes.post('/visits/check-out', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    if (!studentId) {
      res.status(400).json({ error: 'Valid studentId required.' });
      return;
    }

    await conn.beginTransaction();

    const [visitRows] = await conn.query<RowDataPacket[]>(
      `SELECT v.*, st.student_code
       FROM library_visits v
       JOIN students st ON st.id = v.student_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1 FOR UPDATE`,
      [studentId]
    );
    const visit = visitRows[0];
    if (!visit) {
      await conn.rollback();
      res.status(404).json({ error: 'No active library visit found.' });
      return;
    }

    // Block checkout if student still has unresolved held books
    const [heldRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM student_book_holds WHERE student_id = ? AND status = 'ACTIVE' FOR UPDATE`,
      [studentId]
    );
    if (Number(heldRows[0]?.cnt ?? 0) > 0) {
      await conn.rollback();
      res.status(409).json({
        error:
          'You are currently carrying unconfirmed library books. Please confirm borrowing or return them before checking out.',
      });
      return;
    }

    const [bookingRows] = await conn.query<RowDataPacket[]>(
      `SELECT sb.*, se.seat_code, fl.floor_number
       FROM seat_bookings sb
       JOIN seats se ON se.id = sb.seat_id
       JOIN floors fl ON fl.id = se.floor_id
       WHERE sb.visit_id = ? AND sb.status = 'active'
       FOR UPDATE`,
      [visit.id]
    );

    const releasedSeats: Array<{ seatId: number; seatCode: string; floorNumber: number }> = [];
    for (const bk of bookingRows) {
      await conn.query(
        `UPDATE seat_bookings SET status = 'released', release_time = CURRENT_TIMESTAMP WHERE id = ?`,
        [bk.id]
      );
      await conn.query(
        `UPDATE seats SET status = 'available' WHERE id = ? AND status = 'occupied'`,
        [bk.seat_id]
      );
      releasedSeats.push({
        seatId: Number(bk.seat_id),
        seatCode: String(bk.seat_code),
        floorNumber: Number(bk.floor_number),
      });
    }

    await conn.query(
      `UPDATE library_visits SET visit_status = 'checked_out', exit_time = CURRENT_TIMESTAMP WHERE id = ?`,
      [visit.id]
    );

    await conn.query(
      `INSERT INTO activity_logs (actor_type, actor_id, action, details) VALUES ('student', ?, 'CHECK_OUT', ?)`,
      [
        String(visit.student_code),
        releasedSeats.length
          ? `Checked out and released seat ${releasedSeats.map((s) => s.seatCode).join(', ')}`
          : 'Checked out from library',
      ]
    );

    // Fetch active loan reminders (never blocks checkout)
    const [borrowRows] = await conn.query<RowDataPacket[]>(
      `SELECT br.record_code, b.title, br.due_date, br.status
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       WHERE br.student_id = ? AND br.status != 'returned'`,
      [studentId]
    );

    await conn.commit();

    removeLiveActor(studentId);
    for (const seat of releasedSeats) {
      emitSocketEvent('seat_released', {
        seatId: seat.seatId,
        seatCode: seat.seatCode,
        floorNumber: seat.floorNumber,
        status: 'available',
      });
    }
    emitSocketEvent('student_checked_out', { studentDbId: studentId });

    res.json({
      checkedOut: true,
      releasedSeats,
      activeBorrowReminders: borrowRows.map((r) => ({
        recordCode: String(r.record_code),
        title: String(r.title),
        dueDate: String(r.due_date),
        status: String(r.status),
      })),
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

studentFlowRoutes.get('/visits/active/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         v.*,
         st.student_code,
         st.full_name,
         st.usn,
         sb.seat_id,
         se.seat_code,
         fl.floor_number
       FROM library_visits v
       JOIN students st ON st.id = v.student_id
       LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
       LEFT JOIN seats se ON se.id = sb.seat_id
       LEFT JOIN floors fl ON fl.id = se.floor_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1`,
      [studentId]
    );
    if (!rows[0]) {
      res.json({ active: false, visit: null });
      return;
    }
    const r = rows[0];
    res.json({
      active: true,
      visit: {
        id: Number(r.id),
        studentId: Number(r.student_id),
        studentCode: String(r.student_code),
        displayName: String(r.full_name),
        usn: String(r.usn),
        entryTime: new Date(r.entry_time as string).toISOString(),
        visitStatus: 'active',
        isSeated: Boolean(r.is_seated),
        seatId: r.seat_id ? Number(r.seat_id) : null,
        seatCode: r.seat_code ? String(r.seat_code) : null,
        floorNumber: r.floor_number ? (Number(r.floor_number) as 1 | 2) : null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Live actors (sanitized — NO USN exposed)
studentFlowRoutes.get('/visits/live-actors', async (_req, res) => {
  try {
    const actors = await hydrateLiveActorsFromDb();
    res.json(actors);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/visits/seated', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    const seatCode = String(req.body?.seatCode || '');
    if (!studentId) {
      res.status(400).json({ error: 'studentId is required' });
      return;
    }

    // Verify student has an active visit and owns the requested seat
    const [visitRows] = await pool.query<RowDataPacket[]>(
      `SELECT v.id AS visit_id, se.seat_code AS assigned_seat_code
       FROM library_visits v
       LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
       LEFT JOIN seats se ON se.id = sb.seat_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1`,
      [studentId]
    );
    const visitRow = visitRows[0];
    if (!visitRow) {
      res.status(400).json({ error: 'No active library visit found.' });
      return;
    }
    if (!visitRow.assigned_seat_code) {
      res.status(400).json({ error: 'No active seat booking found for this student.' });
      return;
    }
    if (seatCode && visitRow.assigned_seat_code !== seatCode) {
      res.status(403).json({ error: 'You may only sit on your own assigned seat.' });
      return;
    }

    await pool.query(
      `UPDATE library_visits SET is_seated = 1 WHERE id = ?`,
      [visitRow.visit_id]
    );

    const actors = getLiveActors();
    const actor = actors.find((a) => a.studentDbId === studentId);
    if (actor) {
      actor.animState = 'sitting_idle';
      actor.seatCode = String(visitRow.assigned_seat_code);
      upsertLiveActor(actor);
      emitSocketEvent('student_seated', actor);
    }
    res.json({ ok: true, isSeated: true, seatCode: String(visitRow.assigned_seat_code) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/visits/stand-up', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    if (!studentId) {
      res.status(400).json({ error: 'studentId is required' });
      return;
    }

    await pool.query(
      `UPDATE library_visits SET is_seated = 0 WHERE student_id = ? AND visit_status = 'active'`,
      [studentId]
    );

    const actors = getLiveActors();
    const actor = actors.find((a) => a.studentDbId === studentId);
    if (actor) {
      actor.animState = 'idle';
      upsertLiveActor(actor);
      emitSocketEvent('actor_state_updated', actor);
    }
    res.json({ ok: true, isSeated: false });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 4. SEATS APIs (Transactional booking with FOR UPDATE lock)
const SEAT_SELECT_SQL = `
  SELECT
    se.*,
    fl.floor_number,
    z.zone_code,
    z.name AS zone_name,
    sb.student_id AS occupied_student_id,
    st.full_name AS occupied_full_name
  FROM seats se
  JOIN floors fl ON fl.id = se.floor_id
  JOIN library_zones z ON z.id = se.zone_id
  LEFT JOIN seat_bookings sb ON sb.seat_id = se.id AND sb.status = 'active'
  LEFT JOIN students st ON st.id = sb.student_id
`;

function mapSeatRow(r: RowDataPacket) {
  return {
    id: Number(r.id),
    seatCode: String(r.seat_code),
    floorId: Number(r.floor_id),
    floorNumber: (Number(r.floor_number) === 2 ? 2 : 1) as 1 | 2,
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
    occupiedByStudentId: r.occupied_student_id
      ? Number(r.occupied_student_id)
      : null,
    occupiedByDisplayName: r.occupied_full_name
      ? toPublicFirstName(String(r.occupied_full_name))
      : null,
  };
}

studentFlowRoutes.get('/seats', async (req, res) => {
  try {
    const floorId = req.query.floorId ? Number(req.query.floorId) : null;
    const [rows] = await pool.query<RowDataPacket[]>(
      floorId
        ? `${SEAT_SELECT_SQL} WHERE fl.floor_number = ? ORDER BY se.seat_code ASC`
        : `${SEAT_SELECT_SQL} ORDER BY fl.floor_number ASC, se.seat_code ASC`,
      floorId ? [floorId] : []
    );
    res.json(rows.map(mapSeatRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.get('/seats/availability', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         fl.floor_number,
         COUNT(*) AS total,
         SUM(CASE WHEN se.status = 'available' THEN 1 ELSE 0 END) AS available,
         SUM(CASE WHEN se.status = 'occupied' THEN 1 ELSE 0 END) AS occupied,
         SUM(CASE WHEN se.status = 'reserved' THEN 1 ELSE 0 END) AS reserved,
         SUM(CASE WHEN se.status = 'maintenance' THEN 1 ELSE 0 END) AS maintenance
       FROM seats se
       JOIN floors fl ON fl.id = se.floor_id
       GROUP BY fl.floor_number
       ORDER BY fl.floor_number ASC`
    );
    res.json(
      rows.map((r) => ({
        floorNumber: Number(r.floor_number),
        total: Number(r.total),
        available: Number(r.available),
        occupied: Number(r.occupied),
        reserved: Number(r.reserved),
        maintenance: Number(r.maintenance),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.get('/seats/student/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SEAT_SELECT_SQL} WHERE sb.student_id = ? AND sb.status = 'active' LIMIT 1`,
      [studentId]
    );
    res.json({ seat: rows[0] ? mapSeatRow(rows[0]) : null });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Concurrency-safe Seat Booking with MySQL Transaction & Row Lock
studentFlowRoutes.post('/seats/book', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    const seatIdInput = Number(req.body?.seatId || 0);
    const seatCodeInput = String(req.body?.seatCode || '').trim().toUpperCase();

    if (!studentId || (!seatIdInput && !seatCodeInput)) {
      res.status(400).json({ error: 'studentId and seatId or seatCode are required.' });
      return;
    }

    await conn.beginTransaction();

    // 1. Verify active visit
    const [visitRows] = await conn.query<RowDataPacket[]>(
      `SELECT v.*, st.student_code, st.full_name, st.avatar_color
       FROM library_visits v
       JOIN students st ON st.id = v.student_id
       WHERE v.student_id = ? AND v.visit_status = 'active'
       LIMIT 1 FOR UPDATE`,
      [studentId]
    );
    const visit = visitRows[0];
    if (!visit) {
      await conn.rollback();
      res.status(403).json({
        error: 'Please check in at the Student Entry Desk before booking a seat.',
      });
      return;
    }

    // 2. Lock target seat row FOR UPDATE
    const [seatRows] = await conn.query<RowDataPacket[]>(
      seatIdInput
        ? `SELECT se.*, fl.floor_number, z.zone_code, z.name AS zone_name
           FROM seats se
           JOIN floors fl ON fl.id = se.floor_id
           JOIN library_zones z ON z.id = se.zone_id
           WHERE se.id = ? LIMIT 1 FOR UPDATE`
        : `SELECT se.*, fl.floor_number, z.zone_code, z.name AS zone_name
           FROM seats se
           JOIN floors fl ON fl.id = se.floor_id
           JOIN library_zones z ON z.id = se.zone_id
           WHERE se.seat_code = ? LIMIT 1 FOR UPDATE`,
      [seatIdInput || seatCodeInput]
    );
    const targetSeat = seatRows[0];
    if (!targetSeat) {
      await conn.rollback();
      res.status(404).json({ error: 'Seat not found.' });
      return;
    }

    if (targetSeat.status === 'maintenance') {
      await conn.rollback();
      res.status(409).json({ error: 'This seat is currently under maintenance.' });
      return;
    }

    // Check if another active booking holds this seat
    const [activeHolderRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM seat_bookings WHERE seat_id = ? AND status = 'active' FOR UPDATE`,
      [targetSeat.id]
    );
    if (
      targetSeat.status !== 'available' ||
      (activeHolderRows[0] && Number(activeHolderRows[0].student_id) !== studentId)
    ) {
      await conn.rollback();
      res.status(409).json({
        error: 'Sorry, this seat was just booked. Please choose another seat.',
      });
      return;
    }

    // 3. Release any previous seat held by this student's active visit
    const [prevBookings] = await conn.query<RowDataPacket[]>(
      `SELECT sb.*, se.seat_code, fl.floor_number
       FROM seat_bookings sb
       JOIN seats se ON se.id = sb.seat_id
       JOIN floors fl ON fl.id = se.floor_id
       WHERE sb.visit_id = ? AND sb.status = 'active' FOR UPDATE`,
      [visit.id]
    );
    const releasedPrev: Array<{ seatId: number; seatCode: string; floorNumber: number }> = [];
    for (const prev of prevBookings) {
      if (Number(prev.seat_id) === Number(targetSeat.id)) {
        // Already booked this exact seat
        await conn.commit();
        res.json({ seat: mapSeatRow(targetSeat), bookingId: Number(prev.id) });
        return;
      }
      await conn.query(
        `UPDATE seat_bookings SET status = 'released', release_time = CURRENT_TIMESTAMP WHERE id = ?`,
        [prev.id]
      );
      await conn.query(`UPDATE seats SET status = 'available' WHERE id = ?`, [
        prev.seat_id,
      ]);
      releasedPrev.push({
        seatId: Number(prev.seat_id),
        seatCode: String(prev.seat_code),
        floorNumber: Number(prev.floor_number),
      });
    }

    // 4. Book the new seat
    const [bookRes] = await conn.query(
      `INSERT INTO seat_bookings (visit_id, student_id, seat_id, status) VALUES (?, ?, ?, 'active')`,
      [visit.id, studentId, targetSeat.id]
    );
    await conn.query(`UPDATE seats SET status = 'occupied' WHERE id = ?`, [
      targetSeat.id,
    ]);
    await conn.query(
      `INSERT INTO activity_logs (actor_type, actor_id, action, details) VALUES ('student', ?, 'SEAT_BOOKED', ?)`,
      [
        String(visit.student_code),
        `Booked seat ${targetSeat.seat_code} on Floor ${targetSeat.floor_number}`,
      ]
    );

    await conn.commit();

    for (const prev of releasedPrev) {
      emitSocketEvent('seat_released', {
        seatId: prev.seatId,
        seatCode: prev.seatCode,
        floorNumber: prev.floorNumber,
        status: 'available',
      });
    }

    const mappedSeat = {
      ...mapSeatRow(targetSeat),
      status: 'occupied' as const,
      occupiedByStudentId: studentId,
      occupiedByDisplayName: toPublicFirstName(String(visit.full_name)),
    };

    const floorNum: 1 | 2 = Number(targetSeat.floor_number) === 2 ? 2 : 1;
    const actor = {
      studentDbId: studentId,
      studentCode: String(visit.student_code),
      displayName: toPublicFirstName(String(visit.full_name)),
      avatarColor: String(visit.avatar_color || '#06b6d4'),
      floorNumber: floorNum,
      position: {
        x: Number(targetSeat.position_x),
        y: getFloorY(floorNum),
        z: Number(targetSeat.position_z),
      },
      yaw: Number(targetSeat.facing_yaw),
      seatId: Number(targetSeat.id),
      seatCode: String(targetSeat.seat_code),
      animState: 'walking' as const,
    };
    upsertLiveActor(actor);

    emitSocketEvent('seat_booked', mappedSeat);

    res.json({
      bookingId: (bookRes as { insertId: number }).insertId,
      seat: mappedSeat,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

studentFlowRoutes.post('/seats/release', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT sb.*, se.seat_code, fl.floor_number
       FROM seat_bookings sb
       JOIN seats se ON se.id = sb.seat_id
       JOIN floors fl ON fl.id = se.floor_id
       WHERE sb.student_id = ? AND sb.status = 'active' FOR UPDATE`,
      [studentId]
    );
    for (const r of rows) {
      await conn.query(
        `UPDATE seat_bookings SET status = 'released', release_time = CURRENT_TIMESTAMP WHERE id = ?`,
        [r.id]
      );
      await conn.query(`UPDATE seats SET status = 'available' WHERE id = ?`, [
        r.seat_id,
      ]);
      emitSocketEvent('seat_released', {
        seatId: Number(r.seat_id),
        seatCode: String(r.seat_code),
        floorNumber: Number(r.floor_number),
        status: 'available',
      });
    }
    await conn.commit();
    res.json({ released: rows.length });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// Student Dashboard aggregated data
studentFlowRoutes.get('/student/dashboard/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [stuRows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM students WHERE id = ? LIMIT 1',
      [studentId]
    );
    const stu = stuRows[0];
    if (!stu) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const [
      [visitRows],
      [borrowRows],
      [resRows],
      [fineRows],
      [searchRows],
    ] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT v.*, se.seat_code, fl.floor_number
         FROM library_visits v
         LEFT JOIN seat_bookings sb ON sb.visit_id = v.id
         LEFT JOIN seats se ON se.id = sb.seat_id
         LEFT JOIN floors fl ON fl.id = se.floor_id
         WHERE v.student_id = ?
         ORDER BY v.entry_time DESC LIMIT 20`,
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT br.*, b.book_code, b.title AS book_title
         FROM borrow_records br
         JOIN books b ON b.id = br.book_id
         WHERE br.student_id = ?
         ORDER BY br.issue_date DESC`,
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT r.*, b.book_code, b.title AS book_title
         FROM reservations r
         JOIN books b ON b.id = r.book_id
         WHERE r.student_id = ?
         ORDER BY r.requested_at DESC`,
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT f.*, br.record_code, b.title AS book_title
         FROM fines f
         JOIN borrow_records br ON br.id = f.borrow_record_id
         JOIN books b ON b.id = br.book_id
         WHERE f.student_id = ?
         ORDER BY f.created_at DESC`,
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT sh.*, b.book_code, b.title AS matched_title
         FROM search_history sh
         LEFT JOIN books b ON b.id = sh.matched_book_id
         WHERE sh.student_id = ?
         ORDER BY sh.created_at DESC LIMIT 15`,
        [studentId]
      ),
    ]);

    res.json({
      student: {
        id: Number(stu.id),
        studentId: String(stu.student_code),
        uid: `stu-${stu.id}`,
        name: String(stu.full_name),
        usn: String(stu.usn),
        department: String(stu.department),
        branch: String(stu.branch),
        semester: Number(stu.semester),
        email: String(stu.email),
        avatarColor: String(stu.avatar_color || '#06b6d4'),
        favoriteBookIds: stu.favorite_books_json
          ? (JSON.parse(String(stu.favorite_books_json)) as string[])
          : [],
        recentlyViewedIds: stu.recent_books_json
          ? (JSON.parse(String(stu.recent_books_json)) as string[])
          : [],
      },
      visitHistory: visitRows.map((v) => ({
        id: Number(v.id),
        entryTime: new Date(v.entry_time as string).toISOString(),
        exitTime: v.exit_time
          ? new Date(v.exit_time as string).toISOString()
          : null,
        visitStatus: v.visit_status,
        seatCode: v.seat_code ? String(v.seat_code) : null,
        floorNumber: v.floor_number ? Number(v.floor_number) : null,
      })),
      borrowRecords: borrowRows.map((r) => ({
        recordId: String(r.record_code),
        bookId: String(r.book_code),
        studentId: String(stu.student_code),
        studentName: String(stu.full_name),
        bookTitle: String(r.book_title),
        issueDate: String(r.issue_date).slice(0, 10),
        dueDate: String(r.due_date).slice(0, 10),
        returnDate: r.return_date ? String(r.return_date).slice(0, 10) : undefined,
        renewCount: Number(r.renew_count),
        status: r.status,
        fineAmount: Number(r.fine_amount),
      })),
      reservations: resRows.map((r) => ({
        reservationId: String(r.reservation_code),
        bookId: String(r.book_code),
        bookTitle: String(r.book_title),
        studentId: String(stu.student_code),
        studentName: String(stu.full_name),
        requestedAt: new Date(r.requested_at as string).toISOString(),
        expiresAt: new Date(r.expires_at as string).toISOString(),
        status: r.status,
      })),
      fines: fineRows.map((f) => ({
        fineId: String(f.fine_code),
        studentId: String(stu.student_code),
        studentName: String(stu.full_name),
        recordId: String(f.record_code),
        bookTitle: String(f.book_title),
        amount: Number(f.amount),
        reason: String(f.reason),
        status: f.status,
        createdAt: new Date(f.created_at as string).toISOString(),
      })),
      searchHistory: searchRows.map((s) => ({
        searchId: String(s.search_code),
        query: String(s.query_text),
        matchedBookId: s.book_code ? String(s.book_code) : undefined,
        matchedTitle: s.matched_title ? String(s.matched_title) : undefined,
        timestamp: new Date(s.created_at as string).toISOString(),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/student/fines/:fineCode/pay', async (req, res) => {
  try {
    await pool.query(
      `UPDATE fines SET status = 'paid' WHERE fine_code = ?`,
      [req.params.fineCode]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/student/borrow/:recordCode/renew', async (req, res) => {
  try {
    await pool.query(
      `UPDATE borrow_records
       SET due_date = DATE_ADD(due_date, INTERVAL 7 DAY), renew_count = renew_count + 1, status = 'active'
       WHERE record_code = ? AND status != 'returned'`,
      [req.params.recordCode]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/student/books/:bookCode/reserve', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 1);
    const [bookRows] = await pool.query<RowDataPacket[]>(
      'SELECT id, available_copies FROM books WHERE book_code = ? LIMIT 1',
      [req.params.bookCode]
    );
    const book = bookRows[0];
    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    const resCode = `RES-${Math.floor(1000 + Math.random() * 9000)}`;
    const status = Number(book.available_copies) > 0 ? 'ready' : 'pending';
    await pool.query(
      `INSERT INTO reservations (reservation_code, book_id, student_id, expires_at, status)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 3 DAY), ?)`,
      [resCode, book.id, studentId, status]
    );
    res.status(201).json({ reservationCode: resCode, status });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/student/reservations/:code/cancel', async (req, res) => {
  try {
    await pool.query(
      `UPDATE reservations SET status = 'cancelled' WHERE reservation_code = ?`,
      [req.params.code]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

studentFlowRoutes.post('/student/favorites/:bookCode', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 1);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT favorite_books_json FROM students WHERE id = ? LIMIT 1',
      [studentId]
    );
    const current: string[] = rows[0]?.favorite_books_json
      ? (JSON.parse(String(rows[0].favorite_books_json)) as string[])
      : [];
    const code = req.params.bookCode;
    const next = current.includes(code)
      ? current.filter((x) => x !== code)
      : [code, ...current];
    await pool.query(
      'UPDATE students SET favorite_books_json = ? WHERE id = ?',
      [JSON.stringify(next), studentId]
    );
    res.json({ favoriteBookIds: next });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
