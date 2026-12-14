// Vercel discovers this Express entrypoint and serves the API as a Function.
import express from 'express';
import path from 'node:path';

const app = express();
const frontendDirectory = path.join(process.cwd(), 'public');
const frontendIndex = path.join(frontendDirectory, 'index.html');

// This app serves a content-hashed Vite bundle. Express's default weak ETag
// can collide for index files with equal size and preserved timestamps, causing
// browsers to reuse HTML that points at an asset from an older deployment.
app.set('etag', false);

const canonicalProductionHost = (
  process.env.VERCEL_PROJECT_PRODUCTION_URL || 'eventsphere-theta-seven.vercel.app'
).toLowerCase();

app.use((req, res, next) => {
  const requestHost = req.get('host')?.toLowerCase();
  if (
    process.env.VERCEL &&
    req.path !== '/api' &&
    !req.path.startsWith('/api/') &&
    ['GET', 'HEAD'].includes(req.method) &&
    requestHost !== canonicalProductionHost
  ) {
    return res.redirect(308, `https://${canonicalProductionHost}${req.originalUrl}`);
  }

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
      req.path === '/robots.txt' ||
      req.path === '/google9c9be831ec2f5aff.html' ||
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

    res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
    res.sendFile(frontendIndex, { cacheControl: false, lastModified: false }, (error) => {
      if (error) next(error);
    });
    return;
  }

  return next();
});

export default app;
