// Vercel discovers this Express entrypoint and serves its API as a Function.
import express from 'express';
import backendApp from './backend/src/app.js';

const app = express();
app.use(backendApp);

export default app;
