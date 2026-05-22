import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { authMiddleware } from './middleware/auth';
import logRoutes from './routes/logs';
import { initializeDatabase } from './db/client';
import eventBus from './services/event-bus';

const app = express();
const PORT = parseInt(process.env.PORT || '4000', 10);

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'X-API-Key'],
}));

app.use(express.json({ limit: '1mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 200, // 200 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests', message: 'Rate limit exceeded' },
});
app.use(limiter);

// Auth middleware
app.use('/api/logs', authMiddleware);

// Routes
app.use('/api/logs', logRoutes);

// Root health check
app.get('/', (_req, res) => {
  res.json({
    service: 'Ollive Ingestion Service',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
  });
});

// Event bus monitoring (log all events in dev)
if (process.env.NODE_ENV !== 'production') {
  eventBus.onAnyLog((event) => {
    console.log(`[EventBus] ${event.type} at ${event.timestamp.toISOString()}`);
  });
}

// Start server
async function start() {
  try {
    await initializeDatabase();
    app.listen(PORT, () => {
      console.log(`\n🚀 Ollive Ingestion Service running on http://localhost:${PORT}`);
      console.log(`📊 Analytics: http://localhost:${PORT}/api/logs/analytics`);
      console.log(`❤️  Health: http://localhost:${PORT}/api/logs/health\n`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();

export default app;
