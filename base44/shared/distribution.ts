// Suivi distribution : journal artiste + notification à chaque étape.
// Le paiement confirmé démarre le suivi automatiquement, même si Sunu
// n'est pas connecté : la sortie entre en file prioritaire « payé, à soumettre ».
export const STATUS_LABELS: Record<string, string> = {
  recu: 'Reçu', en_preparation: 'En préparation', soumis_onerpm: 'Soumis à ONErpm',
  approuve: 'Approuvé', en_ligne: 'En ligne', refuse: 'À corriger',
};

export async function appendJournal(base44: any, sub: any, status: string, message: string, by = 'KKDmusic') {
  const history = Array.isArray(sub.status_history) ? sub.status_history : [];
  history.push({ status, label: STATUS_LABELS[status] || status, message, at: new Date().toISOString(), by });
  return history;
}

export async function notifyArtist(base44: any, sub: any, title: string, message: string) {
  try {
    await base44.asServiceRole.entities.Notification.create({
      user_email: sub.artist_email, title, message, type: 'success',
      link: '/mon-espace/distribution', is_read: false,
    });
  } catch (_) { /* la notification ne doit jamais bloquer le suivi */ }
  try {
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: sub.artist_email, subject: `KKDmusic — ${title}`,
      body: `${message}\n\nSuivez votre sortie « ${sub.title} » dans votre espace artiste : https://kkdmusic.com/mon-espace/distribution\n\n— L'équipe KKDmusic`,
    });
  } catch (_) { /* email best-effort, le journal reste la source visible */ }
}

// Appelé par le webhook Wave confirmé ou la validation admin d'un paiement manuel.
export async function startPaidTracking(base44: any, sub: any, reference: string) {
  if (sub.payment_status === 'paye') return sub; // idempotent
  const history = await appendJournal(base44, sub, 'en_preparation',
    'Paiement confirmé : votre sortie entre en file prioritaire et sa préparation démarre automatiquement.', 'Système KKDmusic');
  const updated = await base44.asServiceRole.entities.DistributionSubmission.update(sub.id, {
    payment_status: 'paye', payment_reference: reference || sub.payment_reference || '',
    paid_at: new Date().toISOString(), priority: true,
    status: sub.status === 'recu' ? 'en_preparation' : sub.status,
    status_history: history,
  });
  await notifyArtist(base44, updated, 'Paiement confirmé, préparation démarrée',
    `Votre paiement pour « ${sub.title} » est confirmé. Votre sortie est en file prioritaire, nous la préparons et la soumettons aux plateformes depuis le compte du label. Vous serez notifié à chaque étape.`);
  return updated;
}
