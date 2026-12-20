import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { SEED_DEPARTMENTS } from '../../../src/data/seedLibrary.js';
import type { FurnitureItem } from '../../../src/types/library.js';
import { pool } from '../db/pool.js';
import {
  ElevatorBusyError,
  getElevatorStateFromDb,
  moveElevatorSequentially,
} from '../realtime/liveState.js';
import {
  extractToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../utils/auth.js';

export const publicRoutes = Router();

publicRoutes.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'mysql', service: 'libraverse-api' });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// Auth endpoints
publicRoutes.post('/auth/admin-login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || password.length < 4) {
      res.status(400).json({ error: 'Valid admin email and password required.' });
      return;
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM admins WHERE LOWER(email) = ? LIMIT 1',
      [email]
    );
    const admin = rows[0];
    if (!admin || !verifyPassword(password, String(admin.password_hash))) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const token = signSessionToken({
      role: 'admin',
      id: Number(admin.id),
      code: String(admin.admin_code),
      email: String(admin.email),
      name: String(admin.full_name),
    });

    res.json({
      token,
      user: {
        uid: `adm-${admin.id}`,
        email: admin.email,
        name: admin.full_name,
        role: 'admin',
        title: admin.title,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Admin login failed', details: String(err) });
  }
});

publicRoutes.post('/auth/student-login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const usn = String(req.body?.usn || '').trim().toUpperCase();
    const password = String(req.body?.password || '');

    if (!email && !usn) {
      res.status(400).json({ error: 'Email or USN is required.' });
      return;
    }
    if (email && password.length < 4 && !usn) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      email
        ? `SELECT * FROM students WHERE LOWER(email) = ? AND status = 'active' LIMIT 1`
        : `SELECT * FROM students WHERE UPPER(usn) = ? AND status = 'active' LIMIT 1`,
      [email || usn]
    );
    const student = rows[0];
    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const token = signSessionToken({
      role: 'student',
      id: Number(student.id),
      code: String(student.student_code),
      email: String(student.email),
      name: String(student.full_name),
    });

    res.json({
      token,
      user: {
        uid: `stu-${student.id}`,
        dbStudentId: Number(student.id),
        studentId: String(student.student_code),
        usn: String(student.usn),
        email: String(student.email),
        name: String(student.full_name),
        department: String(student.department),
        branch: String(student.branch),
        semester: Number(student.semester),
        role: 'student',
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Student login failed', details: String(err) });
  }
});

publicRoutes.get('/auth/me', (req, res) => {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'No session token' });
    return;
  }
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }
  res.json({ user });
});

