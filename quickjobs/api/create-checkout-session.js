import Stripe from 'stripe';

function readNumberField(fields, key) {
  const field = fields?.[key];
  if (!field) return 0;

  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue === 'string') return Number(field.integerValue);
  return 0;
}

function readStringField(fields, key) {
  const field = fields?.[key];
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
}

function readBooleanField(fields, key) {
  const field = fields?.[key];
  return typeof field?.booleanValue === 'boolean' ? field.booleanValue : false;
}

async function getJobCheckoutData(jobId) {
  const firebaseProjectId = process.env.FIREBASE_PROJECT_ID;
  const firebaseApiKey = process.env.FIREBASE_API_KEY;

  if (!firebaseProjectId || !firebaseApiKey) {
    throw new Error('Firebase environment variables are missing.');
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases/(default)/documents/jobs/${jobId}?key=${firebaseApiKey}`;
  const response = await fetch(docUrl);

  if (!response.ok) {
    throw new Error(`Could not load job document: ${response.status}`);
  }

  const document = await response.json();
  const fields = document?.fields;

  const baseBudget = readNumberField(fields, 'budget');
  const urgentEnabled = readBooleanField(fields, 'isUrgent');
  const urgentFee = urgentEnabled ? readNumberField(fields, 'urgentFeeChf') : 0;
  const totalAmount = Math.max(0, baseBudget + urgentFee);

  return {
    amountChf: totalAmount,
    title: readStringField(fields, 'title') || 'Job Payment',
    selectedApplicationId: readStringField(fields, 'selectedApplicationId'),
  };
}

function getRequestOrigin(req) {
  const origin = req.headers?.origin;
  if (origin) return origin;

  const proto = req.headers?.['x-forwarded-proto'] || 'https';
  const host = req.headers?.host;
  if (host) return `${proto}://${host}`;

  return 'http://localhost:4200';
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return res.status(500).json({ error: 'STRIPE_SECRET_KEY is not configured on the server' });
    }

    if (!String(stripeSecretKey).startsWith('sk_')) {
      return res.status(500).json({ error: 'STRIPE_SECRET_KEY is invalid. It must start with sk_.' });
    }

    const stripe = new Stripe(stripeSecretKey);
    const { jobId, applicationId, applicantName, amount, jobTitle } = req.body || {};

    if (!jobId || !applicationId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    let checkoutData;
    try {
      checkoutData = await getJobCheckoutData(String(jobId));
    } catch {
      const fallbackAmount = Number(amount);
      checkoutData = {
        amountChf: Number.isFinite(fallbackAmount) ? Math.max(0, fallbackAmount) : 0,
        title: String(jobTitle || 'Job Payment'),
        selectedApplicationId: String(applicationId),
      };
    }

    if (!checkoutData.amountChf || checkoutData.amountChf <= 0) {
      return res.status(400).json({ error: 'Invalid job price for checkout.' });
    }

    if (checkoutData.selectedApplicationId && checkoutData.selectedApplicationId !== String(applicationId)) {
      return res.status(400).json({ error: 'Checkout does not match selected application.' });
    }

    const yourDomain = process.env.APP_DOMAIN || getRequestOrigin(req);

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: 'chf',
            product_data: {
              name: checkoutData.title,
              description: `Zahlung fuer Bewerber: ${applicantName || applicationId}`,
            },
            unit_amount: Math.round(checkoutData.amountChf * 100),
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${yourDomain}/checkout-success?jobId=${jobId}&applicationId=${applicationId}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${yourDomain}/checkout/${jobId}/${applicationId}`,
      metadata: { jobId: String(jobId), applicationId: String(applicationId) },
    });

    return res.status(200).json({ url: session.url });
  } catch (error) {
    const details = error instanceof Error ? error.message : 'Unknown error';
    const stripeMessage = typeof error === 'object' && error && 'raw' in error
      ? String(error.raw?.message || '')
      : '';

    return res.status(500).json({
      error: stripeMessage || 'Stripe session konnte nicht erstellt werden.',
      details,
    });
  }
}
