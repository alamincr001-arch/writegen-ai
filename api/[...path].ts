import app from '../server.ts';

// Vercel catch-all function for every /api/* endpoint.
// Express keeps the original request URL so existing /api routes continue to work.
export default app;
