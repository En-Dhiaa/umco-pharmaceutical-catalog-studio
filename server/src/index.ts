import http from 'node:http';
import { PORT } from './config.js';
import { getDb } from './db/database.js';
import { createApp } from './app.js';

const db = getDb();
let boundPort = PORT;
const app = createApp(db, () => boundPort);
const server = http.createServer(app);

server.listen(PORT, () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    boundPort = addr.port;
  }
  console.log(`UMCO Studio API running at http://localhost:${boundPort}`);
});
