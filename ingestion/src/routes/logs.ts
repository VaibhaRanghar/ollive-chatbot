import { Router, Request, Response } from 'express';
import { validateInferenceLog, validateBatchLog } from '../services/validator';
import { processAndStoreLog, processBatchLogs, getAnalytics } from '../services/processor';
import eventBus from '../services/event-bus';

const router = Router();

// POST /api/logs — Single log ingestion
router.post('/', async (req: Request, res: Response) => {
  try {
    const validation = validateInferenceLog(req.body);

    if (!validation.success) {
      eventBus.emitLog('log:error', {
        error: 'Validation failed',
        details: validation.error.issues,
      });
      return res.status(400).json({
        error: 'Validation failed',
        issues: validation.error.issues,
      });
    }

    eventBus.emitLog('log:received', validation.data);
    eventBus.emitLog('log:validated', validation.data);

    const logId = await processAndStoreLog(validation.data);

    res.status(201).json({
      success: true,
      id: logId,
      message: 'Log ingested successfully',
    });
  } catch (error: any) {
    console.error('[Ingestion] Error processing log:', error);
    eventBus.emitLog('log:error', { error: error.message });
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to process log',
    });
  }
});

// POST /api/logs/batch — Batch log ingestion
router.post('/batch', async (req: Request, res: Response) => {
  try {
    const validation = validateBatchLog(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: 'Validation failed',
        issues: validation.error.issues,
      });
    }

    const ids = await processBatchLogs(validation.data.logs);

    res.status(201).json({
      success: true,
      count: ids.length,
      ids,
      message: `${ids.length} logs ingested successfully`,
    });
  } catch (error: any) {
    console.error('[Ingestion] Error processing batch:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to process batch',
    });
  }
});

// GET /api/logs/analytics — Analytics data for dashboard
router.get('/analytics', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.timeRange as string) || '24h';
    const analytics = await getAnalytics(timeRange);
    res.json(analytics);
  } catch (error: any) {
    console.error('[Analytics] Error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to fetch analytics',
    });
  }
});

// GET /api/logs/health — Health check
router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

export default router;
