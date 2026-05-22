# 🫒 Ollive AI Chatbot — Inference Logging & Analytics Platform

A full-stack AI chatbot with a lightweight inference logging SDK, ingestion pipeline, and real-time analytics dashboard. Built with **Next.js 15**, **Gemini 2.0 Flash**, **Express.js**, and **PostgreSQL**.

![License](https://img.shields.io/badge/license-MIT-green)
![Node](https://img.shields.io/badge/node-20+-blue)
![TypeScript](https://img.shields.io/badge/typescript-5.6-blue)
![Docker](https://img.shields.io/badge/docker-compose-blue)

---

## ✨ Features

### Core
- 💬 **Multi-turn Chatbot** with streaming responses (Gemini 2.0 Flash)
- 📦 **Lightweight Inference SDK** — wraps LLM calls, captures metadata (latency, tokens, TTFT)
- 🔄 **Ingestion Pipeline** — validates, processes, and stores inference logs
- 🗄️ **PostgreSQL Storage** — sensible schema for conversations, messages, and logs

### Bonus
- 🔌 **Multi-provider Support** — Gemini, OpenAI, Anthropic (via Vercel AI SDK)
- 🔴 **Streaming Responses** — token-by-token with time-to-first-token metrics
- 📊 **Analytics Dashboard** — latency (p50/p95/p99), throughput, errors, token usage
- 🐳 **Docker Compose** — one-command setup (`docker-compose up`)
- 📡 **Event-based Architecture** — EventEmitter pipeline in ingestion service
- 🛡️ **PII Redaction** — emails, phones, SSNs, credit cards redacted before logging
- 💬 **Conversation Management** — list, resume, and cancel conversations

---

## 🏗️ Architecture

```
Frontend (Next.js)  →  Inference SDK  →  Ingestion Service (Express)  →  PostgreSQL
     ↕                                          ↕
  Chat UI                                   Event Bus
  Conversations                         (log:received → validated → stored)
  Dashboard
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed architecture notes.

---

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

```bash
# 1. Clone and enter the project
git clone https://github.com/yourusername/ollive-chatbot.git
cd ollive-chatbot

# 2. Set up environment
cp .env.example .env
# Edit .env and add your GOOGLE_GENERATIVE_AI_API_KEY

# 3. Start everything
docker-compose up --build

# 4. Open http://localhost:3000
```

### Option 2: Local Development

**Prerequisites**: Node.js 20+, PostgreSQL 16+

```bash
# 1. Set up PostgreSQL database
createdb ollive
psql ollive < ingestion/src/db/schema.sql

# 2. Set up environment
cp .env.example .env
# Edit .env with your API keys and DATABASE_URL

# 3. Start the ingestion service
cd ingestion
npm install
npm run dev
# Running on http://localhost:4000

# 4. Start the frontend (in a new terminal)
cd frontend
npm install
npm run dev
# Running on http://localhost:3000
```

---

## 📁 Project Structure

```
ollive-chatbot/
├── frontend/                 # Next.js 15 App
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx            # Chat interface
│   │   │   ├── conversations/      # Conversation management
│   │   │   ├── dashboard/          # Analytics dashboard
│   │   │   └── api/                # API routes
│   │   │       ├── chat/           # Streaming chat endpoint
│   │   │       ├── conversations/  # CRUD + messages
│   │   │       └── analytics/      # Dashboard data
│   │   ├── components/             # React components
│   │   └── lib/
│   │       ├── inference-sdk.ts    # Lightweight SDK
│   │       ├── pii-redactor.ts     # PII redaction
│   │       └── db.ts              # Database client
│
├── ingestion/                # Express.js Ingestion Service
│   ├── src/
│   │   ├── index.ts               # Server entry
│   │   ├── routes/logs.ts         # Ingestion endpoints
│   │   ├── services/
│   │   │   ├── event-bus.ts       # Event-based architecture
│   │   │   ├── validator.ts       # Zod validation
│   │   │   └── processor.ts       # Log processing + analytics
│   │   ├── middleware/auth.ts     # API key auth
│   │   └── db/
│   │       ├── client.ts          # PostgreSQL client
│   │       └── schema.sql         # Database schema
│
├── docs/ARCHITECTURE.md      # Architecture notes
├── docker-compose.yml        # One-command setup
├── Dockerfile.frontend
├── Dockerfile.ingestion
└── .env.example
```

---

## 🗄️ Schema Design

### Tables

| Table | Purpose |
|-------|---------|
| `conversations` | Stores conversation metadata (title, status, model, provider) |
| `messages` | Chat history linked to conversations (role, content, tokens) |
| `inference_logs` | SDK telemetry (latency, tokens, TTFT, status, PII-redacted previews) |
| `error_logs` | Detailed error tracking linked to inference logs |

### Design Decisions

- **UUIDs** for all primary keys — no sequential ID leakage
- **JSONB metadata** columns for extensibility without schema migrations
- **Separate error_logs** table for easy error querying without scanning all inference logs
- **Indexed columns**: conversation_id, request_timestamp (DESC), status, model — optimized for dashboard queries
- **Auto-update trigger** on `conversations.updated_at` for accurate sorting
- **Input/output previews** are truncated (200 chars) and PII-redacted before storage

### Schema Tradeoffs

| Decision | Reasoning |
|----------|-----------|
| PostgreSQL over MongoDB | Analytics queries (percentiles, aggregations, joins) benefit from SQL |
| Separate messages table | Normalized design allows efficient conversation resumption queries |
| JSONB for metadata | Flexible extension point without ALTER TABLE migrations |
| Cascading deletes | Deleting a conversation cleans up all associated data |

---

## 📊 Dashboard Metrics

The analytics dashboard provides:

- **Latency**: Avg, P50, P95, P99, Min, Max
- **Throughput**: Requests per minute (time series)
- **Error Rate**: Success vs. failure breakdown
- **Token Usage**: Prompt, completion, and total tokens
- **Model Breakdown**: Per-model comparison (requests, latency, tokens)
- **Conversation Summary**: Total, active, completed, cancelled
- **Recent Logs**: Last 20 inference logs with full metadata

---

## 🛡️ PII Redaction

Before logging input/output previews, the SDK redacts:
- Email addresses → `[EMAIL_REDACTED]`
- Phone numbers (US & international) → `[PHONE_REDACTED]`
- Social Security Numbers → `[SSN_REDACTED]`
- Credit card numbers → `[CC_REDACTED]`
- IP addresses → `[IP_REDACTED]`

---

## 🔧 API Endpoints

### Frontend (Next.js)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/chat` | Stream chat response |
| GET | `/api/conversations` | List conversations |
| POST | `/api/conversations` | Create conversation |
| PATCH | `/api/conversations` | Update status/title |
| DELETE | `/api/conversations` | Delete conversation |
| GET | `/api/conversations/messages` | Get conversation history |
| GET | `/api/analytics` | Dashboard analytics |

### Ingestion Service
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/logs` | Ingest single log |
| POST | `/api/logs/batch` | Batch ingestion |
| GET | `/api/logs/analytics` | Analytics data |
| GET | `/api/logs/health` | Health check |

---

## ⚙️ Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GOOGLE_GENERATIVE_AI_API_KEY` | ✅ | Gemini API key |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `INGESTION_URL` | ✅ | Ingestion service URL |
| `INGESTION_API_KEY` | ❌ | API key for ingestion auth |
| `OPENAI_API_KEY` | ❌ | OpenAI API key (multi-provider) |
| `ANTHROPIC_API_KEY` | ❌ | Anthropic API key (multi-provider) |
| `DISABLE_LOGGING` | ❌ | Set to `true` to disable inference logging |

---

## 🔮 What I Would Improve With More Time

1. **Message queue** (Redis Streams/Kafka) for durable log delivery
2. **WebSocket dashboard** with real-time streaming updates
3. **Comprehensive test suite** (Jest + Playwright)
4. **User authentication** (OAuth2) for multi-tenant support
5. **Cost estimation** per conversation based on token pricing
6. **Kubernetes manifests** with Helm charts
7. **CI/CD pipeline** with automated testing
8. **Prompt caching** for repeated queries
9. **Export functionality** for conversations and analytics
10. **Rate limiting per user** instead of per IP

---

## 📄 License

MIT

---

Built with ❤️ for Ollive AI
