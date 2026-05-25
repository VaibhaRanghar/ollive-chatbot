# Architecture Notes — Ollive Inference Logging System

## System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        Next.js Frontend (Port 3000)               │
│                                                                    │
│  ┌─────────────┐  ┌─────────────────┐  ┌──────────────────────┐  │
│  │   Chat UI    │  │  Conversations  │  │  Analytics Dashboard │  │
│  │  (Streaming) │  │  (List/Resume)  │  │  (Latency/Tokens)   │  │
│  └──────┬───────┘  └────────┬────────┘  └──────────┬───────────┘  │
│         │                   │                      │               │
│  ┌──────▼───────────────────▼──────────────────────▼───────────┐  │
│  │                   API Routes (BFF Layer)                     │  │
│  │   POST /api/chat     GET /api/conversations                 │  │
│  │   GET /api/analytics  GET /api/conversations/messages       │  │
│  └──────┬──────────────────────────────────────────────────────┘  │
│         │                                                          │
│  ┌──────▼──────────────────────────────────────────────────────┐  │
│  │              Inference SDK (Lightweight Wrapper)             │  │
│  │                                                              │  │
│  │  • Wraps LLM API calls (Gemini, OpenAI, Anthropic)          │  │
│  │  • Captures: latency, tokens, TTFT, model, provider         │  │
│  │  • PII redaction on input/output previews                   │  │
│  │  • Fire-and-forget async log shipping                       │  │
│  └──────┬──────────────────────────────────────────────────────┘  │
└─────────┼────────────────────────────────────────────────────────┘
          │
          │ HTTP POST (async, non-blocking)
          ▼
┌───────────────────────────────────────────────────────┐
│          Ingestion Service (Express.js, Port 4000)     │
│                                                        │
│  ┌──────────┐    ┌──────────┐    ┌──────────────────┐ │
│  │ Validate  │───▶│ Process  │───▶│  Store to DB     │ │
│  │  (Zod)   │    │ (Extract)│    │  (PostgreSQL)    │ │
│  └──────────┘    └──────────┘    └──────────────────┘ │
│        │               │                │              │
│  ┌─────▼───────────────▼────────────────▼────────────┐│
│  │         Event Bus (Node.js EventEmitter)           ││
│  │   log:received → log:validated → log:processed     ││
│  │              → log:stored / log:error              ││
│  └───────────────────────────────────────────────────┘│
│                                                        │
│  Features:                                             │
│  • Rate limiting (200 req/min)                         │
│  • API key authentication                              │
│  • CORS configured for frontend                        │
│  • Zod schema validation                              │
│  • Batch ingestion support                             │
└────────────────┬──────────────────────────────────────┘
                 │
                 ▼
┌───────────────────────────────────────────────────────┐
│              PostgreSQL 16 (Port 5432)                 │
│                                                        │
│  ┌─────────────────┐  ┌─────────────────────────────┐ │
│  │  conversations   │  │  messages                   │ │
│  │  - id (UUID)     │  │  - id (UUID)                │ │
│  │  - title         │  │  - conversation_id (FK)     │ │
│  │  - status        │  │  - role (user/assistant)    │ │
│  │  - model         │  │  - content                  │ │
│  │  - provider      │  │  - token_count              │ │
│  │  - metadata      │  │  - created_at               │ │
│  └─────────────────┘  └─────────────────────────────┘ │
│                                                        │
│  ┌─────────────────┐  ┌─────────────────────────────┐ │
│  │ inference_logs   │  │  error_logs                 │ │
│  │ - latency_ms     │  │  - error_type               │ │
│  │ - tokens (3 col) │  │  - error_message            │ │
│  │ - status         │  │  - stack_trace              │ │
│  │ - TTFT           │  │  - inference_log_id (FK)    │ │
│  │ - input/output   │  └─────────────────────────────┘ │
│  │   preview (PII   │                                  │
│  │   redacted)      │                                  │
│  └─────────────────┘                                   │
└───────────────────────────────────────────────────────┘
```

---

## Ingestion Flow

### 1. Request Path
1. User sends a message via the Chat UI
2. Next.js API route receives the request
3. **Inference SDK** wraps the LLM call:
   - Records `startTime` before calling the model API
   - Records `firstTokenTime` when streaming begins
   - Records `endTime` after completion
4. Response is streamed back to the user (token-by-token)
5. On completion, the SDK fires a **fire-and-forget** HTTP POST to the ingestion service
6. The ingestion service validates, processes, and stores the log

### 2. Fire-and-Forget Pattern
The SDK sends logs **asynchronously** without awaiting a response. This ensures:
- **Zero latency impact** on the user's chat experience
- **Resilience**: If ingestion is down, the chat still works
- Logs are best-effort, not guaranteed delivery

### 3. Ingestion Pipeline (Event-Driven)
```
Request → Validate (Zod) → EventBus[log:received]
                         → EventBus[log:validated]
                         → Process (extract metadata)
                         → EventBus[log:processed]
                         → Store to PostgreSQL
                         → EventBus[log:stored]
