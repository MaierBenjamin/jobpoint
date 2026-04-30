import Stripe from 'stripe';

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
    const { jobTitle } = req.body || {};
    const safeJobTitle = String(jobTitle || 'Job').trim() || 'Job';

    const yourDomain = process.env.APP_DOMAIN || getRequestOrigin(req);

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: 'chf',
            product_data: {
              name: 'Dringend-Boost fuer Job',
              description: `Boost fuer: ${safeJobTitle}`,
            },
            unit_amount: 190,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${yourDomain}/jobs/create/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${yourDomain}/jobs/create`,
      metadata: { flow: 'urgent_job_create' },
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
