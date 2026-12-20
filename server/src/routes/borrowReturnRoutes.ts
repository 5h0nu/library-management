import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import {
  getLibrarySettingsFromDb,
  listEmailNotificationsForStudent,
  retryBorrowEmailByReceipt,
  sendAndRecordBorrowEmail,
  sendAndRecordReturnEmail,
  sendDueOrOverdueEmail,
  verifySmtpConnection,
} from '../../../backend/src/services/emailService.js';
import { pool } from '../db/pool.js';
import { emitSocketEvent, getLiveActors, upsertLiveActor } from '../realtime/liveState.js';
import { requireAdmin } from '../utils/auth.js';

export const borrowReturnRoutes = Router();

function computeDueDateIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, days));
  return d.toISOString().slice(0, 10);
}

// 1. HOLD BOOK AT BOOKSHELF (Transactional physical copy lock)
borrowReturnRoutes.post('/books/:id/hold', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const bookKey = req.params.id;
    const studentId = Number(req.body?.studentId || 0);
    if (!studentId) {
      res.status(400).json({ error: 'Valid studentId is required. Please check in first.' });
      return;
    }

    await conn.beginTransaction();

    // Verify active visit
    const [visitRows] = await conn.query<RowDataPacket[]>(
      `SELECT v.id, st.student_code, st.full_name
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
        error: 'Please check in at the Student Entry Desk before taking a book.',
      });
      return;
    }

    // Lock book row
    const [bookRows] = await conn.query<RowDataPacket[]>(
      `SELECT b.*, bs.shelf_code, fl.floor_number
       FROM books b
       LEFT JOIN book_locations bl ON bl.book_id = b.id
       LEFT JOIN bookshelves bs ON bs.id = bl.bookshelf_id
       LEFT JOIN floors fl ON fl.id = bs.floor_id
       WHERE b.book_code = ? OR b.id = ?
       LIMIT 1 FOR UPDATE`,
      [bookKey, Number(bookKey) || 0]
    );
    const book = bookRows[0];
    if (!book) {
      await conn.rollback();
      res.status(404).json({ error: 'Book not found.' });
      return;
    }

    // Lock first AVAILABLE physical copy
    const [copyRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM book_copies
       WHERE book_id = ? AND status = 'AVAILABLE'
       ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      [book.id]
    );
    const copy = copyRows[0];
    if (!copy || Number(book.available_copies) <= 0) {
      await conn.rollback();
      res.status(409).json({
        error: 'Sorry, no available physical copies remain on the shelf right now.',
      });
      return;
    }

    await conn.query(
      `UPDATE book_copies SET status = 'HELD_BY_STUDENT' WHERE id = ?`,
      [copy.id]
    );
    await conn.query(
      `UPDATE books SET available_copies = GREATEST(0, available_copies - 1) WHERE id = ?`,
      [book.id]
    );

    const [holdRes] = await conn.query(
      `INSERT INTO student_book_holds (student_id, visit_id, book_copy_id, status)
       VALUES (?, ?, ?, 'ACTIVE')`,
      [studentId, visit.id, copy.id]
    );

    await conn.query(
      `INSERT INTO library_activity_history (student_id, visit_id, activity_type, entity_type, entity_id, description)
       VALUES (?, ?, 'BOOK_HOLD', 'book_copy', ?, ?)`,
      [
        studentId,
        visit.id,
        String(copy.copy_code),
        `Picked up "${book.title}" (${copy.copy_code}) from shelf ${book.shelf_code}`,
      ]
    );

    const [cntRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM student_book_holds WHERE student_id = ? AND status = 'ACTIVE'`,
      [studentId]
    );
    const carriedCount = Number(cntRows[0]?.cnt ?? 1);

    await conn.commit();

    const actor = getLiveActors().find((a) => a.studentDbId === studentId);
    if (actor) {
      actor.carriedCount = carriedCount;
      upsertLiveActor(actor);
      emitSocketEvent('actor_state_updated', actor);
    }

    emitSocketEvent('book_inventory_updated', {
      bookId: String(book.book_code),
      availableCopies: Math.max(0, Number(book.available_copies) - 1),
    });

    const borrowDays = Number(book.borrow_days || 7);
    res.status(201).json({
      holdId: (holdRes as { insertId: number }).insertId,
      bookCopyId: Number(copy.id),
      copyCode: String(copy.copy_code),
      bookDbId: Number(book.id),
      bookId: String(book.book_code),
      title: String(book.title),
      author: String(book.author),
      isbn: String(book.isbn),
      coverUrl: String(book.cover_url || ''),
      coverColor: String(book.cover_color || '#0284c7'),
      shelfId: String(book.shelf_code || 'F1-A01'),
      floorNumber: (Number(book.floor_number) === 2 ? 2 : 1) as 1 | 2,
      rentalFee: Number(book.rental_fee ?? 20),
      borrowDays,
      lateFeePerDay: Number(book.late_fee_per_day ?? 5),
      dueDate: computeDueDateIso(borrowDays),
      heldAt: new Date().toISOString(),
      status: 'ACTIVE',
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 2. GET HELD BOOKS FOR STUDENT (survives page refresh)
borrowReturnRoutes.get('/books/held/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         h.id AS hold_id,
         h.held_at,
         h.status,
         bc.id AS book_copy_id,
         bc.copy_code,
         b.id AS book_db_id,
         b.book_code,
         b.title,
         b.author,
         b.isbn,
         b.cover_url,
         b.cover_color,
         b.rental_fee,
         b.borrow_days,
         b.late_fee_per_day,
         bs.shelf_code,
         fl.floor_number
       FROM student_book_holds h
       JOIN book_copies bc ON bc.id = h.book_copy_id
       JOIN books b ON b.id = bc.book_id
       LEFT JOIN book_locations bl ON bl.book_id = b.id
       LEFT JOIN bookshelves bs ON bs.id = bl.bookshelf_id
       LEFT JOIN floors fl ON fl.id = bs.floor_id
       WHERE h.student_id = ? AND h.status = 'ACTIVE'
       ORDER BY h.held_at ASC`,
      [studentId]
    );

    res.json(
      rows.map((r) => {
        const borrowDays = Number(r.borrow_days || 7);
        return {
          holdId: Number(r.hold_id),
          bookCopyId: Number(r.book_copy_id),
          copyCode: String(r.copy_code),
          bookDbId: Number(r.book_db_id),
          bookId: String(r.book_code),
          title: String(r.title),
          author: String(r.author),
          isbn: String(r.isbn),
          coverUrl: String(r.cover_url || ''),
          coverColor: String(r.cover_color || '#0284c7'),
          shelfId: String(r.shelf_code || 'F1-A01'),
          floorNumber: (Number(r.floor_number) === 2 ? 2 : 1) as 1 | 2,
          rentalFee: Number(r.rental_fee ?? 20),
          borrowDays,
          lateFeePerDay: Number(r.late_fee_per_day ?? 5),
          dueDate: computeDueDateIso(borrowDays),
          heldAt: new Date(r.held_at as string).toISOString(),
          status: r.status,
        };
      })
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 3. RELEASE HELD BOOK (Cancel hold & return physical copy to AVAILABLE)
borrowReturnRoutes.post('/books/release-hold', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    const holdId = Number(req.body?.holdId || 0);
    if (!studentId || !holdId) {
      res.status(400).json({ error: 'studentId and holdId are required.' });
      return;
    }

    await conn.beginTransaction();

    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT h.*, bc.book_id, bc.copy_code, b.book_code, b.available_copies
       FROM student_book_holds h
       JOIN book_copies bc ON bc.id = h.book_copy_id
       JOIN books b ON b.id = bc.book_id
       WHERE h.id = ? AND h.student_id = ? AND h.status = 'ACTIVE'
       LIMIT 1 FOR UPDATE`,
      [holdId, studentId]
    );
    const hold = rows[0];
    if (!hold) {
      await conn.rollback();
      res.status(404).json({ error: 'Active book hold not found.' });
      return;
    }

    await conn.query(
      `UPDATE student_book_holds SET status = 'RELEASED', released_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [hold.id]
    );
    await conn.query(
      `UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ?`,
      [hold.book_copy_id]
    );
    await conn.query(
      `UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = ?`,
      [hold.book_id]
    );
    await conn.query(
      `INSERT INTO library_activity_history (student_id, visit_id, activity_type, entity_type, entity_id, description)
       VALUES (?, ?, 'BOOK_HOLD_RELEASED', 'book_copy', ?, 'Returned held book before borrowing')`,
      [studentId, hold.visit_id, String(hold.copy_code)]
    );

    const [cntRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM student_book_holds WHERE student_id = ? AND status = 'ACTIVE'`,
      [studentId]
    );
    const carriedCount = Number(cntRows[0]?.cnt ?? 0);

    await conn.commit();

    const actor = getLiveActors().find((a) => a.studentDbId === studentId);
    if (actor) {
      actor.carriedCount = carriedCount;
      upsertLiveActor(actor);
      emitSocketEvent('actor_state_updated', actor);
    }

    emitSocketEvent('book_inventory_updated', {
      bookId: String(hold.book_code),
      availableCopies: Number(hold.available_copies) + 1,
    });

    res.json({ released: true, holdId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 4. EXIT VERIFICATION PRE-CHECK
borrowReturnRoutes.post('/visits/exit-verification', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    if (!studentId) {
      res.status(400).json({ error: 'studentId required.' });
      return;
    }

    const [[stuRows], [visitRows], [heldRows]] = await Promise.all([
      pool.query<RowDataPacket[]>(
        'SELECT id, student_code, usn, full_name, department, branch, semester FROM students WHERE id = ? LIMIT 1',
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT v.*, se.seat_code, fl.floor_number
         FROM library_visits v
         LEFT JOIN seat_bookings sb ON sb.visit_id = v.id AND sb.status = 'active'
         LEFT JOIN seats se ON se.id = sb.seat_id
         LEFT JOIN floors fl ON fl.id = se.floor_id
         WHERE v.student_id = ? AND v.visit_status = 'active'
         LIMIT 1`,
        [studentId]
      ),
      pool.query<RowDataPacket[]>(
        `SELECT h.id AS hold_id, bc.copy_code, b.book_code, b.title, b.author, b.rental_fee, b.borrow_days
         FROM student_book_holds h
         JOIN book_copies bc ON bc.id = h.book_copy_id
         JOIN books b ON b.id = bc.book_id
         WHERE h.student_id = ? AND h.status = 'ACTIVE'`,
        [studentId]
      ),
    ]);

    const stu = stuRows[0];
    const visit = visitRows[0];
    if (!stu || !visit) {
      res.status(404).json({ error: 'Active library visit not found.' });
      return;
    }

    const heldBooks = heldRows.map((h) => ({
      holdId: Number(h.hold_id),
      copyCode: String(h.copy_code),
      bookId: String(h.book_code),
      title: String(h.title),
      author: String(h.author),
      rentalFee: Number(h.rental_fee ?? 20),
      borrowDays: Number(h.borrow_days || 7),
      dueDate: computeDueDateIso(Number(h.borrow_days || 7)),
    }));

    const totalRentalFee = heldBooks.reduce((s, b) => s + b.rentalFee, 0);

    res.json({
      student: {
        id: Number(stu.id),
        name: String(stu.full_name),
        usn: String(stu.usn),
        department: String(stu.department),
        branch: String(stu.branch),
      },
      visit: {
        id: Number(visit.id),
        entryTime: new Date(visit.entry_time as string).toISOString(),
        currentTime: new Date().toISOString(),
        seatCode: visit.seat_code ? String(visit.seat_code) : null,
        floorNumber: visit.floor_number ? Number(visit.floor_number) : null,
      },
      heldBooks,
      totalRentalFee,
      canExitWithoutBorrowing: heldBooks.length === 0,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 5. CONFIRM BORROWING & RENTAL PAYMENT (Transactional + Idempotent)
borrowReturnRoutes.post('/borrow/confirm', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    const paymentMethod =
      String(req.body?.paymentMethod || 'CASH').toUpperCase() === 'ONLINE_DEMO'
        ? 'ONLINE_DEMO'
        : 'CASH';
    const idempotencyKey =
      String(req.body?.idempotencyKey || '').trim() ||
      `borrow-${studentId}-${Date.now()}`;
    const holdIdsInput = Array.isArray(req.body?.holdIds)
      ? (req.body.holdIds as number[]).map(Number)
      : null;

    if (!studentId) {
      res.status(400).json({ error: 'Valid studentId required.' });
      return;
    }

    await conn.beginTransaction();

    // Idempotency guard
    const [existingPayRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM payments WHERE idempotency_key = ? LIMIT 1`,
      [idempotencyKey]
    );
    if (existingPayRows[0]) {
      const meta = existingPayRows[0].payment_metadata
        ? (JSON.parse(String(existingPayRows[0].payment_metadata)) as Record<string, unknown>)
        : null;
      await conn.commit();
      if (meta?.receipt) {
        res.json({ idempotentReplay: true, receipt: meta.receipt });
        return;
      }
    }

    const [stuRows] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM students WHERE id = ? LIMIT 1',
      [studentId]
    );
    const [visitRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM library_visits WHERE student_id = ? AND visit_status = 'active' LIMIT 1 FOR UPDATE`,
      [studentId]
    );
    const stu = stuRows[0];
    const visit = visitRows[0];
    if (!stu || !visit) {
      await conn.rollback();
      res.status(404).json({ error: 'Active student visit not found.' });
      return;
    }

    const [holdRows] = await conn.query<RowDataPacket[]>(
      `SELECT
         h.id AS hold_id,
         h.book_copy_id,
         bc.copy_code,
         bc.book_id,
         b.book_code,
         b.title,
         b.author,
         b.isbn,
         b.rental_fee,
         b.borrow_days
       FROM student_book_holds h
       JOIN book_copies bc ON bc.id = h.book_copy_id
       JOIN books b ON b.id = bc.book_id
       WHERE h.student_id = ? AND h.status = 'ACTIVE'
       FOR UPDATE`,
      [studentId]
    );

    const selectedHolds = holdIdsInput
      ? holdRows.filter((h) => holdIdsInput.includes(Number(h.hold_id)))
      : holdRows;

    if (selectedHolds.length === 0) {
      await conn.rollback();
      res.status(400).json({ error: 'No active held books found to borrow.' });
      return;
    }

    const receiptNumber = `RCP-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;
    const transactionId = `TXN-RNT-${Date.now()}-${Math.floor(
      100 + Math.random() * 900
    )}`;

    let totalRentalPaid = 0;
    const receiptItems: Array<{
      recordCode: string;
      bookId: string;
      copyCode: string;
      title: string;
      author: string;
      rentalFee: number;
      borrowDays: number;
      dueDate: string;
    }> = [];

    let firstBorrowDbId: number | null = null;

    for (const h of selectedHolds) {
      const rentalFee = Number(h.rental_fee ?? 20);
      const borrowDays = Number(h.borrow_days || 7);
      const dueDate = computeDueDateIso(borrowDays);
      const recordCode = `BRW-${Math.floor(10000 + Math.random() * 89999)}`;

      const [brRes] = await conn.query(
        `INSERT INTO borrow_records
         (record_code, book_id, book_copy_id, visit_id, student_id, issue_date, borrowed_at, due_date, rental_fee, late_fine, damage_fee, total_paid, receipt_number, payment_status, payment_method, status, fine_amount)
         VALUES (?, ?, ?, ?, ?, CURDATE(), NOW(), ?, ?, 0, 0, ?, ?, 'PAID', ?, 'active', 0)`,
        [
          recordCode,
          h.book_id,
          h.book_copy_id,
          visit.id,
          studentId,
          dueDate,
          rentalFee,
          rentalFee,
          receiptNumber,
          paymentMethod,
        ]
      );
      const brDbId = (brRes as { insertId: number }).insertId;
      if (!firstBorrowDbId) firstBorrowDbId = brDbId;

      await conn.query(
        `UPDATE student_book_holds SET status = 'CONVERTED', released_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [h.hold_id]
      );
      await conn.query(
        `UPDATE book_copies SET status = 'BORROWED' WHERE id = ?`,
        [h.book_copy_id]
      );
      await conn.query(
        `UPDATE books SET borrow_count = borrow_count + 1 WHERE id = ?`,
        [h.book_id]
      );

      totalRentalPaid += rentalFee;
      receiptItems.push({
        recordCode,
        bookId: String(h.book_code),
        copyCode: String(h.copy_code),
        title: String(h.title),
        author: String(h.author),
        rentalFee,
        borrowDays,
        dueDate,
      });
    }

    const borrowedIso = new Date().toISOString();
    const receipt = {
      receiptNumber,
      transactionId,
      paymentMethod,
      studentName: String(stu.full_name),
      usn: String(stu.usn),
      department: String(stu.department),
      borrowedAt: borrowedIso,
      totalRentalPaid,
      items: receiptItems,
    };

    const emailItems = selectedHolds.map((h, idx) => ({
      ...receiptItems[idx],
      isbn: String(h.isbn || 'N/A'),
      borrowedAt: borrowedIso,
    }));

    await conn.query(
      `INSERT INTO payments
       (student_id, borrow_record_id, payment_type, payment_method, amount, transaction_id, idempotency_key, payment_status, payment_metadata)
       VALUES (?, ?, 'RENTAL', ?, ?, ?, ?, 'PAID', ?)`,
      [
        studentId,
        firstBorrowDbId,
        paymentMethod,
        totalRentalPaid,
        transactionId,
        idempotencyKey,
        JSON.stringify({ receipt }),
      ]
    );

    await conn.query(
      `INSERT INTO library_activity_history (student_id, visit_id, activity_type, entity_type, entity_id, description)
       VALUES (?, ?, 'BORROW_CONFIRMED', 'receipt', ?, ?)`,
      [
        studentId,
        visit.id,
        receiptNumber,
        `Borrowed ${receiptItems.length} book(s) via ${paymentMethod}, rental ₹${totalRentalPaid}`,
      ]
    );

    await conn.commit();

    const actor = getLiveActors().find((a) => a.studentDbId === studentId);
    if (actor) {
      actor.carriedCount = 0;
      upsertLiveActor(actor);
      emitSocketEvent('actor_state_updated', actor);
    }
    emitSocketEvent('book_inventory_updated', { refresh: true });

    // Dispatch automated borrowing confirmation email ONLY after MySQL commit succeeds.
    // Failure or missing SMTP config never cancels or rolls back the committed borrow.
    let emailDelivery;
    try {
      emailDelivery = await sendAndRecordBorrowEmail({
        studentDbId: studentId,
        visitId: Number(visit.id),
        studentName: String(stu.full_name),
        usn: String(stu.usn),
        department: String(stu.department),
        semester: Number(stu.semester || 1),
        recipientEmail: String(stu.email || ''),
        receiptNumber,
        transactionId,
        paymentMethod,
        paymentStatus: 'PAID',
        borrowedAt: borrowedIso,
        totalRentalPaid,
        items: emailItems,
      });
    } catch (emailErr) {
      emailDelivery = {
        status: 'FAILED' as const,
        receiptNumber,
        recipientEmail: String(stu.email || ''),
        errorMessage: emailErr instanceof Error ? emailErr.message : String(emailErr),
        sentAt: null,
      };
    }

    res.status(201).json({
      receipt: {
        ...receipt,
        emailDelivery,
      },
      emailDelivery,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 6. STUDENT BORROWING & HISTORY + RECEIPT
borrowReturnRoutes.get('/borrow/student/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title AS book_title,
         b.author AS book_author,
         b.late_fee_per_day,
         bc.copy_code,
         st.student_code,
         st.full_name AS student_name
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.student_id = ? AND br.status IN ('active', 'overdue', 'damaged')
       ORDER BY br.id DESC`,
      [studentId]
    );
    res.json(rows.map(mapBorrowRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/borrow/history/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const statusFilter = String(req.query.status || 'all').toLowerCase();
    const whereExtra =
      statusFilter && statusFilter !== 'all' ? 'AND br.status = ?' : '';
    const params: Array<number | string> = [studentId];
    if (whereExtra) params.push(statusFilter);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title AS book_title,
         b.author AS book_author,
         b.late_fee_per_day,
         bc.copy_code,
         st.student_code,
         st.full_name AS student_name,
         st.usn AS student_usn
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.student_id = ? ${whereExtra}
       ORDER BY br.id DESC`,
      params
    );
    res.json(rows.map(mapBorrowRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/borrow/:borrowId/receipt', async (req, res) => {
  try {
    const key = req.params.borrowId;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title AS book_title,
         b.author AS book_author,
         bc.copy_code,
         st.full_name,
         st.usn,
         st.department
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.record_code = ? OR br.id = ?
       LIMIT 1`,
      [key, Number(key) || 0]
    );
    const r = rows[0];
    if (!r) {
      res.status(404).json({ error: 'Borrow record not found.' });
      return;
    }
    res.json({
      receiptNumber: String(r.receipt_number || `RCP-${r.record_code}`),
      recordCode: String(r.record_code),
      studentName: String(r.full_name),
      usn: String(r.usn),
      department: String(r.department),
      bookId: String(r.book_code),
      copyCode: String(r.copy_code || ''),
      bookTitle: String(r.book_title),
      bookAuthor: String(r.book_author),
      issueDate: String(r.issue_date).slice(0, 10),
      dueDate: String(r.due_date).slice(0, 10),
      returnDate: r.return_date ? String(r.return_date).slice(0, 10) : null,
      rentalFee: Number(r.rental_fee ?? 0),
      lateFine: Number(r.late_fine ?? 0),
      damageFee: Number(r.damage_fee ?? 0),
      totalPaid: Number(r.total_paid ?? 0),
      paymentMethod: String(r.payment_method || 'CASH'),
      paymentStatus: String(r.payment_status || 'PAID'),
      status: String(r.status),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 7. RETURNS: ELIGIBLE BOOKS & FINE CALCULATION
borrowReturnRoutes.get('/returns/eligible/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title,
         b.author,
         b.cover_url,
         b.cover_color,
         b.late_fee_per_day,
         bc.copy_code,
         GREATEST(0, DATEDIFF(CURDATE(), br.due_date)) AS computed_late_days
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.student_id = ? AND br.status IN ('active', 'overdue', 'damaged')
       ORDER BY br.due_date ASC`,
      [studentId]
    );

    res.json(
      rows.map((r) => {
        const lateDays = Number(r.computed_late_days || 0);
        const lateFeePerDay = Number(r.late_fee_per_day ?? 5);
        const lateFine = lateDays * lateFeePerDay;
        const damageFee = Number(r.damage_fee || 0);
        return {
          borrowId: Number(r.id),
          recordCode: String(r.record_code),
          bookCopyId: Number(r.book_copy_id || 0),
          copyCode: String(r.copy_code || `${r.book_code}-C01`),
          bookId: String(r.book_code),
          title: String(r.title),
          author: String(r.author),
          coverUrl: String(r.cover_url || ''),
          coverColor: String(r.cover_color || '#0284c7'),
          borrowedAt: String(r.issue_date).slice(0, 10),
          dueDate: String(r.due_date).slice(0, 10),
          rentalFeePaid: Number(r.rental_fee ?? 0),
          lateDays,
          lateFeePerDay,
          lateFine,
          damageFee,
          totalPayable: lateFine + damageFee,
          status: r.status,
        };
      })
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.post('/returns/calculate', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    const ids = Array.isArray(req.body?.borrowRecordIds)
      ? (req.body.borrowRecordIds as number[]).map(Number)
      : [];
    if (!studentId || ids.length === 0) {
      res.status(400).json({ error: 'studentId and borrowRecordIds are required.' });
      return;
    }

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title,
         b.late_fee_per_day,
         GREATEST(0, DATEDIFF(CURDATE(), br.due_date)) AS computed_late_days
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       WHERE br.student_id = ? AND br.id IN (${placeholders}) AND br.status IN ('active', 'overdue', 'damaged')`,
      [studentId, ...ids]
    );

    let totalLateFine = 0;
    let totalDamageFee = 0;
    const items = rows.map((r) => {
      const lateDays = Number(r.computed_late_days || 0);
      const lateFeePerDay = Number(r.late_fee_per_day ?? 5);
      const lateFine = lateDays * lateFeePerDay;
      const damageFee = Number(r.damage_fee || 0);
      totalLateFine += lateFine;
      totalDamageFee += damageFee;
      return {
        borrowId: Number(r.id),
        recordCode: String(r.record_code),
        title: String(r.title),
        dueDate: String(r.due_date).slice(0, 10),
        lateDays,
        lateFeePerDay,
        lateFine,
        damageFee,
        subtotal: lateFine + damageFee,
      };
    });

    res.json({
      items,
      totalLateFine,
      totalDamageFee,
      totalPayable: totalLateFine + totalDamageFee,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 8. DEMO PAYMENTS (CASH & ONLINE_DEMO, Idempotent, Backend-Calculated)
async function handleDemoFinePayment(
  method: 'CASH' | 'ONLINE_DEMO',
  studentId: number,
  borrowRecordIds: number[],
  idempotencyKey: string
) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM payments WHERE idempotency_key = ? LIMIT 1',
      [idempotencyKey]
    );
    if (existing[0]) {
      await conn.commit();
      return {
        idempotentReplay: true,
        paymentId: Number(existing[0].id),
        transactionId: String(existing[0].transaction_id),
        amount: Number(existing[0].amount),
        paymentMethod: existing[0].payment_method,
        paidAt: new Date(existing[0].paid_at as string).toISOString(),
      };
    }

    const placeholders = borrowRecordIds.map(() => '?').join(',');
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT br.id, br.damage_fee, b.late_fee_per_day,
              GREATEST(0, DATEDIFF(CURDATE(), br.due_date)) AS late_days
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       WHERE br.student_id = ? AND br.id IN (${placeholders}) AND br.status IN ('active', 'overdue', 'damaged')
       FOR UPDATE`,
      [studentId, ...borrowRecordIds]
    );

    if (rows.length === 0) {
      throw new Error('No eligible borrow records found for payment.');
    }

    let totalFine = 0;
    let totalDamage = 0;
    for (const r of rows) {
      totalFine += Number(r.late_days || 0) * Number(r.late_fee_per_day ?? 5);
      totalDamage += Number(r.damage_fee || 0);
    }
    const amount = totalFine + totalDamage;
    const paymentType = totalDamage > 0 && totalFine === 0 ? 'DAMAGE_FEE' : 'LATE_FINE';
    const transactionId = `TXN-${method === 'ONLINE_DEMO' ? 'QR' : 'CSH'}-${Date.now()}-${Math.floor(
      100 + Math.random() * 900
    )}`;

    const [payRes] = await conn.query(
      `INSERT INTO payments
       (student_id, borrow_record_id, payment_type, payment_method, amount, transaction_id, idempotency_key, payment_status, payment_metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PAID', ?)`,
      [
        studentId,
        rows[0].id,
        paymentType,
        method,
        amount,
        transactionId,
        idempotencyKey,
        JSON.stringify({ borrowRecordIds, demoNotice: 'DEMO_PAYMENT_ONLY' }),
      ]
    );

    await conn.commit();
    return {
      idempotentReplay: false,
      paymentId: (payRes as { insertId: number }).insertId,
      transactionId,
      amount,
      paymentMethod: method,
      paidAt: new Date().toISOString(),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

borrowReturnRoutes.post('/payments/cash/demo', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    const borrowRecordIds = Array.isArray(req.body?.borrowRecordIds)
      ? (req.body.borrowRecordIds as number[]).map(Number)
      : [];
    const idempotencyKey =
      String(req.body?.idempotencyKey || '').trim() ||
      `cash-${studentId}-${borrowRecordIds.join('-')}-${Date.now()}`;

    if (!studentId || borrowRecordIds.length === 0) {
      res.status(400).json({ error: 'studentId and borrowRecordIds are required.' });
      return;
    }

    const result = await handleDemoFinePayment(
      'CASH',
      studentId,
      borrowRecordIds,
      idempotencyKey
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

borrowReturnRoutes.post('/payments/online/demo', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId || 0);
    const borrowRecordIds = Array.isArray(req.body?.borrowRecordIds)
      ? (req.body.borrowRecordIds as number[]).map(Number)
      : [];
    const idempotencyKey =
      String(req.body?.idempotencyKey || '').trim() ||
      `online-${studentId}-${borrowRecordIds.join('-')}-${Date.now()}`;

    if (!studentId || borrowRecordIds.length === 0) {
      res.status(400).json({ error: 'studentId and borrowRecordIds are required.' });
      return;
    }

    const result = await handleDemoFinePayment(
      'ONLINE_DEMO',
      studentId,
      borrowRecordIds,
      idempotencyKey
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

borrowReturnRoutes.get('/payments/history/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.*, br.record_code, b.title AS book_title
       FROM payments p
       LEFT JOIN borrow_records br ON br.id = p.borrow_record_id
       LEFT JOIN books b ON b.id = br.book_id
       WHERE p.student_id = ?
       ORDER BY p.paid_at DESC`,
      [studentId]
    );
    res.json(
      rows.map((p) => ({
        id: Number(p.id),
        studentId: Number(p.student_id),
        borrowRecordId: Number(p.borrow_record_id || 0),
        recordCode: p.record_code ? String(p.record_code) : undefined,
        bookTitle: p.book_title ? String(p.book_title) : undefined,
        paymentType: p.payment_type,
        paymentMethod: p.payment_method,
        amount: Number(p.amount),
        transactionId: String(p.transaction_id),
        paymentStatus: p.payment_status,
        paidAt: new Date(p.paid_at as string).toISOString(),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// 9. CONFIRM BOOK RETURN (Transactional, prevents duplicate returns, updates book_copies & books)
borrowReturnRoutes.post('/returns/confirm', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const studentId = Number(req.body?.studentId || 0);
    const borrowRecordIds = Array.isArray(req.body?.borrowRecordIds)
      ? (req.body.borrowRecordIds as number[]).map(Number)
      : [];
    const paymentIdInput = req.body?.paymentId ? Number(req.body.paymentId) : null;
    const paymentMethodInput = String(req.body?.paymentMethod || 'NONE').toUpperCase();
    const transactionIdInput = String(req.body?.transactionId || '').trim();
    const conditionMap = (req.body?.conditionByBorrowId || {}) as Record<
      string,
      'GOOD' | 'DAMAGED'
    >;

    if (!studentId || borrowRecordIds.length === 0) {
      res.status(400).json({ error: 'studentId and borrowRecordIds are required.' });
      return;
    }

    await conn.beginTransaction();

    const [stuRows] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM students WHERE id = ? LIMIT 1',
      [studentId]
    );
    const stu = stuRows[0];
    if (!stu) {
      await conn.rollback();
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const placeholders = borrowRecordIds.map(() => '?').join(',');
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title,
         b.late_fee_per_day,
         bc.copy_code,
         GREATEST(0, DATEDIFF(CURDATE(), br.due_date)) AS computed_late_days
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.student_id = ? AND br.id IN (${placeholders})
       FOR UPDATE`,
      [studentId, ...borrowRecordIds]
    );

    if (rows.length !== borrowRecordIds.length) {
      await conn.rollback();
      res.status(404).json({ error: 'One or more borrow records were not found.' });
      return;
    }

    for (const r of rows) {
      if (r.status === 'returned') {
        await conn.rollback();
        res.status(409).json({
          error: `Book "${r.title}" (${r.record_code}) has already been returned.`,
        });
        return;
      }
      const [retCheck] = await conn.query<RowDataPacket[]>(
        'SELECT id FROM book_return_records WHERE borrow_record_id = ? LIMIT 1',
        [r.id]
      );
      if (retCheck[0]) {
        await conn.rollback();
        res.status(409).json({
          error: `Duplicate return blocked for ${r.record_code}.`,
        });
        return;
      }
    }

    let totalFineRequired = 0;
    for (const r of rows) {
      const lateFine = Number(r.computed_late_days || 0) * Number(r.late_fee_per_day ?? 5);
      const damageFee = Number(r.damage_fee || 0);
      totalFineRequired += lateFine + damageFee;
    }

    // Verify backend payment record if fine > 0
    let verifiedPaymentId: number | null = paymentIdInput;
    let verifiedTxnId = transactionIdInput || 'NO-FEE-REQUIRED';
    let verifiedMethod: 'CASH' | 'ONLINE_DEMO' | 'NONE' = 'NONE';

    if (totalFineRequired > 0) {
      if (!verifiedPaymentId && !transactionIdInput) {
        await conn.rollback();
        res.status(402).json({
          error: `Payment of ₹${totalFineRequired} is required before completing return.`,
          amountPayable: totalFineRequired,
        });
        return;
      }
      const [payRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM payments
         WHERE student_id = ? AND payment_status = 'PAID' AND (id = ? OR transaction_id = ?)
         LIMIT 1`,
        [studentId, verifiedPaymentId || 0, transactionIdInput]
      );
      const pay = payRows[0];
      if (!pay || Number(pay.amount) < totalFineRequired) {
        await conn.rollback();
        res.status(402).json({
          error: 'Verified backend payment matching the required fine amount was not found.',
        });
        return;
      }
      verifiedPaymentId = Number(pay.id);
      verifiedTxnId = String(pay.transaction_id);
      verifiedMethod =
        pay.payment_method === 'ONLINE_DEMO' ? 'ONLINE_DEMO' : 'CASH';
    } else if (
      paymentMethodInput === 'CASH' ||
      paymentMethodInput === 'ONLINE_DEMO'
    ) {
      verifiedMethod = paymentMethodInput;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const receiptItems = [];

    for (const r of rows) {
      const lateDays = Number(r.computed_late_days || 0);
      const lateFine = lateDays * Number(r.late_fee_per_day ?? 5);
      const damageFee = Number(r.damage_fee || 0);
      const condition: 'GOOD' | 'DAMAGED' =
        conditionMap[String(r.id)] === 'DAMAGED' || r.status === 'damaged'
          ? 'DAMAGED'
          : 'GOOD';
      const newBorrowStatus = condition === 'DAMAGED' ? 'damaged' : 'returned';
      const newCopyStatus = condition === 'DAMAGED' ? 'DAMAGED' : 'AVAILABLE';
      const returnStatus =
        condition === 'DAMAGED' ? 'PENDING_INSPECTION' : 'COMPLETED';

      await conn.query(
        `INSERT INTO book_return_records
         (borrow_record_id, student_id, book_copy_id, return_date, condition_status, late_days, late_fine, damage_fee, payment_id, return_status, reshelved)
         VALUES (?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          studentId,
          r.book_copy_id ?? null,
          condition,
          lateDays,
          lateFine,
          damageFee,
          verifiedPaymentId,
          returnStatus,
          condition === 'GOOD' ? 1 : 0,
        ]
      );

      await conn.query(
        `UPDATE borrow_records
         SET status = ?, return_date = CURDATE(), returned_at = NOW(), late_fine = ?, fine_amount = ?, damage_fee = ?, total_paid = rental_fee + ? + ?, condition_status = ?
         WHERE id = ?`,
        [
          newBorrowStatus,
          lateFine,
          lateFine,
          damageFee,
          lateFine,
          damageFee,
          condition,
          r.id,
        ]
      );

      if (r.book_copy_id) {
        await conn.query(
          `UPDATE book_copies SET status = ? WHERE id = ?`,
          [newCopyStatus, r.book_copy_id]
        );
      }

      if (condition === 'GOOD') {
        await conn.query(
          `UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = ?`,
          [r.book_id]
        );
      }

      await conn.query(
        `UPDATE fines SET status = 'paid' WHERE borrow_record_id = ?`,
        [r.id]
      );

      await conn.query(
        `INSERT INTO library_activity_history (student_id, visit_id, activity_type, entity_type, entity_id, description)
         VALUES (?, ?, 'BOOK_RETURNED', 'borrow_record', ?, ?)`,
        [
          studentId,
          r.visit_id ?? null,
          String(r.record_code),
          `Returned "${r.title}" (${condition}), fine ₹${lateFine + damageFee}`,
        ]
      );

      receiptItems.push({
        recordCode: String(r.record_code),
        bookId: String(r.book_code),
        copyCode: String(r.copy_code || `${r.book_code}-C01`),
        title: String(r.title),
        borrowedAt: String(r.issue_date).slice(0, 10),
        dueDate: String(r.due_date).slice(0, 10),
        returnDate: todayStr,
        rentalFeePaid: Number(r.rental_fee ?? 0),
        lateDays,
        lateFine,
        damageFee,
        condition,
        finalStatus:
          condition === 'DAMAGED' ? 'DAMAGED (Pending Inspection)' : 'RETURNED',
      });
    }

    await conn.commit();

    emitSocketEvent('book_inventory_updated', { refresh: true });

    const returnReceiptNumber = `RET-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    let emailDelivery;
    try {
      emailDelivery = await sendAndRecordReturnEmail({
        studentDbId: studentId,
        studentName: String(stu.full_name),
        usn: String(stu.usn),
        recipientEmail: String(stu.email || ''),
        returnReceiptNumber,
        transactionId: verifiedTxnId,
        paymentMethod: verifiedMethod,
        returnDate: todayStr,
        totalFinePaid: totalFineRequired,
        items: receiptItems,
      });
    } catch (emailErr) {
      emailDelivery = {
        status: 'FAILED' as const,
        receiptNumber: returnReceiptNumber,
        recipientEmail: String(stu.email || ''),
        errorMessage:
          emailErr instanceof Error ? emailErr.message : String(emailErr),
        sentAt: null,
      };
    }

    res.json({
      receipt: {
        returnReceiptNumber,
        transactionId: verifiedTxnId,
        paymentMethod: verifiedMethod,
        studentName: String(stu.full_name),
        usn: String(stu.usn),
        returnDate: todayStr,
        totalFinePaid: totalFineRequired,
        items: receiptItems,
        emailDelivery,
      },
      emailDelivery,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 10. ADMIN BORROWING, OVERDUE, RETURNS, REVENUE & PRICING
function mapBorrowRow(r: RowDataPacket) {
  return {
    id: Number(r.id),
    recordId: String(r.record_code),
    bookId: String(r.book_code),
    copyCode: r.copy_code ? String(r.copy_code) : undefined,
    studentId: String(r.student_code),
    studentName: String(r.student_name),
    studentUsn: r.student_usn ? String(r.student_usn) : undefined,
    bookTitle: String(r.book_title),
    bookAuthor: r.book_author ? String(r.book_author) : undefined,
    issueDate: String(r.issue_date).slice(0, 10),
    dueDate: String(r.due_date).slice(0, 10),
    returnDate: r.return_date ? String(r.return_date).slice(0, 10) : undefined,
    renewCount: Number(r.renew_count || 0),
    rentalFee: Number(r.rental_fee ?? 0),
    lateFine: Number(r.late_fine ?? r.fine_amount ?? 0),
    damageFee: Number(r.damage_fee ?? 0),
    totalPaid: Number(r.total_paid ?? 0),
    paymentMethod: r.payment_method ? String(r.payment_method) : 'CASH',
    paymentStatus: r.payment_status ? String(r.payment_status) : 'PAID',
    receiptNumber: r.receipt_number ? String(r.receipt_number) : undefined,
    conditionStatus: r.condition_status || 'GOOD',
    status: r.status,
    fineAmount: Number(r.fine_amount ?? r.late_fine ?? 0),
  };
}

borrowReturnRoutes.get('/admin/borrowed-books', requireAdmin, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const like = `%${q}%`;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title AS book_title,
         b.author AS book_author,
         bc.copy_code,
         st.student_code,
         st.full_name AS student_name,
         st.usn AS student_usn
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       ${
         q
           ? 'WHERE st.usn LIKE ? OR b.title LIKE ? OR b.book_code LIKE ? OR br.record_code LIKE ?'
           : ''
       }
       ORDER BY br.id DESC`,
      q ? [like, like, like, like] : []
    );
    res.json(rows.map(mapBorrowRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/admin/overdue-books', requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.*,
         b.book_code,
         b.title AS book_title,
         b.author AS book_author,
         b.late_fee_per_day,
         bc.copy_code,
         st.student_code,
         st.full_name AS student_name,
         st.usn AS student_usn,
         GREATEST(0, DATEDIFF(CURDATE(), br.due_date)) AS computed_late_days
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = br.student_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.status IN ('active', 'overdue') AND br.due_date < CURDATE()
       ORDER BY br.due_date ASC`
    );
    res.json(
      rows.map((r) => ({
        ...mapBorrowRow(r),
        lateDays: Number(r.computed_late_days || 0),
        lateFine:
          Number(r.computed_late_days || 0) * Number(r.late_fee_per_day ?? 5),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/admin/payment-analytics', requireAdmin, async (_req, res) => {
  try {
    const [[borrowAgg], [payAgg], [txns]] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS totalBorrowed,
           SUM(CASE WHEN status IN ('active','overdue') THEN 1 ELSE 0 END) AS currentlyBorrowed,
           SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returnedBooks,
           SUM(CASE WHEN status = 'overdue' OR (status = 'active' AND due_date < CURDATE()) THEN 1 ELSE 0 END) AS overdueBooks,
           SUM(CASE WHEN status = 'damaged' THEN 1 ELSE 0 END) AS damagedBooks
         FROM borrow_records`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_type = 'RENTAL' AND payment_status = 'PAID' THEN amount ELSE 0 END), 0) AS rentalRevenue,
           COALESCE(SUM(CASE WHEN payment_type IN ('LATE_FINE','DAMAGE_FEE') AND payment_status = 'PAID' THEN amount ELSE 0 END), 0) AS fineRevenue,
           COALESCE(SUM(CASE WHEN payment_method = 'CASH' AND payment_status = 'PAID' THEN amount ELSE 0 END), 0) AS cashCollections,
           COALESCE(SUM(CASE WHEN payment_method = 'ONLINE_DEMO' AND payment_status = 'PAID' THEN amount ELSE 0 END), 0) AS demoOnlinePayments
         FROM payments`
      ),
      pool.query<RowDataPacket[]>(
        `SELECT p.*, st.full_name, st.usn, br.record_code, b.title AS book_title
         FROM payments p
         JOIN students st ON st.id = p.student_id
         LEFT JOIN borrow_records br ON br.id = p.borrow_record_id
         LEFT JOIN books b ON b.id = br.book_id
         ORDER BY p.paid_at DESC LIMIT 30`
      ),
    ]);

    res.json({
      totalBorrowed: Number(borrowAgg[0]?.totalBorrowed || 0),
      currentlyBorrowed: Number(borrowAgg[0]?.currentlyBorrowed || 0),
      returnedBooks: Number(borrowAgg[0]?.returnedBooks || 0),
      overdueBooks: Number(borrowAgg[0]?.overdueBooks || 0),
      damagedBooks: Number(borrowAgg[0]?.damagedBooks || 0),
      rentalRevenue: Number(payAgg[0]?.rentalRevenue || 0),
      fineRevenue: Number(payAgg[0]?.fineRevenue || 0),
      cashCollections: Number(payAgg[0]?.cashCollections || 0),
      demoOnlinePayments: Number(payAgg[0]?.demoOnlinePayments || 0),
      recentTransactions: txns.map((t) => ({
        id: Number(t.id),
        transactionId: String(t.transaction_id),
        studentName: String(t.full_name),
        usn: String(t.usn),
        recordCode: t.record_code ? String(t.record_code) : '—',
        bookTitle: t.book_title ? String(t.book_title) : '—',
        paymentType: t.payment_type,
        paymentMethod: t.payment_method,
        amount: Number(t.amount),
        paymentStatus: t.payment_status,
        paidAt: new Date(t.paid_at as string).toISOString(),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/admin/return-history', requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         rr.*,
         br.record_code,
         b.book_code,
         b.title AS book_title,
         bc.copy_code,
         st.full_name AS student_name,
         st.usn,
         p.transaction_id,
         p.payment_method
       FROM book_return_records rr
       JOIN borrow_records br ON br.id = rr.borrow_record_id
       JOIN books b ON b.id = br.book_id
       JOIN students st ON st.id = rr.student_id
       LEFT JOIN book_copies bc ON bc.id = rr.book_copy_id
       LEFT JOIN payments p ON p.id = rr.payment_id
       ORDER BY rr.created_at DESC LIMIT 60`
    );
    res.json(
      rows.map((r) => ({
        id: Number(r.id),
        recordCode: String(r.record_code),
        bookId: String(r.book_code),
        bookTitle: String(r.book_title),
        copyCode: String(r.copy_code || ''),
        studentName: String(r.student_name),
        usn: String(r.usn),
        returnDate: String(r.return_date).slice(0, 10),
        condition: r.condition_status,
        lateDays: Number(r.late_days),
        lateFine: Number(r.late_fine),
        damageFee: Number(r.damage_fee),
        returnStatus: r.return_status,
        reshelved: Boolean(r.reshelved),
        transactionId: r.transaction_id ? String(r.transaction_id) : 'NONE',
        paymentMethod: r.payment_method ? String(r.payment_method) : 'NONE',
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Admin configure rental price, borrowing period, late fee
borrowReturnRoutes.post('/admin/books/:bookCode/pricing', requireAdmin, async (req, res) => {
  try {
    const rentalFee = Math.max(0, Number(req.body?.rentalFee ?? 20));
    const borrowDays = Math.max(1, Number(req.body?.borrowDays ?? 7));
    const lateFeePerDay = Math.max(0, Number(req.body?.lateFeePerDay ?? 5));
    await pool.query(
      `UPDATE books SET rental_fee = ?, borrow_days = ?, late_fee_per_day = ? WHERE book_code = ?`,
      [rentalFee, borrowDays, lateFeePerDay, req.params.bookCode]
    );
    emitSocketEvent('book_inventory_updated', { refresh: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Admin mark damaged/lost OR approve damaged book inspection
borrowReturnRoutes.post('/admin/borrow/:recordCode/condition', requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const action = String(req.body?.action || '').toUpperCase(); // DAMAGED | LOST | APPROVE_INSPECTION
    const damageFee = Math.max(0, Number(req.body?.damageFee ?? 100));

    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM borrow_records WHERE record_code = ? LIMIT 1 FOR UPDATE',
      [req.params.recordCode]
    );
    const br = rows[0];
    if (!br) {
      await conn.rollback();
      res.status(404).json({ error: 'Borrow record not found.' });
      return;
    }

    if (action === 'DAMAGED') {
      await conn.query(
        `UPDATE borrow_records SET status = 'damaged', condition_status = 'DAMAGED', damage_fee = ? WHERE id = ?`,
        [damageFee, br.id]
      );
      if (br.book_copy_id) {
        await conn.query(`UPDATE book_copies SET status = 'DAMAGED' WHERE id = ?`, [
          br.book_copy_id,
        ]);
      }
    } else if (action === 'LOST') {
      await conn.query(
        `UPDATE borrow_records SET status = 'lost', condition_status = 'LOST', damage_fee = ? WHERE id = ?`,
        [damageFee, br.id]
      );
      if (br.book_copy_id) {
        await conn.query(`UPDATE book_copies SET status = 'LOST' WHERE id = ?`, [
          br.book_copy_id,
        ]);
      }
    } else if (action === 'APPROVE_INSPECTION') {
      await conn.query(
        `UPDATE borrow_records SET status = 'returned', condition_status = 'GOOD' WHERE id = ?`,
        [br.id]
      );
      await conn.query(
        `UPDATE book_return_records SET return_status = 'COMPLETED', reshelved = 1 WHERE borrow_record_id = ?`,
        [br.id]
      );
      if (br.book_copy_id) {
        await conn.query(
          `UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ?`,
          [br.book_copy_id]
        );
      }
      await conn.query(
        `UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = ?`,
        [br.book_id]
      );
    }

    await conn.commit();
    emitSocketEvent('book_inventory_updated', { refresh: true });
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: String(err) });
  } finally {
    conn.release();
  }
});

// 13. EMAIL NOTIFICATION RETRY & HISTORY + ADMIN LIBRARY CONTACT SETTINGS
borrowReturnRoutes.post('/emails/:receiptNumber/retry', async (req, res) => {
  try {
    const receiptNumber = String(req.params.receiptNumber || '').trim();
    if (!receiptNumber) {
      res.status(400).json({ error: 'Receipt number is required.' });
      return;
    }
    const result = await retryBorrowEmailByReceipt(receiptNumber);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

borrowReturnRoutes.get('/emails/history/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId || 0);
    if (!studentId) {
      res.status(400).json({ error: 'Valid studentId required.' });
      return;
    }
    const items = await listEmailNotificationsForStudent(studentId);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.post('/emails/due-reminders', async (req, res) => {
  try {
    const withinDays = Math.max(0, Math.min(14, Number(req.body?.withinDays ?? 2)));
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.record_code,
         br.due_date,
         DATEDIFF(CURDATE(), br.due_date) AS delta_days,
         st.id AS student_db_id,
         st.full_name,
         st.usn,
         st.email,
         b.book_code,
         b.title,
         b.late_fee_per_day,
         COALESCE(bc.copy_code, CONCAT(b.book_code, '-C01')) AS copy_code
       FROM borrow_records br
       JOIN students st ON st.id = br.student_id
       JOIN books b ON b.id = br.book_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.status = 'active'
         AND br.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
      [withinDays]
    );

    const results = [];
    for (const r of rows) {
      const result = await sendDueOrOverdueEmail('DUE_REMINDER', {
        studentDbId: Number(r.student_db_id),
        studentName: String(r.full_name),
        usn: String(r.usn),
        recipientEmail: String(r.email || ''),
        recordCode: String(r.record_code),
        bookId: String(r.book_code),
        copyCode: String(r.copy_code),
        title: String(r.title),
        dueDate: String(r.due_date).slice(0, 10),
        daysDelta: Number(r.delta_days || 0),
        lateFeePerDay: Number(r.late_fee_per_day ?? 5),
      });
      results.push(result);
    }
    res.json({ processed: results.length, results });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.post('/emails/overdue-notifications', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         br.record_code,
         br.due_date,
         GREATEST(1, DATEDIFF(CURDATE(), br.due_date)) AS overdue_days,
         st.id AS student_db_id,
         st.full_name,
         st.usn,
         st.email,
         b.book_code,
         b.title,
         b.late_fee_per_day,
         COALESCE(bc.copy_code, CONCAT(b.book_code, '-C01')) AS copy_code
       FROM borrow_records br
       JOIN students st ON st.id = br.student_id
       JOIN books b ON b.id = br.book_id
       LEFT JOIN book_copies bc ON bc.id = br.book_copy_id
       WHERE br.status IN ('active', 'overdue') AND br.due_date < CURDATE()`
    );

    const results = [];
    for (const r of rows) {
      const result = await sendDueOrOverdueEmail('OVERDUE_NOTICE', {
        studentDbId: Number(r.student_db_id),
        studentName: String(r.full_name),
        usn: String(r.usn),
        recipientEmail: String(r.email || ''),
        recordCode: String(r.record_code),
        bookId: String(r.book_code),
        copyCode: String(r.copy_code),
        title: String(r.title),
        dueDate: String(r.due_date).slice(0, 10),
        daysDelta: Number(r.overdue_days || 1),
        lateFeePerDay: Number(r.late_fee_per_day ?? 5),
      });
      results.push(result);
    }
    res.json({ processed: results.length, results });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/emails/status', async (_req, res) => {
  // Never exposes SMTP passwords or secrets
  const status = await verifySmtpConnection();
  res.json(status);
});

borrowReturnRoutes.get('/admin/emails', requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, student_id, receipt_number, recipient_email, subject, status, error_message, idempotency_key, retry_count, sent_at, created_at
       FROM email_notifications
       ORDER BY created_at DESC LIMIT 100`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.get('/library-settings', async (_req, res) => {
  try {
    res.json(await getLibrarySettingsFromDb());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

borrowReturnRoutes.put('/admin/library-settings', requireAdmin, async (req, res) => {
  try {
    const body = req.body ?? {};
    await pool.query(
      `UPDATE library_settings
       SET library_name = COALESCE(?, library_name),
           contact_email = COALESCE(?, contact_email),
           contact_phone = COALESCE(?, contact_phone),
           campus_address = COALESCE(?, campus_address),
           return_desk_location = COALESCE(?, return_desk_location),
           late_policy_summary = COALESCE(?, late_policy_summary)
       WHERE id = 1`,
      [
        body.libraryName ?? null,
        body.contactEmail ?? null,
        body.contactPhone ?? null,
        body.campusAddress ?? null,
        body.returnDeskLocation ?? null,
        body.latePolicySummary ?? null,
      ]
    );
    res.json(await getLibrarySettingsFromDb());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
