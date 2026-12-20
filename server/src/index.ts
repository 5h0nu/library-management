import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type { LiveStudentActor } from '../../src/types/library.js';
import { ensureSeeded } from './db/seed.js';
import {
  attachSocketIO,
  getLiveActors,
  hydrateLiveActorsFromDb,
  upsertLiveActor,
} from './realtime/liveState.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { borrowReturnRoutes } from './routes/borrowReturnRoutes.js';
import { publicRoutes } from './routes/publicRoutes.js';
import { studentFlowRoutes } from './routes/studentFlowRoutes.js';

dotenv.config();

const PORT = Number(process.env.PORT || 4000);
const rawOrigins = [process.env.CLIENT_ORIGIN, process.env.FRONTEND_URL]
  .filter(Boolean)
  .flatMap((v) => String(v).split(','))
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    if (s === '*') return s;
    try {
      return new URL(s).origin;
    } catch {
      return s.replace(/\/+$/, '');
    }
  });

const corsOrigin: boolean | string[] =
  rawOrigins.length === 0 || rawOrigins.includes('*')
    ? true
    : Array.from(new Set([...rawOrigins, 'http://localhost:5173']));

const app = express();
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '6mb' }));

app.use('/api', publicRoutes);
app.use('/api', studentFlowRoutes);
app.use('/api', borrowReturnRoutes);
app.use('/api/admin', adminRoutes);

// Serve built React frontend (`dist/`) in single-service production deployments (e.g. Render)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../../dist');
const distIndex = path.join(distDir, 'index.html');
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
    res.sendFile(distIndex);
  });
}

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

attachSocketIO(io);

io.on('connection', (socket) => {
  socket.emit('live_actors_snapshot', getLiveActors());

  socket.on('actor_state_update', (actor: LiveStudentActor) => {
    if (!actor || !actor.studentDbId) return;
    upsertLiveActor(actor);
    socket.broadcast.emit('actor_state_updated', actor);
  });
});

async function bootstrap() {
  await ensureSeeded(false);
  await hydrateLiveActorsFromDb();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LIBRAVERSE API & Socket.IO server running on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start LIBRAVERSE server:', err);
  process.exit(1);
});
