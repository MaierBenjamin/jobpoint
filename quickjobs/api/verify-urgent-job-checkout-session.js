import Stripe from 'stripe';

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

    const stripe = new Stripe(stripeSecretKey);
    const { sessionId } = req.body || {};

    if (!sessionId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const session = await stripe.checkout.sessions.retrieve(String(sessionId));
    const flow = String(session.metadata?.flow || '');

    if (flow !== 'urgent_job_create') {
      return res.status(400).json({ error: 'Checkout session ist nicht fuer den Job-Boost bestimmt.' });
    }

    const paid = session.payment_status === 'paid' || session.status === 'complete';
    const validAmount = session.currency === 'chf' && session.amount_total === 190;
    return res.status(200).json({ paid: paid && validAmount });
  } catch (error) {
    return res.status(500).json({
      error: 'Stripe session konnte nicht verifiziert werden.',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
