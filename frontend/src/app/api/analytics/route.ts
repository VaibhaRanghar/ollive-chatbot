import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const timeRange = req.nextUrl.searchParams.get('timeRange') || '24h';
    const interval = timeRange === '7d' ? '7 days' : timeRange === '1h' ? '1 hour' : '24 hours';

    const [latencyStats, throughput, statusBreakdown, tokenUsage, modelBreakdown, recentLogs, conversationCount] = await Promise.all([
      // Latency statistics
      query(`
        SELECT
          COALESCE(ROUND(AVG(latency_ms)::numeric), 0) as avg_latency,
          COALESCE(ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY latency_ms)::numeric), 0) as p50_latency,
          COALESCE(ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric), 0) as p95_latency,
          COALESCE(ROUND(PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY latency_ms)::numeric), 0) as p99_latency,
          COALESCE(MIN(latency_ms), 0) as min_latency,
          COALESCE(MAX(latency_ms), 0) as max_latency,
          COUNT(*) as total_requests
        FROM inference_logs
        WHERE request_timestamp > NOW() - INTERVAL '${interval}'
      `),

      // Throughput (requests per minute)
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

      // Status breakdown
      query(`
        SELECT
          status,
          COUNT(*) as count
        FROM inference_logs
        WHERE request_timestamp > NOW() - INTERVAL '${interval}'
        GROUP BY status
        ORDER BY count DESC
      `),

      // Token usage
      query(`
        SELECT
          COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) as total_completion_tokens,
          COALESCE(SUM(total_tokens), 0) as total_all_tokens,
          COALESCE(ROUND(AVG(total_tokens)::numeric), 0) as avg_tokens_per_request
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
          COALESCE(ROUND(AVG(latency_ms)::numeric), 0) as avg_latency,
          COALESCE(SUM(total_tokens), 0) as total_tokens
        FROM inference_logs
        WHERE request_timestamp > NOW() - INTERVAL '${interval}'
        GROUP BY model, provider
        ORDER BY request_count DESC
      `),

      // Recent logs
      query(`
        SELECT id, model, provider, latency_ms, status, total_tokens, is_streaming,
               time_to_first_token_ms, request_timestamp, input_preview, output_preview
        FROM inference_logs
        WHERE request_timestamp > NOW() - INTERVAL '${interval}'
        ORDER BY request_timestamp DESC
        LIMIT 20
      `),

      // Total conversations
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'active') as active,
          COUNT(*) FILTER (WHERE status = 'completed') as completed,
          COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled
        FROM conversations
      `),
    ]);

    return NextResponse.json({
      latency: latencyStats.rows[0] || {},
      throughput: throughput.rows,
      statusBreakdown: statusBreakdown.rows,
      tokenUsage: tokenUsage.rows[0] || {},
      modelBreakdown: modelBreakdown.rows,
      recentLogs: recentLogs.rows,
      conversations: conversationCount.rows[0] || {},
    });
  } catch (error: any) {
    console.error('[Analytics] Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch analytics', message: error.message },
      { status: 500 }
    );
  }
}
