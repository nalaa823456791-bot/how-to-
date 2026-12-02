import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ThinkingLevel, type Content, type Part } from '@google/genai';
import { GeminiKeyPool, sanitizeErrorMessage } from './server/geminiPool.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const FAST_MODEL = 'gemini-4-hydrogen';
const THINKING_MODEL = 'gemini-4-carbon';

const ALLOWED_ATTACHMENT_MIME_PREFIXES = ['image/', 'text/'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/json',
  'application/javascript',
  'application/typescript',
  'application/xml',
  'application/x-python-code',
]);

interface IncomingAttachment {
  name?: string;
  mimeType: string;
  data: string;
}

interface IncomingMessage {
  role: 'user' | 'model';
  text: string;
  attachments?: IncomingAttachment[];
}

interface ChatRequestBody {
  section: 'chat' | 'coding';
  thinkingMode?: boolean;
  codingLanguage?: string;
  messages: IncomingMessage[];
}

function isAllowedMime(mime: string): boolean {
  const normalized = mime.toLowerCase().trim();
  if (ALLOWED_EXACT_MIMES.has(normalized)) return true;
  return ALLOWED_ATTACHMENT_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function buildSystemInstruction(section: 'chat' | 'coding', codingLanguage?: string): string {
  if (section === 'coding') {
    const langFocus =
      codingLanguage && codingLanguage !== 'Auto'
        ? `Primary target stack/language: ${codingLanguage}.`
        : 'Adapt cleanly to whatever language or framework the user asks about.';

    return [
      'You are an expert senior software engineer and coding assistant inside Gemini Workspace (Coding Section).',
      langFocus,
      'Provide clean, production-grade, well-structured, and secure code.',
      'Always wrap code snippets in properly labeled Markdown fenced code blocks (e.g. ```html, ```tsx, ```python, ```ts, ```sql) so they render in the Coding Workbench.',
      'When asked to build a web page or web UI, make index.html the main entry file (self-contained ```html block or main ```html file paired with ```css/```js) so it runs immediately in the live preview.',
      'Be concise with prose, precise with edge cases, and respond naturally in the user’s language (including English, Urdu, or Roman Urdu).',
    ].join(' ');
  }

  return [
    'You are a helpful, articulate, and thoughtful AI assistant inside Gemini Workspace (Chat Section).',
    'Provide clear, accurate, well-formatted answers using Markdown when helpful.',
    'Adapt seamlessly to the user’s language—including English, Urdu, and Roman Urdu—matching their tone naturally.',
  ].join(' ');
}

function toGenAIContents(messages: IncomingMessage[]): Content[] {
  return messages.map((msg) => {
    const parts: Part[] = [];

    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments.slice(0, 4)) {
        if (!att || typeof att.mimeType !== 'string' || typeof att.data !== 'string') continue;
        if (!isAllowedMime(att.mimeType)) continue;
        // Validate base64 length (~10MB limit per attachment)
        if (att.data.length > 14_000_000) continue;

        if (att.mimeType.startsWith('text/') || ALLOWED_EXACT_MIMES.has(att.mimeType.toLowerCase())) {
          try {
            const decoded = Buffer.from(att.data, 'base64').toString('utf8');
            const label = att.name ? `File: ${att.name}` : 'Attached file';
            parts.push({ text: `[${label}]\n\`\`\`\n${decoded}\n\`\`\`` });
            continue;
          } catch {
            // Fall through to inlineData if decoding fails
          }
        }

        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.data,
          },
        });
      }
    }

    if (msg.text && msg.text.trim()) {
      parts.push({ text: msg.text });
    } else if (parts.length === 0) {
      parts.push({ text: ' ' });
    }

    return {
      role: msg.role === 'model' ? 'model' : 'user',
      parts,
    };
  });
}

function validateChatPayload(body: unknown): { ok: true; data: ChatRequestBody } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const record = body as Record<string, unknown>;
  const section = record.section === 'coding' ? 'coding' : record.section === 'chat' ? 'chat' : null;
  if (!section) {
    return { ok: false, error: 'Invalid workspace section. Expected "chat" or "coding".' };
  }

  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return { ok: false, error: 'At least one message is required.' };
  }

  const sanitizedMessages: IncomingMessage[] = [];
  for (const item of record.messages.slice(-30)) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Malformed message item.' };
    }
    const m = item as Record<string, unknown>;
    const role = m.role === 'model' ? 'model' : m.role === 'user' ? 'user' : null;
    if (!role) {
      return { ok: false, error: 'Invalid message role.' };
    }
    const text = typeof m.text === 'string' ? m.text : '';
    const attachments = Array.isArray(m.attachments) ? (m.attachments as IncomingAttachment[]) : undefined;
    if (!text.trim() && (!attachments || attachments.length === 0)) {
      continue;
    }
    sanitizedMessages.push({ role, text, attachments });
  }

  if (sanitizedMessages.length === 0) {
    return { ok: false, error: 'Message content cannot be empty.' };
  }

  return {
    ok: true,
    data: {
      section,
      thinkingMode: Boolean(record.thinkingMode),
      codingLanguage: typeof record.codingLanguage === 'string' ? record.codingLanguage.slice(0, 40) : undefined,
      messages: sanitizedMessages,
    },
  };
}

async function startServer(): Promise<void> {
  const app = express();
  const keyPool = new GeminiKeyPool();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/chat/stream', async (req: Request, res: Response) => {
    const parsed = validateChatPayload(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { section, thinkingMode, codingLanguage, messages } = parsed.data;
    const useThinking = Boolean(thinkingMode);
    const model = useThinking ? THINKING_MODEL : FAST_MODEL;
    const systemInstruction = buildSystemInstruction(section, codingLanguage);
    const contents = toGenAIContents(messages);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    let sentAnyChunk = false;

    try {
      await keyPool.executeWithFailover(async (client) => {
        if (sentAnyChunk) {
          throw new Error('Stream interrupted after response started.');
        }
        const stream = await client.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction,
            ...(useThinking
              ? {
                  thinkingConfig: {
                    thinkingLevel: ThinkingLevel.HIGH,
                    includeThoughts: true,
                  },
                }
              : {}),
          },
        });

        for await (const chunk of stream) {
          if (abortController.signal.aborted) break;

          const parts = chunk.candidates?.[0]?.content?.parts;
          if (Array.isArray(parts) && parts.length > 0) {
            for (const part of parts) {
              if (!part.text) continue;
              sentAnyChunk = true;
              if (part.thought) {
                writeEvent({ type: 'thought', text: part.text });
              } else {
                writeEvent({ type: 'chunk', text: part.text });
              }
            }
          } else if (chunk.text) {
            sentAnyChunk = true;
            writeEvent({ type: 'chunk', text: chunk.text });
          }
        }
      });

      writeEvent({ type: 'done' });
    } catch (err: unknown) {
      if (!abortController.signal.aborted) {
        const sanitized = sanitizeErrorMessage(err, useThinking);
        writeEvent({
          type: 'error',
          status: sanitized.status,
          error: sanitized.message,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
