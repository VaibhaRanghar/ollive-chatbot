'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';

export default function ChatPage() {
  const searchParams = useSearchParams();

  // useRef holds the ALWAYS-CURRENT conversationId — no stale closure.
  // State is for UI re-renders only.
  const conversationIdRef = useRef<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // On mount, if the URL contains ?conversationId=..., restore that session
  useEffect(() => {
    const urlConvId = searchParams.get('conversationId');
    if (urlConvId && !conversationIdRef.current) {
      conversationIdRef.current = urlConvId;
      setConversationId(urlConvId);
    }
  }, [searchParams]);

  // When conversationId is set (e.g. from URL), load the message history from DB
  useEffect(() => {
    if (!conversationId) return;

    const loadHistory = async () => {
      try {
        const res = await fetch(`/api/conversations/messages?conversationId=${conversationId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.messages && data.messages.length > 0) {
          // Convert DB messages → AI SDK v5 UIMessage format (parts array)
          const uiMessages = data.messages.map((msg: any, idx: number) => ({
            id: msg.id || `msg-${idx}`,
            role: msg.role as 'user' | 'assistant' | 'system',
            parts: [{ type: 'text' as const, text: msg.content || '' }],
          }));
          setMessages(uiMessages);
        }
      } catch (err) {
        console.error('Failed to load conversation history:', err);
      }
    };
    loadHistory();
  // Only fire when conversationId changes, not on every setMessages reference change
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  /**
   * Custom fetch interceptor — captures X-Conversation-Id from the server response.
   * Created once (stable via useCallback).
   */
  const chatFetch = useCallback(async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await fetch(input, init);

    // Capture the conversation ID assigned by the server (only on the first message)
    if (!conversationIdRef.current) {
      const id = response.headers.get('X-Conversation-Id');
      if (id) {
        conversationIdRef.current = id;
        setConversationId(id);
      }
    }

    return response;
  }, []);

  /**
   * prepareSendMessagesRequest is the SDK's official hook for modifying the
   * final request body before it is sent. We use it to inject conversationId
   * from the ref (always current, never stale).
   */
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        fetch: chatFetch,
        prepareSendMessagesRequest: async ({ body, messages, id, trigger, messageId, ...rest }) => ({
          ...rest,
          body: {
            ...body,
            id,
            messages,
            trigger,
            messageId,
            conversationId: conversationIdRef.current, // inject latest value
          },
        }),
      }),
    [chatFetch]
  );

  const {
    messages,
    sendMessage,
    stop,
    setMessages,
    error,
    status,
  } = useChat({
    transport,
    onError: (err) => {
      console.error('Chat error:', err);
    },
  });

  const isLoading = status === 'streaming' || status === 'submitted';

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);

  const handleNewChat = useCallback(() => {
    conversationIdRef.current = null;
    setConversationId(null);
    setMessages([]);
    setInputValue('');
  }, [setMessages]);

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    sendMessage({ text: inputValue });
    setInputValue('');

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [inputValue, isLoading, sendMessage]);

  const handleSuggestionClick = useCallback((text: string) => {
    sendMessage({ text });
  }, [sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };


  // Helper to extract text content from message parts
  const getMessageText = (message: typeof messages[0]) => {
    if (message.parts && message.parts.length > 0) {
      return message.parts
        .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
        .map((part) => part.text)
        .join('');
    }
    return '';
  };

  return (
    <div className="app-layout">
      <Sidebar onNewChat={handleNewChat} />

      <main className="main-content">
        <div className="content-header">
          <h1>
            {conversationId ? '💬 Chat' : '✨ New Chat'}
          </h1>
          <div className="header-actions">
            {conversationId && (
              <button
                className="btn btn-danger"
                onClick={async () => {
                  try {
                    await fetch('/api/conversations', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: conversationId, status: 'cancelled' }),
                    });
                    handleNewChat();
                  } catch (err) {
                    console.error('Failed to cancel:', err);
                  }
                }}
                id="cancel-conversation-btn"
              >
                ✕ Cancel Conversation
              </button>
            )}
          </div>
        </div>

        <div className="chat-container">
          {messages.length === 0 ? (
            <div className="welcome-screen page-enter">
              <div className="welcome-logo">Ollive</div>
              <p className="welcome-subtitle">
                AI-powered assistant with real-time inference logging and analytics
              </p>
              <div className="welcome-suggestions">
                <div
                  className="suggestion-card"
                  onClick={() => handleSuggestionClick('Explain how insurance claims processing works')}
                  id="suggestion-1"
                >
                  <div className="suggestion-icon">🏥</div>
                  <div className="suggestion-text">Explain how insurance claims processing works</div>
                </div>
                <div
                  className="suggestion-card"
                  onClick={() => handleSuggestionClick('What are the key metrics for monitoring AI model performance?')}
                  id="suggestion-2"
                >
                  <div className="suggestion-icon">📊</div>
                  <div className="suggestion-text">Key metrics for monitoring AI model performance</div>
                </div>
                <div
                  className="suggestion-card"
                  onClick={() => handleSuggestionClick('Help me write a Python function to calculate risk scores')}
                  id="suggestion-3"
                >
                  <div className="suggestion-icon">🐍</div>
                  <div className="suggestion-text">Write a Python function to calculate risk scores</div>
                </div>
                <div
                  className="suggestion-card"
                  onClick={() => handleSuggestionClick('What is the difference between term and whole life insurance?')}
                  id="suggestion-4"
                >
                  <div className="suggestion-icon">📋</div>
                  <div className="suggestion-text">Difference between term and whole life insurance</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="messages-area" id="messages-area">
              {messages.map((message) => {
                const text = getMessageText(message);
                return (
                  <div key={message.id} className="message">
                    <div className={`message-avatar ${message.role}`}>
                      {message.role === 'user' ? 'U' : '🫒'}
                    </div>
                    <div className="message-content">
                      <div className="message-role">
                        {message.role === 'user' ? 'You' : 'Ollive AI'}
                      </div>
                      <div className="message-text">
                        {text.split('\n').map((line, j) => (
                          <p key={j}>{line || '\u00A0'}</p>
                        ))}
                      </div>

                    </div>
                  </div>
                );
              })}
              {isLoading && messages.length > 0 && messages[messages.length - 1]?.role === 'user' && (
                <div className="message">
                  <div className="message-avatar assistant">🫒</div>
                  <div className="message-content">
                    <div className="message-role">Ollive AI</div>
                    <div className="typing-indicator">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                  </div>
                </div>
              )}
              {error && (
                <div className="message">
                  <div className="message-avatar assistant" style={{ background: 'var(--color-error)' }}>!</div>
                  <div className="message-content">
                    <div className="message-role" style={{ color: 'var(--color-error)' }}>Error</div>
                    <div className="message-text" style={{ color: 'var(--color-error)' }}>
                      <p>Something went wrong. Please try again.</p>
                      <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>{error.message}</p>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          <div className="chat-input-container">
            <div className="chat-input-wrapper">
              <form onSubmit={handleSubmit} id="chat-form" className="chat-input-box">
                <textarea
                  ref={textareaRef}
                  className="chat-input"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Send a message to Ollive AI..."
                  rows={1}
                  disabled={isLoading}
                  id="chat-input"
                />
                {isLoading ? (
                  <button
                    type="button"
                    className="send-btn stop-btn"
                    onClick={stop}
                    id="stop-btn"
                  >
                    ■
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="send-btn"
                    disabled={!inputValue.trim()}
                    id="send-btn"
                  >
                    ↑
                  </button>
                )}
              </form>
              <div className="input-footer">
                Ollive AI can make mistakes. Verify important information.
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
