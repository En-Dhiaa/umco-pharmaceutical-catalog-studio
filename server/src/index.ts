import http from 'node:http';
import { HOST, PORT } from './config.js';
import { getDb } from './db/database.js';
import { createApp } from './app.js';

const db = getDb();
let boundPort = PORT;
const app = createApp(db, () => boundPort);
const server = http.createServer(app);

server.on('error', (err) => {
  console.error('Failed to start UMCO Studio API server:', err);
  process.exit(1);
});

const onListening = () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    boundPort = addr.port;
  }
  const hostLabel = HOST || 'localhost';
  console.log(`UMCO Studio API running at http://${hostLabel}:${boundPort}`);
};

if (HOST) {
  server.listen(PORT, HOST, onListening);
} else {
  server.listen(PORT, onListening);
}
