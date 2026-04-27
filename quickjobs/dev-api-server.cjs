const express = require('express');
const OpenAI = require('openai');

const app = express();
app.use(express.json());

const openAiApiKey = process.env.OPENAI_API_KEY?.trim() || '';
const openai = openAiApiKey ? new OpenAI({ apiKey: openAiApiKey }) : null;

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:4200');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  next();
});

const parseRetryAfterSeconds = (value) => {
  if (!value) return 0;

  const seconds = Number.parseInt(value, 10);
  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds;
  }

  const dateMs = Date.parse(value);
  if (Number.isNaN(dateMs)) {
    return 0;
  }

  return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
};

const getRetryAfterHeader = (headers) => {
  if (!headers) {
    return null;
  }

  if (typeof headers.get === 'function') {
    return headers.get('retry-after');
  }

  if (typeof headers['retry-after'] === 'string') {
    return headers['retry-after'];
  }

  return null;
};

app.post('/api/chat', async (req, res) => {
  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: 'Invalid request: messages array required' });
    }

    if (!openai) {
      return res.status(500).json({ error: 'OPENAI_API_KEY is not configured on the local dev API server' });
    }

    const maxRetries = 2;
    let parsedBody = null;
    let retryAfterSeconds = 0;
    let statusCode = 500;
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        parsedBody = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages,
        });
        statusCode = 200;
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        statusCode = Number(error?.status) || 500;
        retryAfterSeconds = parseRetryAfterSeconds(getRetryAfterHeader(error?.headers));

        const errorCode = error?.code;
        const isQuotaError = errorCode === 'insufficient_quota' || errorCode === 'billing_hard_limit_reached';

        if (statusCode !== 429 || isQuotaError || attempt >= maxRetries) {
          break;
        }

        const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 1500 * attempt;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    if (lastError) {
      if (retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }

      return res.status(statusCode).json({
        error: {
          message: lastError?.message || 'OpenAI request failed',
          code: lastError?.code,
          type: lastError?.type,
        },
        retryAfterSeconds,
      });
    }

    return res.status(200).json(parsedBody);
  } catch (error) {
    return res.status(500).json({
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

const port = Number.parseInt(process.env.DEV_API_PORT || '4001', 10);
app.listen(port, () => {
  console.log(`Dev API server listening on http://localhost:${port}`);

  if (!openAiApiKey) {
    console.warn('OPENAI_API_KEY is not set. /api/chat will return HTTP 500 until the key is configured.');
  }
});
