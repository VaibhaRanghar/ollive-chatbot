'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';

interface Conversation {
  id: string;
  title: string;
  status: 'active' | 'completed' | 'cancelled';
  model: string;
  provider: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  first_message?: string;
}

export default function ConversationsPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [total, setTotal] = useState(0);

  const fetchConversations = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);

      const res = await fetch(`/api/conversations?${params}`);
      const data = await res.json();
      setConversations(data.conversations || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Failed to fetch conversations:', err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const handleCancel = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch('/api/conversations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'cancelled' }),
      });
      fetchConversations();
    } catch (err) {
      console.error('Failed to cancel:', err);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this conversation? This cannot be undone.')) return;
    try {
      await fetch('/api/conversations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      fetchConversations();
    } catch (err) {
      console.error('Failed to delete:', err);
    }
  };

  const handleResume = (id: string) => {
    // Navigate to chat with conversation ID as query param
    router.push(`/?conversationId=${id}`);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="app-layout">
      <Sidebar onNewChat={() => router.push('/')} />

      <main className="main-content">
        <div className="conversations-page page-enter">
          <div className="conversations-header">
            <h1>Conversations</h1>
            <div className="search-box">
              <span>🔍</span>
              <input
                type="text"
                placeholder="Search conversations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                id="search-conversations"
              />
            </div>
          </div>

          {/* Filters */}
          <div style={{
            maxWidth: 900,
            margin: '0 auto var(--space-lg)',
            display: 'flex',
            gap: 'var(--space-sm)',
          }}>
            {['', 'active', 'completed', 'cancelled'].map((s) => (
              <button
                key={s}
                className={`time-range-btn ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {s || 'All'} {s === '' ? `(${total})` : ''}
              </button>
            ))}
          </div>

          {/* Conversation List */}
          <div className="conversation-list">
            {loading ? (
              <div className="empty-state">
                <div className="spinner" style={{ width: 40, height: 40 }}></div>
              </div>
            ) : conversations.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">💬</div>
                <div className="empty-state-title">No conversations yet</div>
                <div className="empty-state-text">
                  Start a new chat to see your conversations here
                </div>
                <button
                  className="btn btn-primary"
                  style={{ marginTop: 'var(--space-lg)' }}
                  onClick={() => router.push('/')}
                >
                  Start Chatting
                </button>
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className="conversation-card"
                  onClick={() => handleResume(conv.id)}
                  id={`conversation-${conv.id}`}
                >
                  <div className="conversation-info">
                    <div className="conversation-title">
                      {conv.title || 'Untitled Conversation'}
                    </div>
                    <div className="conversation-meta">
                      <span>🤖 {conv.model}</span>
                      <span>💬 {conv.message_count} messages</span>
                      <span>📅 {formatDate(conv.updated_at)}</span>
                    </div>
                  </div>

                  <span className={`conversation-status status-${conv.status}`}>
                    {conv.status === 'active' ? '●' : conv.status === 'completed' ? '✓' : '✕'} {conv.status}
                  </span>

                  <div className="conversation-actions">
                    {conv.status === 'active' && (
                      <>
                        <button
                          className="action-btn"
                          onClick={(e) => { e.stopPropagation(); handleResume(conv.id); }}
                          title="Resume conversation"
                        >
                          ▶ Resume
                        </button>
                        <button
                          className="action-btn danger"
                          onClick={(e) => handleCancel(conv.id, e)}
                          title="Cancel conversation"
                        >
                          ✕ Cancel
                        </button>
                      </>
                    )}
                    <button
                      className="action-btn danger"
                      onClick={(e) => handleDelete(conv.id, e)}
                      title="Delete conversation"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
