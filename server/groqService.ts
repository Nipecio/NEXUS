const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

export interface GroqConfig {
  configured: boolean;
  apiKey: string;
  model: string;
  displayLabel: string;
  missing: string[];
}

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class GroqServiceError extends Error {
  status: number;
  code:
    | 'not_configured'
    | 'rate_limited'
    | 'unauthorized'
    | 'invalid_response'
    | 'timeout'
    | 'upstream_error';

  constructor(
    message: string,
    status: number,
    code: GroqServiceError['code']
  ) {
    super(message);
    this.name = 'GroqServiceError';
    this.status = status;
    this.code = code;
  }
}

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']|["']$/g, '').trim();
}

export function formatGroqModelLabel(modelId: string): string {
  const raw = modelId.trim();
  if (!raw) return 'Unconfigured';
  const short = raw.includes('/') ? raw.split('/').slice(1).join('/') : raw;
  return short
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^(gpt|oss|ai|llm|api|v\d+)$/i.test(part)) return part.toUpperCase();
      if (/^\d+[bkmt]?$/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ')
    .replace(/\bGPT OSS\b/, 'GPT-OSS');
}

export function getGroqConfig(): GroqConfig {
  const apiKey = stripQuotes(process.env.GROQ_API_KEY || '');
  const model = stripQuotes(process.env.GROQ_MODEL || '');
  const missing: string[] = [];
  if (!apiKey) missing.push('GROQ_API_KEY');
  if (!model) missing.push('GROQ_MODEL');
  return {
    configured: Boolean(apiKey && model),
    apiKey,
    model,
    displayLabel: model ? `${formatGroqModelLabel(model)} · Powered by Groq` : 'Powered by Groq',
    missing,
  };
}

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function mapGroqHttpError(status: number, bodyText: string): GroqServiceError {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    detail = parsed?.error?.message || '';
  } catch {
    detail = bodyText.slice(0, 200);
  }

  if (status === 401 || status === 403) {
    return new GroqServiceError(
      'Groq API authentication failed. Verify GROQ_API_KEY in server secrets.',
      502,
      'unauthorized'
    );
  }
  if (status === 429) {
    return new GroqServiceError(
      'Groq rate limit reached. Wait a few seconds and try again.',
      429,
      'rate_limited'
    );
  }
  return new GroqServiceError(
    detail ? `Groq API error: ${detail}` : `Groq API returned status ${status}.`,
    502,
    'upstream_error'
  );
}

export async function callGroqJson<T>(options: {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<T> {
  const config = getGroqConfig();
  if (!config.configured) {
    throw new GroqServiceError(
      `Groq AI is not configured. Missing server environment variable: ${config.missing.join(', ')}.`,
      503,
      'not_configured'
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 45_000);

  try {
    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        temperature: options.temperature ?? 0.25,
        max_tokens: options.maxTokens ?? 3000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: options.system },
          { role: 'user', content: options.user },
        ],
      }),
    });

    const rawText = await response.text();
    if (!response.ok) {
      throw mapGroqHttpError(response.status, rawText);
    }

    let payload: {
      choices?: { message?: { content?: string | null } }[];
    };
    try {
      payload = JSON.parse(rawText);
    } catch {
      throw new GroqServiceError(
        'Received an unreadable response from Groq.',
        502,
        'invalid_response'
      );
    }

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new GroqServiceError(
        'Groq returned an empty response. Try refining your prompt.',
        502,
        'invalid_response'
      );
    }

    try {
      return JSON.parse(extractJsonObject(content)) as T;
    } catch {
      throw new GroqServiceError(
        'AI response was not valid structured JSON. Please try again.',
        502,
        'invalid_response'
      );
    }
  } catch (err) {
    if (err instanceof GroqServiceError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GroqServiceError(
        'The AI request timed out. Please try again.',
        504,
        'timeout'
      );
    }
    throw new GroqServiceError(
      'Unable to reach Groq API right now. Please try again.',
      502,
      'upstream_error'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function streamGroqChat(options: {
  messages: GroqMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<string> {
  const config = getGroqConfig();
  if (!config.configured) {
    throw new GroqServiceError(
      `Groq AI is not configured. Missing server environment variable: ${config.missing.join(', ')}.`,
      503,
      'not_configured'
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000);

  const forwardAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeout);
      throw new GroqServiceError('Request cancelled.', 499, 'timeout');
    }
    options.signal.addEventListener('abort', forwardAbort, { once: true });
  }

  let fullText = '';

  try {
    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: config.model,
        temperature: options.temperature ?? 0.35,
        max_tokens: options.maxTokens ?? 1600,
        stream: true,
        messages: options.messages,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw mapGroqHttpError(response.status, errorText);
    }

    if (!response.body) {
      throw new GroqServiceError(
        'Streaming response body was unavailable from Groq.',
        502,
        'invalid_response'
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          return fullText;
        }
        try {
          const parsed = JSON.parse(data) as {
            choices?: { delta?: { content?: string | null } }[];
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            fullText += delta;
            options.onDelta(delta);
          }
        } catch {
          // Ignore malformed keepalive chunks
        }
      }
    }

    return fullText;
  } catch (err) {
    if (err instanceof GroqServiceError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GroqServiceError(
        'The AI request timed out or was cancelled.',
        504,
        'timeout'
      );
    }
    throw new GroqServiceError(
      'Unable to stream from Groq API right now.',
      502,
      'upstream_error'
    );
  } finally {
    clearTimeout(timeout);
    if (options.signal) {
      options.signal.removeEventListener('abort', forwardAbort);
    }
  }
}
