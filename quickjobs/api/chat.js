export default async function handler(req, res) {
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

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: 'Invalid request: messages array required' });
    }

    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: 'OPENAI_API_KEY is not configured on the server' });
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
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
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

      // Quota-related 429 errors won't recover with retry.
      if (isQuotaError) {
        break;
      }

      if (attempt >= maxRetries) {
        break;
      }

      // Keep request times short for serverless/platform limits.
      const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 1500 * attempt;
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }

    if (!lastResponse.ok) {
      const payload = {
        ...parsedBody,
        retryAfterSeconds,
      };

      if (retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }

      return res.status(lastResponse.status).json(payload);
    }

    return res.status(200).json(parsedBody);
  } catch (error) {
    return res.status(500).json({
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}