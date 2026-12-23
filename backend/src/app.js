/**
 * Express application: middleware, route mounting, global error handler.
 */
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { authRoutes, filesRoutes } = require('./routes');
const adminRoutes = require('./routes/admin.routes');
const { authMiddleware, jwtOnlyMiddleware, adminOnlyMiddleware } = require('./middleware/auth.middleware');

const app = express();

app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/files', authMiddleware, filesRoutes);
app.use('/api/admin', jwtOnlyMiddleware, adminOnlyMiddleware, adminRoutes);

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';
  if (status === 500) console.error(err);
  res.status(status).json({ message });
});

module.exports = app;
