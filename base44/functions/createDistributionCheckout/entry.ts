import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { startPaidTracking } from '../../shared/distribution.ts';

// Paiement artiste = déclencheur : dès confirmation Wave (webhook),
// le suivi démarre automatiquement. Si les frais sont offerts (0),
// le suivi démarre immédiatement sans paiement.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.email) return Response.json({ error: 'Connexion requise' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const id = String(body.submission_id || '').trim();
    if (!id) return Response.json({ error: 'submission_id requis' }, { status: 400 });
    const rows = await base44.asServiceRole.entities.DistributionSubmission.filter({ id });
    const sub = rows[0];
    if (!sub) return Response.json({ error: 'Sortie introuvable' }, { status: 404 });
    if (sub.artist_email?.toLowerCase() !== user.email.toLowerCase() && user.role !== 'admin') {
      return Response.json({ error: 'Sortie non autorisée' }, { status: 403 });
    }
    if (sub.payment_status === 'paye') return Response.json({ already_paid: true });
    const amount = Math.round(Number(sub.payment_amount || 0));
    if (amount <= 0) {
      await startPaidTracking(base44, sub, 'offert');
      await base44.asServiceRole.entities.DistributionSubmission.update(sub.id, { payment_status: 'offert', payment_method: 'offert' });
      return Response.json({ offered: true, tracking_started: true });
    }
    const apiKey = Deno.env.get('WAVE_API_KEY');
    if (!apiKey) return Response.json({ code: 'WAVE_NOT_CONFIGURED', error: "Paiement Wave automatique non configuré : payez via le lien Wave du label puis saisissez la référence, le label valide en un clic." }, { status: 503 });
    const origin = 'https://kkdmusic.com';
    const response = await fetch('https://api.wave.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: String(amount), currency: 'XOF',
        client_reference: `dist:${sub.id}`,
        success_url: `${origin}/mon-espace/distribution?wave=1`,
        error_url: `${origin}/mon-espace/distribution?wave_error=1`,
      }),
    });
    const session = await response.json().catch(() => ({}));
    if (!response.ok || !session?.id || !session?.wave_launch_url) {
      return Response.json({ error: "Wave n'a pas pu créer la session de paiement." }, { status: 502 });
    }
    await base44.asServiceRole.entities.DistributionSubmission.update(sub.id, { wave_checkout_id: session.id, payment_method: 'wave' });
    return Response.json({ url: session.wave_launch_url, checkout_id: session.id });
  } catch (error) {
    console.error('createDistributionCheckout error:', error);
    return Response.json({ error: 'Impossible de préparer le paiement' }, { status: 500 });
  }
});
