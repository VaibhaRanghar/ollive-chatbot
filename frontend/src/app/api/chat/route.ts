import { google } from '@ai-sdk/google';
import { streamText, UIMessage, convertToModelMessages } from 'ai';
import { query } from '@/lib/db';
import { getSDK } from '@/lib/inference-sdk';

export const maxDuration = 60;

/**
 * Extract text content from a UIMessage (v5 uses parts, not content)
 */
function getMessageText(message: any): string {
  // v5 format: message.parts is an array of { type: 'text', text: '...' }
  if (message.parts && Array.isArray(message.parts)) {
    return message.parts
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('');
  }
  // Fallback for v4 or plain format
  if (typeof message.content === 'string') {
    return message.content;
  }
  return '';
}

export async function POST(req: Request) {
  const { messages, conversationId: existingConversationId, model: modelName } = await req.json();

  const selectedModel = modelName || 'gemini-2.5-flash';
  const provider = 'google';
  let conversationId = existingConversationId;

  try {
    // Extract user message text
    const userMessage = messages[messages.length - 1];
    const userText = getMessageText(userMessage);

    // Create or update conversation
    if (!conversationId) {
      const title = userText ? userText.substring(0, 100) : 'New Chat';

      const result = await query(
        `INSERT INTO conversations (title, model, provider, status)
         VALUES ($1, $2, $3, 'active') RETURNING id`,
        [title, selectedModel, provider]
      );
      conversationId = result.rows[0].id;
    }

    // Save the user message
    if (userMessage && userMessage.role === 'user' && userText) {
      await query(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES ($1, $2, $3)`,
        [conversationId, 'user', userText]
      );
    }

    // Set up inference logging
    const sdk = getSDK();
    const logEntry = sdk.createLogEntry({
      conversationId,
      model: selectedModel,
      provider,
      inputText: userText,
    });
    logEntry.startTimer();

    // Convert UIMessages to model messages for streamText
    const modelMessages = await convertToModelMessages(messages);

    // Stream response from Gemini
    const result = streamText({
      model: google(selectedModel),
      messages: modelMessages,
      onFinish: async ({ text, usage }) => {
        // Save assistant message
        try {
          await query(
            `INSERT INTO messages (conversation_id, role, content, token_count)
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [conversationId, 'assistant', text, (usage?.inputTokens || 0) + (usage?.outputTokens || 0) || null]
          );

          // Update conversation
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
      inputText: getMessageText(messages[messages.length - 1]) || '',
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
