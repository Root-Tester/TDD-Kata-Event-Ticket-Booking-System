// Vercel discovers this Express entrypoint and serves the API as a Function.
import express from 'express';
import path from 'node:path';

const app = express();
const frontendIndex = path.join(process.cwd(), 'public', 'index.html');

app.use((req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    import('./backend/src/app.js')
      .then(({ default: backendApp }) => backendApp(req, res, next))
      .catch((error) => {
        console.error('API startup failed:', error);
        if (!res.headersSent) {
          res.status(503).json({
            success: false,
            error: {
              code: 'API_UNAVAILABLE',
              message: 'The API is not configured for this deployment.',
            },
          });
        }
      });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    res.sendFile(frontendIndex, (error) => {
      if (error) next(error);
    });
    return;
  }

  return next();
});

export default app;
