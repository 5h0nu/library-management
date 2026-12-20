# LIBRAVERSE — Advanced Two-Floor 3D Smart College Library

**"Your Library. Your Space. Your World."**

LIBRAVERSE combines a two-floor interactive 3D university library simulation (React Three Fiber + Three.js), animated multi-student human avatars, USN-verified student check-in, concurrency-safe MySQL seat booking, functional 3D elevator & grand staircase, cross-floor A* book navigation, Socket.IO real-time synchronization, and a full Admin Command Center.

## Architecture
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Three.js, React Three Fiber, Drei, Framer Motion, Lucide React, Socket.IO Client
- **Backend**: Node.js, Express.js, TypeScript, `mysql2/promise`, Socket.IO
- **Database**: MySQL / MariaDB (18 normalized tables with foreign keys, indexes, and row-locked transactions)

## MySQL Setup & Commands
1. Configure `.env` (see `.env.example`):
   ```env
   PORT=4000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=libraverse_db
   SESSION_SECRET=libraverse-campus-3d-secret-2026
   ```
2. Run migrations & seed database:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
3. Start both Express API/Socket.IO (`:4000`) and Vite Client (`:5173`):
   ```bash
   npm run dev
   ```

## Demo Credentials & Sample USNs
- **Student Check-In USNs**: `1LV23CS014` (Aarav Sharma), `1LV22ME041` (Rohan Kulkarni), `1LV24EC009` (Maya Patel), `1LV24CV018` (Sneha Reddy)
- **Student Portal**: `student@libraverse.edu` / `libraverse123` (or **Demo Student**)
- **Admin Console**: `admin@libraverse.edu` / `libraverse123` (or **Demo Admin**)
