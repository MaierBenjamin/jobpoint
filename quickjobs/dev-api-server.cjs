const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const readOpenAiKeyFromEnvironmentFile = () => {
  try {
    const environmentFilePath = path.join(__dirname, 'src', 'environments', 'environment.ts');
    if (!fs.existsSync(environmentFilePath)) {
      return '';
    }

    const fileContent = fs.readFileSync(environmentFilePath, 'utf8');
    const keyMatch = fileContent.match(/(?:openaiApiKey|OPENAIAPIKEY)\s*:\s*['\"]([^'\"]+)['\"]/);
    return keyMatch?.[1] || '';
  } catch {
    return '';
  }
};

const openAiApiKey = process.env.OPENAI_API_KEY || readOpenAiKeyFromEnvironmentFile();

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

app.post('/api/chat', async (req, res) => {
  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: 'Invalid request: messages array required' });
    }

    if (!openAiApiKey) {
      return res.status(500).json({ error: 'OPENAI_API_KEY is not configured on the local dev API server' });
    }

    const maxRetries = 2;
    let lastResponse = null;
    let parsedBody = null;
    let retryAfterSeconds = 0;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      lastResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiApiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages,
          max_tokens: 150,
        }),
      });

      const rawBody = await lastResponse.text();
      try {
        parsedBody = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        parsedBody = { error: { message: `Non-JSON response from OpenAI: ${rawBody.slice(0, 240)}` } };
      }

      if (lastResponse.status !== 429) {
        break;
      }

      retryAfterSeconds = parseRetryAfterSeconds(lastResponse.headers.get('retry-after'));
      const errorCode = parsedBody?.error?.code;
      const isQuotaError = errorCode === 'insufficient_quota' || errorCode === 'billing_hard_limit_reached';

      if (isQuotaError || attempt >= maxRetries) {
        break;
      }

      const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 1500 * attempt;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    if (!lastResponse.ok) {
      if (retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }

      return res.status(lastResponse.status).json({
        ...parsedBody,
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
  } else if (!process.env.OPENAI_API_KEY) {
    console.warn('OPENAI_API_KEY was loaded from src/environments/environment.ts for local development.');
  }
});
