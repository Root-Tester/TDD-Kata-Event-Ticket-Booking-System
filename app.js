// Vercel discovers this Express entrypoint and serves the API as a Function.
import express from 'express';
import path from 'node:path';

const app = express();
const frontendDirectory = path.join(process.cwd(), 'public');
const frontendIndex = path.join(frontendDirectory, 'index.html');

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
    const isStaticAsset =
      req.path.startsWith('/assets/') ||
      req.path.startsWith('/images/') ||
      req.path === '/favicon.svg' ||
      req.path === '/icons.svg';

    if (isStaticAsset) {
      const assetPath = path.resolve(frontendDirectory, `.${req.path}`);
      if (!assetPath.startsWith(`${frontendDirectory}${path.sep}`)) {
        res.sendStatus(400);
        return;
      }

      res.sendFile(assetPath, (error) => {
        if (!error || res.headersSent) return;
        if (error.code === 'ENOENT' || error.status === 404) {
          res.sendStatus(404);
          return;
        }
        next(error);
      });
      return;
    }

    res.sendFile(frontendIndex, (error) => {
      if (error) next(error);
    });
    return;
  }

  return next();
});

export default app;
