'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

interface SidebarProps {
  onNewChat: () => void;
}

export default function Sidebar({ onNewChat }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="sidebar" id="sidebar">
      <div className="sidebar-header">
        <span className="sidebar-logo">Ollive</span>
        <span className="badge badge-accent">AI</span>
      </div>

      <button className="new-chat-btn" onClick={onNewChat} id="new-chat-btn">
        <span>＋</span>
        New Chat
      </button>

      <nav className="sidebar-nav">
        <div className="nav-section-title">Main</div>
        <Link
          href="/"
          className={`nav-item ${pathname === '/' ? 'active' : ''}`}
          id="nav-chat"
        >
          <span className="nav-icon">💬</span>
          Chat
        </Link>
        <Link
          href="/conversations"
          className={`nav-item ${pathname === '/conversations' ? 'active' : ''}`}
          id="nav-conversations"
        >
          <span className="nav-icon">📋</span>
          Conversations
        </Link>
        <Link
          href="/dashboard"
          className={`nav-item ${pathname === '/dashboard' ? 'active' : ''}`}
          id="nav-dashboard"
        >
          <span className="nav-icon">📊</span>
          Dashboard
        </Link>

        <div className="nav-section-title">System</div>
        <div className="nav-item" style={{ cursor: 'default', opacity: 0.6 }}>
          <span className="nav-icon">🔧</span>
          <span style={{ fontSize: '0.8rem' }}>Gemini 2.0 Flash</span>
        </div>
        <div className="nav-item" style={{ cursor: 'default', opacity: 0.6 }}>
          <span className="nav-icon">🟢</span>
          <span style={{ fontSize: '0.8rem' }}>Ingestion Active</span>
        </div>
      </nav>

      <div className="sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.9rem' }}>🫒</span>
          <span>Ollive AI &copy; 2025</span>
        </div>
      </div>
    </aside>
  );
}