// Floors
publicRoutes.get('/floors', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, floor_number, floor_name, height_y, status FROM floors ORDER BY floor_number ASC'
    );
    res.json(
      rows.map((r) => ({
        id: Number(r.id),
        floorNumber: Number(r.floor_number) as 1 | 2,
        floorName: String(r.floor_name),
        heightY: Number(r.height_y),
        status: r.status,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.get('/floors/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, floor_number, floor_name, height_y, status FROM floors WHERE id = ? OR floor_number = ? LIMIT 1',
      [id, id]
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Floor not found' });
      return;
    }
    const r = rows[0];
    res.json({
      id: Number(r.id),
      floorNumber: Number(r.floor_number) as 1 | 2,
      floorName: String(r.floor_name),
      heightY: Number(r.height_y),
      status: r.status,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Complete Layout (Floors, Zones, Bookshelves, Furniture, Categories, Departments)
publicRoutes.get('/layout', async (_req, res) => {
  try {
    const [[floorRows], [zoneRows], [shelfRows], [layoutRows], [catRows], [deptRows]] =
      await Promise.all([
        pool.query<RowDataPacket[]>(
          'SELECT * FROM floors ORDER BY floor_number ASC'
        ),
        pool.query<RowDataPacket[]>(
          `SELECT z.*, f.floor_number
           FROM library_zones z
           JOIN floors f ON f.id = z.floor_id
           ORDER BY f.floor_number ASC, z.id ASC`
        ),
        pool.query<RowDataPacket[]>(
          `SELECT b.*, f.floor_number, z.zone_code
           FROM bookshelves b
           JOIN floors f ON f.id = b.floor_id
           JOIN library_zones z ON z.id = b.zone_id
           ORDER BY f.floor_number ASC, b.shelf_code ASC`
        ),
        pool.query<RowDataPacket[]>(
          'SELECT * FROM library_layout ORDER BY id DESC LIMIT 1'
        ),
        pool.query<RowDataPacket[]>(
          'SELECT * FROM book_categories ORDER BY id ASC'
        ),
        pool.query<RowDataPacket[]>(
          'SELECT * FROM departments ORDER BY id ASC'
        ),
      ]);

    const layoutRow = layoutRows[0];
    const furniture: FurnitureItem[] = layoutRow?.furniture_json
      ? (JSON.parse(String(layoutRow.furniture_json)) as FurnitureItem[])
      : [];

    res.json({
      layout: {
        layoutId: String(layoutRow?.layout_code || 'main-campus-library-v2'),
        name: String(layoutRow?.name || 'LIBRAVERSE Two-Floor Library'),
        buildingWidth: Number(layoutRow?.building_width || 44),
        buildingDepth: Number(layoutRow?.building_depth || 34),
        floorHeight: Number(layoutRow?.floor_height || 5.6),
        updatedAt: layoutRow?.updated_at
          ? new Date(layoutRow.updated_at as string).toISOString()
          : new Date().toISOString(),
        published: Boolean(layoutRow?.published ?? 1),
        floors: floorRows.map((f) => ({
          id: Number(f.id),
          floorNumber: Number(f.floor_number) as 1 | 2,
          floorName: String(f.floor_name),
          heightY: Number(f.height_y),
          status: f.status,
        })),
        zones: zoneRows.map((z) => ({
          zoneId: String(z.zone_code),
          floorNumber: Number(z.floor_number) as 1 | 2,
          name: String(z.name),
          shortCode: String(z.short_code),
          description: String(z.description || ''),
          color: String(z.color),
          bounds: {
            minX: Number(z.min_x),
            maxX: Number(z.max_x),
            minZ: Number(z.min_z),
            maxZ: Number(z.max_z),
          },
          center: {
            x: Number(z.center_x),
            y: Number(z.floor_number) === 2 ? Number(layoutRow?.floor_height || 5.6) : 0,
            z: Number(z.center_z),
          },
        })),
        bookshelves: shelfRows.map((s) => ({
          id: Number(s.id),
          shelfId: String(s.shelf_code),
          floorNumber: Number(s.floor_number) as 1 | 2,
          zoneId: String(s.zone_code),
          label: String(s.label),
          category: String(s.category),
          department: String(s.department),
          position: {
            x: Number(s.position_x),
            y: Number(s.position_y),
            z: Number(s.position_z),
          },
          rotationY: Number(s.rotation_y),
          levels: Number(s.levels),
          racksPerLevel: Number(s.racks_per_level),
          width: Number(s.width),
          height: Number(s.height),
          depth: Number(s.depth),
          accentColor: String(s.accent_color),
        })),
        furniture,
      },
      categories: catRows.map((c) => ({
        categoryId: String(c.category_code),
        name: String(c.name),
        color: String(c.color),
      })),
      departments:
        deptRows.length > 0
          ? deptRows.map((d) => ({
              departmentId: String(d.department_code),
              name: String(d.name),
              code: String(d.branch_code),
            }))
          : SEED_DEPARTMENTS,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Books endpoints
function mapBookRow(r: RowDataPacket) {
  const availableCopies = Number(r.available_copies);
  return {
    id: Number(r.id),
    bookId: String(r.book_code),
    title: String(r.title),
    author: String(r.author),
    isbn: String(r.isbn),
    publisher: String(r.publisher || ''),
    year: Number(r.pub_year),
    category: String(r.category_name),
    department: String(r.department),
    description: String(r.description || ''),
    coverUrl: String(r.cover_url || ''),
    coverColor: String(r.cover_color || '#0284c7'),
    totalCopies: Number(r.total_copies),
    availableCopies,
    rentalFee: Number(r.rental_fee ?? 20),
    borrowDays: Number(r.borrow_days ?? 7),
    lateFeePerDay: Number(r.late_fee_per_day ?? 5),
    floorNumber: (Number(r.floor_number) === 2 ? 2 : 1) as 1 | 2,
    shelfId: String(r.shelf_code || 'F1-A01'),
    rackId: String(r.rack_number || 'R01'),
    level: Number(r.shelf_level || 1),
    position: Number(r.position_number || 1),
    worldPosition: {
      x: Number(r.world_x || 0),
      y: Number(r.world_y || 1),
      z: Number(r.world_z || 0),
    },
    status: availableCopies > 0 ? 'available' : 'borrowed',
    searchCount: Number(r.search_count || 0),
    borrowCount: Number(r.borrow_count || 0),
    createdAt: r.created_at
      ? new Date(r.created_at as string).toISOString()
      : new Date().toISOString(),
  };
}

const BOOK_SELECT_SQL = `
  SELECT
    b.*,
    c.name AS category_name,
    bl.rack_number,
    bl.shelf_level,
    bl.position_number,
    bl.world_x,
    bl.world_y,
    bl.world_z,
    bs.shelf_code,
    fl.floor_number
  FROM books b
  JOIN book_categories c ON c.id = b.category_id
  LEFT JOIN book_locations bl ON bl.book_id = b.id
  LEFT JOIN bookshelves bs ON bs.id = bl.bookshelf_id
  LEFT JOIN floors fl ON fl.id = bs.floor_id
`;

publicRoutes.get('/books', async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `${BOOK_SELECT_SQL} ORDER BY b.id ASC`
    );
    res.json(rows.map(mapBookRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.get('/books/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      const [rows] = await pool.query<RowDataPacket[]>(
        `${BOOK_SELECT_SQL} ORDER BY b.search_count DESC`
      );
      res.json(rows.map(mapBookRow));
      return;
    }

    const like = `%${q}%`;
    const [rows] = await pool.query<RowDataPacket[]>(
      `${BOOK_SELECT_SQL}
       WHERE b.title LIKE ?
          OR b.author LIKE ?
          OR b.isbn LIKE ?
          OR b.department LIKE ?
          OR b.book_code LIKE ?
          OR c.name LIKE ?
          OR bs.shelf_code LIKE ?
       ORDER BY b.search_count DESC, b.title ASC`,
      [like, like, like, like, like, like, like]
    );
    res.json(rows.map(mapBookRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.get('/books/:id', async (req, res) => {
  try {
    const key = req.params.id;
    const [rows] = await pool.query<RowDataPacket[]>(
      `${BOOK_SELECT_SQL} WHERE b.book_code = ? OR b.id = ? LIMIT 1`,
      [key, Number(key) || 0]
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    res.json(mapBookRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.get('/books/:id/location', async (req, res) => {
  try {
    const key = req.params.id;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         b.book_code,
         b.title,
         bl.rack_number,
         bl.shelf_level,
         bl.position_number,
         bl.world_x,
         bl.world_y,
         bl.world_z,
         bs.shelf_code,
         bs.label AS shelf_label,
         fl.floor_number,
         z.name AS zone_name
       FROM books b
       JOIN book_locations bl ON bl.book_id = b.id
       JOIN bookshelves bs ON bs.id = bl.bookshelf_id
       JOIN floors fl ON fl.id = bs.floor_id
       JOIN library_zones z ON z.id = bs.zone_id
       WHERE b.book_code = ? OR b.id = ? LIMIT 1`,
      [key, Number(key) || 0]
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Book location not found' });
      return;
    }
    const r = rows[0];
    res.json({
      bookId: String(r.book_code),
      title: String(r.title),
      floorNumber: Number(r.floor_number) as 1 | 2,
      zone: String(r.zone_name),
      shelfId: String(r.shelf_code),
      shelfLabel: String(r.shelf_label),
      rackId: String(r.rack_number),
      level: Number(r.shelf_level),
      position: Number(r.position_number),
      worldPosition: {
        x: Number(r.world_x),
        y: Number(r.world_y),
        z: Number(r.world_z),
      },
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.post('/books/search-log', async (req, res) => {
  try {
    const query = String(req.body?.query || '').trim();
    const bookCode = String(req.body?.bookId || '').trim();
    const studentCode = String(req.body?.studentId || '').trim();
    if (!query) {
      res.json({ ok: true });
      return;
    }

    let bookDbId: number | null = null;
    if (bookCode) {
      const [bRows] = await pool.query<RowDataPacket[]>(
        'SELECT id FROM books WHERE book_code = ? LIMIT 1',
        [bookCode]
      );
      if (bRows[0]) {
        bookDbId = Number(bRows[0].id);
        await pool.query(
          'UPDATE books SET search_count = search_count + 1 WHERE id = ?',
          [bookDbId]
        );
      }
    }

    let stuDbId: number | null = null;
    if (studentCode) {
      const [sRows] = await pool.query<RowDataPacket[]>(
        'SELECT id FROM students WHERE student_code = ? LIMIT 1',
        [studentCode]
      );
      if (sRows[0]) stuDbId = Number(sRows[0].id);
    }

    await pool.query(
      'INSERT INTO search_history (search_code, query_text, matched_book_id, student_id) VALUES (?, ?, ?, ?)',
      [`SRCH-${Date.now()}`, query, bookDbId, stuDbId]
    );

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Elevator endpoints
publicRoutes.get('/elevator', async (_req, res) => {
  try {
    res.json(await getElevatorStateFromDb());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

publicRoutes.post('/elevator/move', async (req, res) => {
  try {
    const rawFloor = Number(req.body?.targetFloor);
    if (rawFloor !== 1 && rawFloor !== 2) {
      res.status(400).json({ error: 'targetFloor must be 1 or 2' });
      return;
    }
    const studentId = req.body?.studentId ? Number(req.body.studentId) : null;
    const state = await moveElevatorSequentially(rawFloor, studentId);
    res.json(state);
  } catch (err) {
    if (err instanceof ElevatorBusyError) {
      res.status(409).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: String(err) });
  }
});
