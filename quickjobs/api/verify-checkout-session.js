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
    const { sessionId, jobId, applicationId } = req.body || {};

    if (!sessionId || !jobId || !applicationId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const session = await stripe.checkout.sessions.retrieve(String(sessionId));
    const metadataJobId = String(session.metadata?.jobId || '');
    const metadataApplicationId = String(session.metadata?.applicationId || '');

    if (metadataJobId !== String(jobId) || metadataApplicationId !== String(applicationId)) {
      return res.status(400).json({ error: 'Checkout session passt nicht zum Job.' });
    }

    const paid = session.payment_status === 'paid' || session.status === 'complete';
    return res.status(200).json({ paid });
  } catch (error) {
    return res.status(500).json({
      error: 'Stripe session konnte nicht verifiziert werden.',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
