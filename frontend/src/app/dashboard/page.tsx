'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';

interface AnalyticsData {
  latency: {
    avg_latency: number;
    p50_latency: number;
    p95_latency: number;
    p99_latency: number;
    min_latency: number;
    max_latency: number;
    total_requests: number;
  };
  throughput: Array<{ bucket: string; request_count: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  tokenUsage: {
    total_prompt_tokens: number;
    total_completion_tokens: number;
    total_all_tokens: number;
    avg_tokens_per_request: number;
  };
  modelBreakdown: Array<{
    model: string;
    provider: string;
    request_count: number;
    avg_latency: number;
    total_tokens: number;
  }>;
  recentLogs: Array<{
    id: string;
    model: string;
    provider: string;
    latency_ms: number;
    status: string;
    total_tokens: number;
    is_streaming: boolean;
    time_to_first_token_ms: number;
    request_timestamp: string;
    input_preview: string;
    output_preview: string;
  }>;
  conversations: {
    total: number;
    active: number;
    completed: number;
    cancelled: number;
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('24h');
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/analytics?timeRange=${timeRange}`);
      if (!res.ok) throw new Error('Failed to fetch analytics');
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message);
      console.error('Dashboard error:', err);
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    fetchData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success': return 'var(--color-success)';
      case 'error': return 'var(--color-error)';
      case 'cancelled': return 'var(--color-warning)';
      default: return 'var(--color-info)';
    }
  };

  const totalRequests = data?.statusBreakdown?.reduce((sum, s) => sum + parseInt(String(s.count)), 0) || 0;
  const successCount = data?.statusBreakdown?.find(s => s.status === 'success')?.count || 0;
  const errorCount = data?.statusBreakdown?.find(s => s.status === 'error')?.count || 0;
  const successRate = totalRequests > 0 ? ((Number(successCount) / totalRequests) * 100).toFixed(1) : '0';

  return (
    <div className="app-layout">
      <Sidebar onNewChat={() => router.push('/')} />

      <main className="main-content">
        <div className="dashboard-page page-enter">
          <div className="dashboard-header">
            <h1>📊 Analytics Dashboard</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
              <button className="btn btn-secondary" onClick={fetchData} style={{ fontSize: '0.8rem' }}>
                🔄 Refresh
              </button>
              <div className="time-range-selector">
                {['1h', '24h', '7d'].map((t) => (
                  <button
                    key={t}
                    className={`time-range-btn ${timeRange === t ? 'active' : ''}`}
                    onClick={() => setTimeRange(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading && !data ? (
            <div className="empty-state">
              <div className="spinner" style={{ width: 40, height: 40 }}></div>
              <p style={{ marginTop: 'var(--space-md)', color: 'var(--color-text-secondary)' }}>Loading analytics...</p>
            </div>
          ) : error ? (
            <div className="empty-state">
              <div className="empty-state-icon">⚠️</div>
              <div className="empty-state-title">Failed to load analytics</div>
              <div className="empty-state-text">{error}</div>
              <button className="btn btn-primary" onClick={fetchData} style={{ marginTop: 'var(--space-md)' }}>
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Stats Cards */}
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-label">Total Requests</div>
                  <div className="stat-value">{totalRequests.toLocaleString()}</div>
                  <div className="stat-sub">in the last {timeRange}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Avg Latency</div>
                  <div className="stat-value">{data?.latency?.avg_latency || 0}<span style={{ fontSize: '1rem', opacity: 0.5 }}>ms</span></div>
                  <div className="stat-sub">P95: {data?.latency?.p95_latency || 0}ms</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Success Rate</div>
                  <div className="stat-value" style={{ color: Number(successRate) > 95 ? 'var(--color-success)' : Number(successRate) > 80 ? 'var(--color-warning)' : 'var(--color-error)' }}>
                    {successRate}%
                  </div>
                  <div className="stat-sub">{errorCount} errors</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Total Tokens</div>
                  <div className="stat-value">{(data?.tokenUsage?.total_all_tokens || 0).toLocaleString()}</div>
                  <div className="stat-sub">Avg {data?.tokenUsage?.avg_tokens_per_request || 0}/req</div>
                </div>
              </div>

              {/* Charts */}
              <div className="charts-grid">
                {/* Latency Distribution */}
                <div className="chart-card">
                  <h3>⚡ Latency Distribution</h3>
                  <div className="chart-placeholder">
                    {[
                      { label: 'Min', value: data?.latency?.min_latency || 0, max: data?.latency?.max_latency || 1, cls: 'success' },
                      { label: 'P50', value: data?.latency?.p50_latency || 0, max: data?.latency?.max_latency || 1, cls: 'accent' },
                      { label: 'P95', value: data?.latency?.p95_latency || 0, max: data?.latency?.max_latency || 1, cls: 'info' },
                      { label: 'P99', value: data?.latency?.p99_latency || 0, max: data?.latency?.max_latency || 1, cls: 'error' },
                      { label: 'Max', value: data?.latency?.max_latency || 0, max: data?.latency?.max_latency || 1, cls: 'error' },
                    ].map((item) => (
                      <div key={item.label} className="chart-bar-group">
                        <span className="chart-bar-label">{item.label}</span>
                        <div className="chart-bar">
                          <div
                            className={`chart-bar-fill ${item.cls}`}
                            style={{ width: `${Math.max(5, (item.value / (item.max || 1)) * 100)}%` }}
                          >
                            <span className="chart-bar-value">{item.value}ms</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Status Breakdown */}
                <div className="chart-card">
                  <h3>🎯 Request Status</h3>
                  <div className="chart-placeholder">
                    {data?.statusBreakdown?.length ? (
                      data.statusBreakdown.map((s) => (
                        <div key={s.status} className="chart-bar-group">
                          <span className="chart-bar-label">{s.status}</span>
                          <div className="chart-bar">
                            <div
                              className={`chart-bar-fill ${s.status === 'success' ? 'success' : s.status === 'error' ? 'error' : 'info'}`}
                              style={{ width: `${Math.max(5, (parseInt(String(s.count)) / totalRequests) * 100)}%` }}
                            >
                              <span className="chart-bar-value">{s.count}</span>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
                        <div className="empty-state-text">No data yet. Start chatting to see analytics.</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Token Usage */}
                <div className="chart-card">
                  <h3>🪙 Token Usage</h3>
                  <div className="chart-placeholder">
                    {[
                      { label: 'Prompt', value: data?.tokenUsage?.total_prompt_tokens || 0, cls: 'accent' },
                      { label: 'Completion', value: data?.tokenUsage?.total_completion_tokens || 0, cls: 'success' },
                      { label: 'Total', value: data?.tokenUsage?.total_all_tokens || 0, cls: 'info' },
                    ].map((item) => {
                      const maxVal = data?.tokenUsage?.total_all_tokens || 1;
                      return (
                        <div key={item.label} className="chart-bar-group">
                          <span className="chart-bar-label">{item.label}</span>
                          <div className="chart-bar">
                            <div
                              className={`chart-bar-fill ${item.cls}`}
                              style={{ width: `${Math.max(5, (item.value / maxVal) * 100)}%` }}
                            >
                              <span className="chart-bar-value">{item.value.toLocaleString()}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Model Breakdown */}
                <div className="chart-card">
                  <h3>🤖 Model Breakdown</h3>
                  {data?.modelBreakdown?.length ? (
                    <table className="model-table">
                      <thead>
                        <tr>
                          <th>Model</th>
                          <th>Provider</th>
                          <th>Requests</th>
                          <th>Avg Latency</th>
                          <th>Tokens</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.modelBreakdown.map((m, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{m.model}</td>
                            <td>{m.provider}</td>
                            <td>{m.request_count}</td>
                            <td>{m.avg_latency}ms</td>
                            <td>{Number(m.total_tokens).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
                      <div className="empty-state-text">No model data yet</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Conversations Summary */}
              <div style={{ maxWidth: 1200, margin: 'var(--space-xl) auto 0' }}>
                <div className="chart-card">
                  <h3>💬 Conversations Summary</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--space-md)', marginTop: 'var(--space-md)' }}>
                    {[
                      { label: 'Total', value: data?.conversations?.total || 0, color: 'var(--color-text-primary)' },
                      { label: 'Active', value: data?.conversations?.active || 0, color: 'var(--color-success)' },
                      { label: 'Completed', value: data?.conversations?.completed || 0, color: 'var(--color-info)' },
                      { label: 'Cancelled', value: data?.conversations?.cancelled || 0, color: 'var(--color-error)' },
                    ].map((item) => (
                      <div key={item.label} style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '2rem', fontWeight: 700, color: item.color }}>{item.value}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{item.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Logs */}
              <div style={{ maxWidth: 1200, margin: 'var(--space-xl) auto var(--space-2xl)' }}>
                <div className="chart-card">
                  <h3>📝 Recent Inference Logs</h3>
                  {data?.recentLogs?.length ? (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="model-table">
                        <thead>
                          <tr>
                            <th>Time</th>
                            <th>Model</th>
                            <th>Status</th>
                            <th>Latency</th>
                            <th>TTFT</th>
                            <th>Tokens</th>
                            <th>Stream</th>
                            <th>Input</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.recentLogs.map((log) => (
                            <tr key={log.id}>
                              <td style={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                                {new Date(log.request_timestamp).toLocaleTimeString()}
                              </td>
                              <td style={{ fontSize: '0.8rem' }}>{log.model}</td>
                              <td>
                                <span style={{
                                  color: getStatusColor(log.status),
                                  fontWeight: 600,
                                  fontSize: '0.8rem',
                                }}>
                                  {log.status === 'success' ? '✓' : log.status === 'error' ? '✕' : '●'} {log.status}
                                </span>
                              </td>
                              <td>{log.latency_ms}ms</td>
                              <td>{log.time_to_first_token_ms ? `${log.time_to_first_token_ms}ms` : '—'}</td>
                              <td>{log.total_tokens || '—'}</td>
                              <td>{log.is_streaming ? '🔴' : '—'}</td>
                              <td style={{
                                maxWidth: 200,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                fontSize: '0.75rem',
                                color: 'var(--color-text-secondary)',
                              }}>
                                {log.input_preview || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
                      <div className="empty-state-text">No logs yet. Start chatting to generate inference logs.</div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
