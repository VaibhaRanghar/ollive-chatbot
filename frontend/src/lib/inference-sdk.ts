import { truncateAndRedact } from './pii-redactor';

export interface InferenceLog {
  conversationId: string;
  messageId?: string;
  model: string;
  provider: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  status: 'success' | 'error' | 'cancelled' | 'timeout';
  errorMessage?: string;
  inputPreview?: string;
  outputPreview?: string;
  isStreaming: boolean;
  timeToFirstTokenMs?: number;
  requestTimestamp: string;
  responseTimestamp?: string;
  metadata?: Record<string, any>;
}

interface SDKConfig {
  ingestionUrl: string;
  apiKey?: string;
  enabled?: boolean;
}

class InferenceSDK {
  private config: SDKConfig;
  private logQueue: InferenceLog[] = [];
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(config: SDKConfig) {
    this.config = {
      enabled: true,
      ...config,
    };
  }

  /**
   * Wrap an inference call to capture metadata and send logs.
   * Returns the result and fires log asynchronously.
   */
  createLogEntry(params: {
    conversationId: string;
    messageId?: string;
    model: string;
    provider: string;
    inputText: string;
  }): {
    startTimer: () => void;
    recordFirstToken: () => void;
    complete: (result: {
      outputText: string;
      promptTokens?: number;
      completionTokens?: number;
      totalTokens?: number;
      status: InferenceLog['status'];
      errorMessage?: string;
      isStreaming?: boolean;
    }) => void;
  } {
    let startTime: number;
    let firstTokenTime: number | undefined;

    return {
      startTimer: () => {
        startTime = Date.now();
      },
      recordFirstToken: () => {
        if (!firstTokenTime) {
          firstTokenTime = Date.now();
        }
      },
      complete: (result) => {
        const endTime = Date.now();
        const log: InferenceLog = {
          conversationId: params.conversationId,
          messageId: params.messageId,
          model: params.model,
          provider: params.provider,
          latencyMs: endTime - startTime,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
          status: result.status,
          errorMessage: result.errorMessage,
          inputPreview: truncateAndRedact(params.inputText, 200),
          outputPreview: truncateAndRedact(result.outputText, 200),
          isStreaming: result.isStreaming || false,
          timeToFirstTokenMs: firstTokenTime ? firstTokenTime - startTime : undefined,
          requestTimestamp: new Date(startTime).toISOString(),
          responseTimestamp: new Date(endTime).toISOString(),
          metadata: {},
        };

        // Fire and forget — don't block the response
        this.sendLog(log).catch((err) => {
          console.error('[SDK] Failed to send log:', err);
        });
      },
    };
  }

  private async sendLog(log: InferenceLog): Promise<void> {
    if (!this.config.enabled) return;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.config.apiKey) {
        headers['X-API-Key'] = this.config.apiKey;
      }

      const response = await fetch(this.config.ingestionUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(log),
      });

      if (!response.ok) {
        console.error(`[SDK] Ingestion responded with ${response.status}`);
      }
    } catch (err) {
      // Silent fail — we never want logging to break the main flow
      console.error('[SDK] Log delivery failed:', err);
    }
  }
}

// Singleton instance
let sdkInstance: InferenceSDK | null = null;

export function getSDK(): InferenceSDK {
  if (!sdkInstance) {
    sdkInstance = new InferenceSDK({
      ingestionUrl: (process.env.INGESTION_URL || 'http://localhost:4000') + '/api/logs',
      apiKey: process.env.INGESTION_API_KEY,
      enabled: process.env.DISABLE_LOGGING !== 'true',
    });
  }
  return sdkInstance;
}

export default InferenceSDK;