```

Each step emits an event, allowing future extension (alerting, webhooks, streaming to external systems) without modifying the core pipeline.

---

## Logging Strategy

### What We Capture
| Field | Description | Why |
|-------|-------------|-----|
| `model` | Model identifier (e.g., gemini-2.5-flash) | Track which models are used |
| `provider` | API provider (google, openai, anthropic) | Multi-provider analytics |
| `latency_ms` | End-to-end latency | Performance monitoring |
| `time_to_first_token_ms` | Time to first token (streaming) | Perceived responsiveness |
| `prompt_tokens` | Input tokens | Cost tracking |
| `completion_tokens` | Output tokens | Cost tracking |
| `total_tokens` | Total tokens | Usage limits |
| `status` | success/error/cancelled/timeout | Reliability tracking |
| `input_preview` | First 200 chars of input (PII redacted) | Debugging |
| `output_preview` | First 200 chars of output (PII redacted) | Quality monitoring |
| `is_streaming` | Whether streaming was used | Feature adoption |
| `conversation_id` | Links to conversation | Session tracking |

### PII Redaction
Before storing input/output previews, we redact:
- Email addresses → `[EMAIL_REDACTED]`
- Phone numbers → `[PHONE_REDACTED]`
- SSN patterns → `[SSN_REDACTED]`
- Credit card numbers → `[CC_REDACTED]`
- IP addresses → `[IP_REDACTED]`

---

## Scaling Considerations

### Current Architecture (Suitable for ~1000 req/min)
- Single PostgreSQL instance with proper indexing
- Single ingestion service with connection pooling
- Next.js with built-in API routes

### Scaling to 10K+ req/min
1. **Ingestion Service**:
   - Replace EventEmitter with a **message queue** (Redis Streams, Kafka, or SQS)
   - Run multiple ingestion workers behind a load balancer
   - Implement batch writes to reduce DB round-trips

2. **Database**:
   - Add **read replicas** for analytics queries
   - Implement **table partitioning** on `inference_logs` by `request_timestamp` (monthly partitions)
   - Add a **time-series database** (TimescaleDB or ClickHouse) for high-volume analytics
   - Consider **archiving** old logs to object storage (S3)

3. **Frontend**:
   - Deploy Next.js on edge (Vercel Edge Functions)
   - Add caching layer (Redis) for conversation history
   - Implement WebSocket for real-time dashboard updates

4. **Infrastructure**:
   - Kubernetes deployment with HPA (Horizontal Pod Autoscaler)
   - Add observability: Prometheus + Grafana for system metrics
   - Circuit breaker pattern for ingestion calls

---

## Failure Handling

### SDK → Ingestion Communication
- **Fire-and-forget**: Log shipping never blocks the main chat flow
- **Silent failures**: If ingestion is unreachable, errors are logged to console but don't affect the user
- **Retry policy**: Currently none (simple approach). For production, add exponential backoff with a dead-letter queue.

### Ingestion Service
- **Validation errors**: Return 400 with specific Zod error details
- **Database errors**: Return 500, log error details, emit `log:error` event
- **Rate limiting**: 200 req/min per IP to prevent abuse

### Database
- **Connection pooling**: Max 20 connections with 30s idle timeout
- **Slow query detection**: Queries >1s are logged as warnings
- **Transaction isolation**: Default PostgreSQL READ COMMITTED — sufficient for our write-heavy workload

### Chat Flow
- **Model API errors**: Caught and returned to user with error display
- **Streaming interruptions**: AbortController support for client-side cancellation
- **DB write failures**: Chat response is still delivered even if message persistence fails

---

## Tradeoffs

| Decision | Tradeoff | Reasoning |
|----------|----------|-----------|
| PostgreSQL over MongoDB | Less flexible schema, but stronger consistency + joins | Analytics queries benefit from SQL; inference logs have a well-defined schema |
| Fire-and-forget logging | May lose logs during ingestion downtime | Acceptable: logging should never degrade chat UX |
| EventEmitter over Kafka | Not durable, single-process only | Appropriate for current scale; easy to swap for Kafka later |
| PII regex over ML-based | May miss context-dependent PII | Regex is fast and catches common patterns; ML would add latency |
| Single ingestion service | Single point of failure for logging | Mitigated by fire-and-forget; chat works independently |
| Vercel AI SDK | Vendor dependency for streaming protocol | Massive DX improvement; supports multi-provider with minimal code |

---

## What I Would Improve With More Time

1. **Message queue** (Redis/Kafka) between SDK and ingestion for durability
2. **WebSocket dashboard** with real-time updates instead of polling
3. **Prompt caching** to reduce redundant API calls
4. **User authentication** (OAuth2/JWT) for multi-tenant support
5. **Rate limiting per user** rather than per IP
6. **Comprehensive test suite** (unit + integration + e2e)
7. **CI/CD pipeline** with automated testing and deployment
8. **Kubernetes manifests** with Helm charts for production deployment
9. **Cost estimation** per conversation based on token usage
10. **Export functionality** for conversations and analytics data
