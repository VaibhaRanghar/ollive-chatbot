import { query } from '../db/client';
import { InferenceLogPayload, ErrorLogPayload } from './validator';
import eventBus from './event-bus';

export async function processAndStoreLog(log: InferenceLogPayload): Promise<string> {
  const result = await query(
    `INSERT INTO inference_logs (
      conversation_id, message_id, model, provider, latency_ms,
      prompt_tokens, completion_tokens, total_tokens, status,
      error_message, input_preview, output_preview, is_streaming,
      time_to_first_token_ms, request_timestamp, response_timestamp, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
    RETURNING id`,
    [
      log.conversationId,
      log.messageId || null,
      log.model,
      log.provider,
      log.latencyMs,
      log.promptTokens || null,
      log.completionTokens || null,
      log.totalTokens || null,
      log.status,
      log.errorMessage || null,
      log.inputPreview || null,
      log.outputPreview || null,
      log.isStreaming,
      log.timeToFirstTokenMs || null,
      log.requestTimestamp,
      log.responseTimestamp || null,
      JSON.stringify(log.metadata || {}),
    ]
  );

  const logId = result.rows[0].id;
  eventBus.emitLog('log:stored', { id: logId, ...log });

  // If there's an error, also store in error_logs
  if (log.status === 'error' && log.errorMessage) {
    await storeErrorLog({
      inferenceLogId: logId,
      errorType: 'inference_error',
      errorMessage: log.errorMessage,
    });
  }

  return logId;
}

export async function storeErrorLog(errorLog: ErrorLogPayload): Promise<string> {
  const result = await query(
    `INSERT INTO error_logs (inference_log_id, error_type, error_message, stack_trace)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      errorLog.inferenceLogId,
      errorLog.errorType,
      errorLog.errorMessage,
      errorLog.stackTrace || null,
    ]
  );
  return result.rows[0].id;
}

export async function processBatchLogs(logs: InferenceLogPayload[]): Promise<string[]> {
  const ids: string[] = [];
  for (const log of logs) {
    const id = await processAndStoreLog(log);
    ids.push(id);
  }
  return ids;
}

// Analytics queries
export async function getAnalytics(timeRange: string = '24h') {
  const interval = timeRange === '7d' ? '7 days' : timeRange === '1h' ? '1 hour' : '24 hours';

  const [latencyStats, throughput, errorRate, tokenUsage, modelBreakdown] = await Promise.all([
    // Latency statistics
    query(`
      SELECT
        ROUND(AVG(latency_ms)) as avg_latency,
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY latency_ms)) as p50_latency,
        ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)) as p95_latency,
        ROUND(PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY latency_ms)) as p99_latency,
        MIN(latency_ms) as min_latency,
        MAX(latency_ms) as max_latency
      FROM inference_logs
      WHERE request_timestamp > NOW() - INTERVAL '${interval}'
    `),

    // Throughput (requests per minute buckets)
    query(`
      SELECT
        date_trunc('minute', request_timestamp) as bucket,
        COUNT(*) as request_count
      FROM inference_logs
      WHERE request_timestamp > NOW() - INTERVAL '${interval}'
      GROUP BY bucket
      ORDER BY bucket DESC
      LIMIT 60
    `),

    // Error rate
    query(`
      SELECT
        status,
        COUNT(*) as count
      FROM inference_logs
      WHERE request_timestamp > NOW() - INTERVAL '${interval}'
      GROUP BY status
    `),

    // Token usage
    query(`
      SELECT
        SUM(prompt_tokens) as total_prompt_tokens,
        SUM(completion_tokens) as total_completion_tokens,
        SUM(total_tokens) as total_all_tokens,
        ROUND(AVG(total_tokens)) as avg_tokens_per_request
      FROM inference_logs
      WHERE request_timestamp > NOW() - INTERVAL '${interval}'
        AND status = 'success'
    `),

    // Model breakdown
    query(`
      SELECT
        model,
        provider,
        COUNT(*) as request_count,
        ROUND(AVG(latency_ms)) as avg_latency,
        SUM(total_tokens) as total_tokens
      FROM inference_logs
      WHERE request_timestamp > NOW() - INTERVAL '${interval}'
      GROUP BY model, provider
    `),
  ]);

  return {
    latency: latencyStats.rows[0] || {},
    throughput: throughput.rows,
    errorRate: errorRate.rows,
    tokenUsage: tokenUsage.rows[0] || {},
    modelBreakdown: modelBreakdown.rows,
  };
}
