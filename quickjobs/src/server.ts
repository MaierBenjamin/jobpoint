import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import OpenAI from 'openai';
import { environment } from './environments/environment';
import Stripe from 'stripe';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();
const stripe = new Stripe(process.env['STRIPE_SECRET_KEY'] ?? '');
const openAiApiKey = process.env['OPENAI_API_KEY']?.trim() || '';
const openai = openAiApiKey ? new OpenAI({ apiKey: openAiApiKey }) : null;

type FirestoreFieldValue = {
  integerValue?: string;
  doubleValue?: number;
  stringValue?: string;
  booleanValue?: boolean;
};

function readFirestoreNumberField(fields: Record<string, FirestoreFieldValue> | undefined, key: string): number {
  const field = fields?.[key];
  if (!field) {
    return 0;
  }

  if (typeof field.doubleValue === 'number') {
    return field.doubleValue;
  }

  if (typeof field.integerValue === 'string') {
    return Number(field.integerValue);
  }

  return 0;
}

function readFirestoreStringField(fields: Record<string, FirestoreFieldValue> | undefined, key: string): string {
  const field = fields?.[key];
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
}

function readFirestoreBooleanField(fields: Record<string, FirestoreFieldValue> | undefined, key: string): boolean {
  const field = fields?.[key];
  return typeof field?.booleanValue === 'boolean' ? field.booleanValue : false;
}

async function getJobCheckoutData(jobId: string): Promise<{ amountChf: number; title: string; selectedApplicationId: string }> {
  const firebaseProjectId = environment.firebase?.projectId;
  const firebaseApiKey = environment.firebase?.apiKey;

  if (!firebaseProjectId || !firebaseApiKey) {
    throw new Error('Firebase-Konfiguration fehlt für Checkout-Betrag.');
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases/(default)/documents/jobs/${jobId}?key=${firebaseApiKey}`;
  const response = await fetch(docUrl);

  if (!response.ok) {
    throw new Error(`Job konnte nicht geladen werden: ${response.status}`);
  }

  const document = await response.json();
  const fields = document?.fields as Record<string, FirestoreFieldValue> | undefined;

  const baseBudget = readFirestoreNumberField(fields, 'budget');
  const urgentEnabled = readFirestoreBooleanField(fields, 'isUrgent');
  const urgentFee = urgentEnabled ? readFirestoreNumberField(fields, 'urgentFeeChf') : 0;
  const totalAmount = Math.max(0, baseBudget + urgentFee);

  return {
    amountChf: totalAmount,
    title: readFirestoreStringField(fields, 'title') || 'Job Payment',
    selectedApplicationId: readFirestoreStringField(fields, 'selectedApplicationId'),
  };
}

const parseRetryAfterSeconds = (value: string | null): number => {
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

const getRetryAfterHeader = (headers: unknown): string | null => {
  if (!headers || typeof headers !== 'object') {
    return null;
  }

  const typedHeaders = headers as { get?: (name: string) => string | null; 'retry-after'?: string };
  if (typeof typedHeaders.get === 'function') {
    return typedHeaders.get('retry-after');
  }

  return typeof typedHeaders['retry-after'] === 'string' ? typedHeaders['retry-after'] : null;
};

app.use(express.json());

/**
 * ChatGPT API Proxy Endpoint
 */
app.post('/api/chat', async (req, res) => {
  console.log('Chat API Request received:', req.body);

  try {
    const { messages } = req.body ?? {};

    if (!messages || !Array.isArray(messages)) {
      console.log('Invalid request: messages array required');
      return res.status(400).json({ error: 'Invalid request: messages array required' });
    }

    if (!openai) {
      console.log('OpenAI API key missing in environment');
      return res.status(500).json({ error: 'OpenAI API key is not configured' });
    }

    console.log('Sending request to OpenAI with frontend-provided messages');

    const maxRetries = 2;
    let parsedBody: any = null;
    let retryAfterSeconds = 0;
    let statusCode = 500;
    let lastError: any = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        parsedBody = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages,
        });
        statusCode = 200;
        lastError = null;
        console.log(`OpenAI response status (attempt ${attempt}):`, statusCode);
        break;
      } catch (error: any) {
        lastError = error;
        statusCode = Number(error?.status) || 500;
        console.log(`OpenAI response status (attempt ${attempt}):`, statusCode);

        retryAfterSeconds = parseRetryAfterSeconds(getRetryAfterHeader(error?.headers));
        const errorCode = error?.code;
        const isQuotaError = errorCode === 'insufficient_quota' || errorCode === 'billing_hard_limit_reached';

        if (statusCode !== 429 || isQuotaError || attempt >= maxRetries) {
          break;
        }

        const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 1500 * attempt;
        console.log(`Rate limited. Waiting ${waitMs}ms before retry ${attempt + 1}...`);
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }

    if (lastError) {
      console.log('OpenAI error:', lastError);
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

    console.log('OpenAI response received, sending back to client');
    return res.json(parsedBody);
  } catch (error) {
    console.error('Chat API Error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' });
  }
});

/**
 * Stripe Checkout Session Endpoint
 */
app.post('/api/create-checkout-session', async (req, res) => {
  try {
    const { jobId, applicationId, applicantName } = req.body;

    if (!jobId || !applicationId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const checkoutData = await getJobCheckoutData(String(jobId));

    if (!checkoutData.amountChf || checkoutData.amountChf <= 0) {
      return res.status(400).json({ error: 'Ungültiger Job-Preis für Checkout.' });
    }

    if (checkoutData.selectedApplicationId && checkoutData.selectedApplicationId !== String(applicationId)) {
      return res.status(400).json({ error: 'Checkout passt nicht zur ausgewählten Bewerbung.' });
    }

    const requestOrigin = req.get('origin') || '';
    const yourDomain = process.env['APP_DOMAIN'] || requestOrigin || 'http://localhost:4200';

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: 'chf',
            product_data: {
              name: checkoutData.title,
              description: `Zahlung für Bewerber: ${applicantName || applicationId}`,
            },
            unit_amount: Math.round(checkoutData.amountChf * 100), // Stripe expects amount in Rappen
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${yourDomain}/checkout-success?jobId=${jobId}&applicationId=${applicationId}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${yourDomain}/checkout/${jobId}/${applicationId}`,
      metadata: { jobId, applicationId },
    });

    return res.json({ url: session.url });
  } catch (error) {
    console.error('Stripe Checkout Error:', error);
    return res.status(500).json({ error: 'Stripe session konnte nicht erstellt werden.' });
  }
});

app.post('/api/verify-checkout-session', async (req, res) => {
  try {
    const { sessionId, jobId, applicationId } = req.body;

    if (!sessionId || !jobId || !applicationId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const session = await stripe.checkout.sessions.retrieve(String(sessionId));
    const metadataJobId = String(session.metadata?.['jobId'] || '');
    const metadataApplicationId = String(session.metadata?.['applicationId'] || '');

    if (metadataJobId !== String(jobId) || metadataApplicationId !== String(applicationId)) {
      return res.status(400).json({ error: 'Checkout session passt nicht zum Job.' });
    }

    const isPaid = session.payment_status === 'paid' || session.status === 'complete';
    return res.json({ paid: isPaid });
  } catch (error) {
    console.error('Stripe Verify Session Error:', error);
    return res.status(500).json({ error: 'Stripe session konnte nicht verifiziert werden.' });
  }
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
