import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { appendJournal, notifyArtist, startPaidTracking, STATUS_LABELS } from '../../shared/distribution.ts';

// Une validation par sortie : l'admin (ou Muse pour le label) fait avancer
// le statut en un clic ; journal artiste + notification partent automatiquement.
// action: 'set_status' | 'validate_payment' | 'update_release'
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (user?.role !== 'admin') return Response.json({ error: 'Admin requis' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const rows = await base44.asServiceRole.entities.DistributionSubmission.filter({ id: String(body.submission_id || '') });
    const sub = rows[0];
    if (!sub) return Response.json({ error: 'Sortie introuvable' }, { status: 404 });

    if (body.action === 'validate_payment') {
      const updated = await startPaidTracking(base44, sub, String(body.payment_reference || sub.payment_reference || 'manuel'));
      return Response.json({ ok: true, submission: updated });
    }
    const patch: Record<string, unknown> = {};
    for (const k of ['isrc', 'upc', 'onerpm_album_id', 'platform_links', 'stats', 'admin_notes']) {
      if (body[k] !== undefined) patch[k] = body[k];
    }
    if (body.action === 'set_status') {
      const status = String(body.status || '');
      if (!STATUS_LABELS[status]) return Response.json({ error: 'Statut invalide' }, { status: 400 });
      patch.status = status;
      if (status === 'soumis_onerpm' || status === 'approuve' || status === 'en_ligne') patch.priority = status === 'soumis_onerpm' ? sub.priority : false;
      patch.status_history = await appendJournal(base44, sub, status,
        String(body.message || `Statut mis à jour : ${STATUS_LABELS[status]}.`), 'KKDmusic');
    } else if (Object.keys(patch).length) {
      patch.status_history = await appendJournal(base44, sub, sub.status,
        String(body.message || 'Informations de votre sortie mises à jour (liens, codes ou chiffres).'), 'KKDmusic');
    }
    const updated = await base44.asServiceRole.entities.DistributionSubmission.update(sub.id, patch);
    await notifyArtist(base44, updated, `« ${sub.title} » : ${STATUS_LABELS[updated.status] || updated.status}`,
      String(body.message || `Votre sortie « ${sub.title} » est maintenant : ${STATUS_LABELS[updated.status] || updated.status}.`));
    return Response.json({ ok: true, submission: updated });
  } catch (error) {
    console.error('updateDistributionStatus error:', error);
    return Response.json({ error: 'Mise à jour impossible' }, { status: 500 });
  }
});
