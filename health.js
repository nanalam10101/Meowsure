// GET /api/health -> which parts are set up (no secrets shown)
import { send } from './_lib/http.js';
import { usingRedis } from './_lib/store.js';

export default function handler(req, res) {
  send(res, 200, {
    database: usingRedis() ? 'connected' : 'NOT connected',
    ai: process.env.GEMINI_API_KEY ? 'key set' : 'NO key',
    secret: process.env.APP_SECRET ? 'set' : 'NOT set',
  });
}
