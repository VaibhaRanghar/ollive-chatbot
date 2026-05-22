import { z } from 'zod';

export const InferenceLogSchema = z.object({
  conversationId: z.string().uuid(),
  messageId: z.string().uuid().optional(),
  model: z.string().min(1).max(100),
  provider: z.string().min(1).max(50),
  latencyMs: z.number().int().min(0),
  promptTokens: z.number().int().min(0).optional(),
  completionTokens: z.number().int().min(0).optional(),
  totalTokens: z.number().int().min(0).optional(),
  status: z.enum(['success', 'error', 'cancelled', 'timeout']),
  errorMessage: z.string().optional(),
  inputPreview: z.string().max(500).optional(),
  outputPreview: z.string().max(500).optional(),
  isStreaming: z.boolean().default(false),
  timeToFirstTokenMs: z.number().int().min(0).optional(),
  requestTimestamp: z.string().datetime(),
  responseTimestamp: z.string().datetime().optional(),
  metadata: z.record(z.any()).optional(),
});

export const BatchLogSchema = z.object({
  logs: z.array(InferenceLogSchema).min(1).max(100),
});

export const ErrorLogSchema = z.object({
  inferenceLogId: z.string().uuid(),
  errorType: z.string().max(100),
  errorMessage: z.string(),
  stackTrace: z.string().optional(),
});

export type InferenceLogPayload = z.infer<typeof InferenceLogSchema>;
export type BatchLogPayload = z.infer<typeof BatchLogSchema>;
export type ErrorLogPayload = z.infer<typeof ErrorLogSchema>;

export function validateInferenceLog(data: unknown) {
  return InferenceLogSchema.safeParse(data);
}

export function validateBatchLog(data: unknown) {
  return BatchLogSchema.safeParse(data);
}

export function validateErrorLog(data: unknown) {
  return ErrorLogSchema.safeParse(data);
}
