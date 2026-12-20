import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;
const SOCKET_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getLibrarySocket(): Socket {
  if (!socket) {
    socket = SOCKET_BASE
      ? io(SOCKET_BASE, {
          path: '/socket.io',
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionDelay: 1000,
        })
      : io({
          path: '/socket.io',
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionDelay: 1000,
        });
  }
  return socket;
}
