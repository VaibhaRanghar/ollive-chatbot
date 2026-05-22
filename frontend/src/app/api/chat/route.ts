import { google } from '@ai-sdk/google';
import { streamText } from 'ai';
import { query } from '@/lib/db';
import { getSDK } from '@/lib/inference-sdk';

export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages, conversationId: existingConversationId, model: modelName } = await req.json();

  const selectedModel = modelName || 'gemini-2.0-flash';
  const provider = 'google';
  let conversationId = existingConversationId;

  try {
    // Create or update conversation
    if (!conversationId) {
      // New conversation
      const firstMessage = messages.find((m: any) => m.role === 'user')?.content || 'New Chat';
      const title = typeof firstMessage === 'string'
        ? firstMessage.substring(0, 100)
        : 'New Chat';

      const result = await query(
        `INSERT INTO conversations (title, model, provider, status)
         VALUES ($1, $2, $3, 'active') RETURNING id`,
        [title, selectedModel, provider]
      );
      conversationId = result.rows[0].id;
    }

    // Save the user message
    const userMessage = messages[messages.length - 1];
    if (userMessage && userMessage.role === 'user') {
      await query(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES ($1, $2, $3)`,
        [conversationId, 'user', userMessage.content]
      );
    }

    // Set up inference logging
    const sdk = getSDK();
    const logEntry = sdk.createLogEntry({
      conversationId,
      model: selectedModel,
      provider,
      inputText: userMessage?.content || '',
    });
    logEntry.startTimer();

    // Stream response from Gemini
    const result = streamText({
      model: google(selectedModel),
      messages,
      onFinish: async ({ text, usage }) => {
        // Save assistant message
        try {
          const msgResult = await query(
            `INSERT INTO messages (conversation_id, role, content, token_count)
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [conversationId, 'assistant', text, (usage?.inputTokens || 0) + (usage?.outputTokens || 0) || null]
          );

          // Update conversation title if it's the first exchange
          await query(
            `UPDATE conversations SET updated_at = NOW() WHERE id = $1`,
            [conversationId]
          );

          // Complete the inference log
          logEntry.complete({
            outputText: text,
            promptTokens: usage?.inputTokens,
            completionTokens: usage?.outputTokens,
            totalTokens: (usage?.inputTokens || 0) + (usage?.outputTokens || 0),
            status: 'success',
            isStreaming: true,
          });
        } catch (err) {
          console.error('[Chat] Error saving response:', err);
          logEntry.complete({
            outputText: text || '',
            status: 'error',
            errorMessage: err instanceof Error ? err.message : 'Unknown error',
            isStreaming: true,
          });
        }
      },
    });

    // Record first token timing
    logEntry.recordFirstToken();

    return result.toUIMessageStreamResponse({
      headers: {
        'X-Conversation-Id': conversationId,
      },
    });
  } catch (error: any) {
    console.error('[Chat] Error:', error);

    // Log the error
    const sdk = getSDK();
    const logEntry = sdk.createLogEntry({
      conversationId: conversationId || 'unknown',
      model: selectedModel,
      provider,
      inputText: messages[messages.length - 1]?.content || '',
    });
    logEntry.startTimer();
    logEntry.complete({
      outputText: '',
      status: 'error',
      errorMessage: error.message,
    });

    return new Response(
      JSON.stringify({ error: 'Failed to generate response', message: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
