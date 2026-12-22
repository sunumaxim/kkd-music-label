import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { DISTRIBUTION_DEFAULTS, SUBMISSION_STATUSES, statusLabel } from '@/lib/distribution';

const field = 'w-full rounded-lg border border-border/50 bg-background px-2.5 py-2 text-sm outline-none focus:border-primary';
const NEXT = { recu: 'en_preparation', en_preparation: 'soumis_onerpm', soumis_onerpm: 'approuve', approuve: 'en_ligne' };

export default function AdminDistribution() {
  const qc = useQueryClient();
  const [edits, setEdits] = useState({});
  const [settingsForm, setSettingsForm] = useState(null);
  const { data: submissions = [] } = useQuery({ queryKey: ['admin-submissions'], queryFn: () => base44.entities.DistributionSubmission.list('-created_date', 200) });
  const { data: settingsRows = [] } = useQuery({ queryKey: ['distribution-settings'], queryFn: () => base44.entities.DistributionSettings.filter({ singleton_key: 'default' }) });
  const settings = settingsForm || { ...DISTRIBUTION_DEFAULTS, ...(settingsRows[0] || {}) };

  const queue = [...submissions].sort((a, b) =>
    (b.priority === true) - (a.priority === true) || new Date(a.paid_at || a.created_date) - new Date(b.paid_at || b.created_date));
  const paidQueue = queue.filter((s) => s.priority && s.status === 'en_preparation');

  const act = async (sub, payload) => {
    await base44.functions.invoke('updateDistributionStatus', { submission_id: sub.id, ...payload });
    qc.invalidateQueries({ queryKey: ['admin-submissions'] });
  };
  const saveSettings = async () => {
    const data = { ...settings, singleton_key: 'default' };
    delete data.id; delete data.created_date; delete data.updated_date; delete data.created_by_id;
    if (settingsRows[0]) await base44.entities.DistributionSettings.update(settingsRows[0].id, data);
    else await base44.entities.DistributionSettings.create(data);
    setSettingsForm(null); qc.invalidateQueries({ queryKey: ['distribution-settings'] });
  };
  const edit = (sub, k, v) => setEdits({ ...edits, [sub.id]: { ...(edits[sub.id] || {}), [k]: v } });
  const val = (sub, k) => edits[sub.id]?.[k] ?? sub[k] ?? '';

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-28">
      <header>
        <h1 className="text-2xl font-black">Distribution — file ONErpm</h1>
        <p className="text-sm text-muted-foreground">Une validation par sortie. Le paiement artiste démarre le suivi automatiquement ; ici on fait avancer chaque statut en un clic, l'artiste est notifié et son journal se met à jour.</p>
        <p className="mt-2 inline-block rounded-full bg-primary/10 text-primary text-sm font-semibold px-3 py-1">Payé, à soumettre : {paidQueue.length}</p>
      </header>

      <section className="rounded-2xl border border-border/50 bg-card p-4 space-y-3">
        <h2 className="font-bold">Réglages par défaut (décisions Sunu, modifiables)</h2>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          {[['submission_fee_fcfa', 'Frais par sortie FCFA (0 = offert)'], ['contract_duration_years', 'Durée contrat ans (2/3/5)'],
            ['artist_share_percent', 'Part artiste % (90 actuel, 95 si commission 5 %)'], ['label_share_percent', 'Commission label %'],
            ['priority_days', 'Priorité nouvelles sorties jours'], ['payout_days', 'Versement après réception jours'],
            ['payout_threshold_fcfa', 'Seuil versement FCFA']].map(([k, label]) => (
            <label key={k}>{label}<input type="number" className={field} value={settings[k]} onChange={(e) => setSettingsForm({ ...settings, [k]: Number(e.target.value) })} /></label>
          ))}
          <label>Sort du catalogue<select className={field} value={settings.catalogue_fate} onChange={(e) => setSettingsForm({ ...settings, catalogue_fate: e.target.value })}>
            <option value="A">A — jusqu'au terme puis transfert (recommandé)</option><option value="B">B — transfert sous 60 jours</option><option value="C">C — catalogue définitif</option>
          </select></label>
        </div>
        <Button onClick={saveSettings}>Enregistrer les réglages</Button>
      </section>

      <section className="space-y-3">
        {queue.length === 0 && <p className="text-sm text-muted-foreground">Aucune sortie reçue.</p>}
        {queue.map((sub) => (
          <article key={sub.id} className={`rounded-2xl border bg-card p-4 space-y-3 ${sub.priority && sub.status === 'en_preparation' ? 'border-primary' : 'border-border/50'}`}>
            <div className="flex flex-wrap gap-3 items-start">
              {sub.cover_url && <img src={sub.cover_url} alt="" className="w-16 h-16 rounded-lg object-cover" />}
              <div className="flex-1 min-w-52">
                <p className="font-bold">{sub.artist_name} — {sub.title} {sub.explicit && <span className="text-xs bg-foreground text-background px-1.5 py-0.5 rounded">E</span>}</p>
                <p className="text-xs text-muted-foreground">{sub.artist_email} · {sub.genre}{sub.secondary_genre ? ` / ${sub.secondary_genre}` : ''} · date souhaitée {sub.desired_release_date || '—'} · {sub.artist_share_percent}/{sub.label_share_percent}</p>
                <p className="text-xs">Auteur-compositeur {sub.songwriter} · Producteur {sub.producer} · Cover {sub.cover_designer || '—'}</p>
                <p className="text-sm font-semibold">{statusLabel(sub.status)} · paiement {sub.payment_status}{sub.priority ? ' · PRIORITAIRE' : ''}</p>
                <div className="flex gap-3 text-xs mt-1">
                  {sub.audio_file_url && <a className="text-primary underline" href={sub.audio_file_url} target="_blank" rel="noreferrer">Master audio</a>}
                  {sub.cover_url && <a className="text-primary underline" href={sub.cover_url} target="_blank" rel="noreferrer">Pochette</a>}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {sub.payment_status === 'en_attente' && <Button size="sm" onClick={() => act(sub, { action: 'validate_payment' })}>Valider le paiement</Button>}
                {NEXT[sub.status] && <Button size="sm" onClick={() => act(sub, { action: 'set_status', status: NEXT[sub.status] })}>→ {statusLabel(NEXT[sub.status])}</Button>}
                <select className={field} value={sub.status} onChange={(e) => act(sub, { action: 'set_status', status: e.target.value })}>
                  {SUBMISSION_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 text-sm">
              <input className={field} placeholder="ISRC" value={val(sub, 'isrc')} onChange={(e) => edit(sub, 'isrc', e.target.value)} />
              <input className={field} placeholder="UPC" value={val(sub, 'upc')} onChange={(e) => edit(sub, 'upc', e.target.value)} />
              <input className={field} placeholder="Album ONErpm ID" value={val(sub, 'onerpm_album_id')} onChange={(e) => edit(sub, 'onerpm_album_id', e.target.value)} />
              {['spotify', 'apple_music', 'deezer', 'youtube', 'tiktok', 'boomplay'].map((k) => (
                <input key={k} className={field} placeholder={`Lien ${k}`} value={edits[sub.id]?.platform_links?.[k] ?? sub.platform_links?.[k] ?? ''}
                  onChange={(e) => edit(sub, 'platform_links', { ...(edits[sub.id]?.platform_links || sub.platform_links || {}), [k]: e.target.value })} />
              ))}
              <input className={field} placeholder="Chiffres (ex : 1 200 écoutes, déc. 2026)" value={edits[sub.id]?.stats_text ?? ''}
                onChange={(e) => edit(sub, 'stats_text', e.target.value)} />
            </div>
            <Button size="sm" variant="outline" onClick={() => act(sub, {
              action: 'update_release', isrc: val(sub, 'isrc'), upc: val(sub, 'upc'), onerpm_album_id: val(sub, 'onerpm_album_id'),
              platform_links: edits[sub.id]?.platform_links || sub.platform_links || {},
              stats: edits[sub.id]?.stats_text ? { resume: edits[sub.id].stats_text, updated_at: new Date().toISOString() } : sub.stats || {},
            })}>Enregistrer codes, liens et chiffres</Button>
            {sub.lyrics && <details className="text-sm"><summary className="cursor-pointer font-semibold">Paroles</summary><pre className="whitespace-pre-wrap text-muted-foreground mt-2">{sub.lyrics}</pre></details>}
          </article>
        ))}
      </section>
    </div>
  );
}
