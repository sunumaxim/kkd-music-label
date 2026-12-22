import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Music, FileText, CheckCircle2, Clock, CreditCard, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DISTRIBUTION_DEFAULTS, SUBMISSION_STATUSES, contractClauses, statusLabel } from '@/lib/distribution';
import { WAVE_PAY_LINK } from '@/lib/wave';

const field = 'w-full rounded-xl border border-border/50 bg-card px-3 py-2.5 text-sm outline-none focus:border-primary';

export default function DistributionEspace() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: '', featuring: '', songwriter: '', producer: '', cover_designer: '', explicit: false, genre: 'Afrobeat', secondary_genre: '', language: 'Français', desired_release_date: '', lyrics: '' });
  const [files, setFiles] = useState({ audio: '', audioName: '', cover: '' });
  const [uploading, setUploading] = useState('');
  const [signName, setSignName] = useState('');
  const [readContract, setReadContract] = useState(false);
  const [payRef, setPayRef] = useState({});
  const [msg, setMsg] = useState('');

  const { data: user } = useQuery({ queryKey: ['me'], queryFn: () => base44.auth.me() });
  const { data: settingsRows = [] } = useQuery({ queryKey: ['distribution-settings'], queryFn: () => base44.entities.DistributionSettings.filter({ singleton_key: 'default' }) });
  const settings = { ...DISTRIBUTION_DEFAULTS, ...(settingsRows[0] || {}) };
  const { data: contracts = [] } = useQuery({ queryKey: ['my-contract', user?.email], enabled: !!user?.email, queryFn: () => base44.entities.ArtistContract.filter({ artist_email: user.email }, '-accepted_at') });
  const contract = contracts.find((c) => c.status === 'accepte');
  const { data: submissions = [] } = useQuery({ queryKey: ['my-submissions', user?.email], enabled: !!user?.email, queryFn: () => base44.entities.DistributionSubmission.filter({ artist_email: user.email }, '-created_date') });

  const upload = async (kind, file) => {
    if (!file) return; setUploading(kind);
    try {
      const res = kind === 'audio'
        ? await base44.integrations.Core.UploadPrivateFile({ file })
        : await base44.integrations.Core.UploadPublicFile({ file });
      const url = res?.file_url || res?.url || '';
      setFiles((f) => kind === 'audio' ? { ...f, audio: url, audioName: file.name } : { ...f, cover: url });
    } catch { setMsg("Téléversement impossible, réessayez."); } finally { setUploading(''); }
  };

  const sign = useMutation({
    mutationFn: () => base44.entities.ArtistContract.create({
      artist_email: user.email, artist_name: signName.trim(), accepted_name: signName.trim(),
      contract_version: 'renforce-2026-12-22', status: 'accepte', accepted_at: new Date().toISOString(),
      user_agent: navigator.userAgent, settings_snapshot: settings,
      starts_on: new Date().toISOString().slice(0, 10),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-contract'] }); setMsg('Contrat accepté et horodaté. Vous pouvez envoyer votre sortie.'); },
  });

  const submit = useMutation({
    mutationFn: async () => {
      const sub = await base44.entities.DistributionSubmission.create({
        ...form, artist_email: user.email, artist_name: contract.artist_name,
        audio_file_url: files.audio, audio_file_name: files.audioName, cover_url: files.cover,
        status: 'recu', payment_status: 'en_attente', payment_amount: settings.submission_fee_fcfa,
        contract_acceptance_id: contract.id,
        artist_share_percent: settings.artist_share_percent, label_share_percent: settings.label_share_percent,
        status_history: [{ status: 'recu', label: 'Reçu', message: 'Sortie reçue par KKDmusic.', at: new Date().toISOString(), by: 'Système KKDmusic' }],
      });
      // Frais offerts ou paiement : le suivi démarre automatiquement.
      const res = await base44.functions.invoke('createDistributionCheckout', { submission_id: sub.id }).catch(() => null);
      return { sub, res: res?.data || res };
    },
    onSuccess: ({ res }) => {
      qc.invalidateQueries({ queryKey: ['my-submissions'] });
      if (res?.url) window.location.href = res.url;
      else setMsg(res?.tracking_started ? 'Sortie reçue, suivi démarré automatiquement.' : 'Sortie reçue. Payez ci-dessous pour démarrer la préparation prioritaire.');
    },
  });

  const pay = async (sub) => {
    const res = await base44.functions.invoke('createDistributionCheckout', { submission_id: sub.id }).catch((e) => e?.response);
    const data = res?.data || res;
    if (data?.url) window.location.href = data.url;
    else if (data?.tracking_started) { qc.invalidateQueries({ queryKey: ['my-submissions'] }); setMsg('Suivi démarré.'); }
    else setMsg('Paiement automatique indisponible : payez via le lien Wave KKDmusic puis saisissez votre référence, validation en un clic par le label.');
  };

  if (!user) return <div className="p-6 text-center"><Loader2 className="animate-spin mx-auto" /></div>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-28 space-y-6">
      <header>
        <Link to="/mon-espace" className="text-xs text-muted-foreground">← Mon espace</Link>
        <h1 className="text-2xl font-black mt-1">Distribution KKDmusic</h1>
        <p className="text-sm text-muted-foreground">Envoyez votre chanson, le label la met sur toutes les plateformes depuis son compte centralisé. Suivi automatique à chaque étape, même sans connexion du label.</p>
      </header>
      {msg && <p className="rounded-xl bg-primary/10 text-primary text-sm px-4 py-3">{msg}</p>}

      {!contract ? (
        <section className="rounded-2xl border border-border/50 bg-card p-5 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><FileText size={18} /> Contrat d'artiste et de distribution</h2>
          <div className="max-h-80 overflow-y-auto space-y-3 text-sm leading-relaxed pr-2">
            {contractClauses(settings).map(([t, body], i) => (
              <p key={t}><strong>Article {i + 1} — {t}.</strong> {body}</p>
            ))}
          </div>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={readContract} onChange={(e) => setReadContract(e.target.checked)} /> J'ai lu et j'accepte le contrat ci-dessus.</label>
          <Input placeholder="Votre nom d'artiste exact, valant signature" value={signName} onChange={(e) => setSignName(e.target.value)} />
          <Button disabled={!readContract || !signName.trim() || sign.isPending} onClick={() => sign.mutate()} className="w-full">
            <ShieldCheck size={16} className="mr-2" /> Accepter et signer en ligne
          </Button>
          <p className="text-xs text-muted-foreground">Acceptation horodatée enregistrée par la plateforme.</p>
        </section>
      ) : (
        <section className="rounded-2xl border border-border/50 bg-card p-5 space-y-3">
          <h2 className="font-bold flex items-center gap-2"><Music size={18} /> Envoyer une sortie</h2>
          <p className="text-xs text-muted-foreground">Contrat accepté le {new Date(contract.accepted_at).toLocaleString('fr-FR')} · {settings.artist_share_percent} % artiste / {settings.label_share_percent} % KKDmusic{settings.submission_fee_fcfa ? ` · frais ${settings.submission_fee_fcfa.toLocaleString('fr-FR')} FCFA` : ' · frais offerts'}</p>
          <input className={field} placeholder="Titre exact *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <input className={field} placeholder="Featuring (noms exacts)" value={form.featuring} onChange={(e) => setForm({ ...form, featuring: e.target.value })} />
            <input className={field} placeholder="Auteur-compositeur *" value={form.songwriter} onChange={(e) => setForm({ ...form, songwriter: e.target.value })} />
            <input className={field} placeholder="Producteur *" value={form.producer} onChange={(e) => setForm({ ...form, producer: e.target.value })} />
            <input className={field} placeholder="Cover designer" value={form.cover_designer} onChange={(e) => setForm({ ...form, cover_designer: e.target.value })} />
            <input className={field} placeholder="Genre principal *" value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} />
            <input className={field} placeholder="Genre secondaire" value={form.secondary_genre} onChange={(e) => setForm({ ...form, secondary_genre: e.target.value })} />
            <label className="text-sm">Date de sortie souhaitée<input type="date" className={field} value={form.desired_release_date} onChange={(e) => setForm({ ...form, desired_release_date: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm pt-6"><input type="checkbox" checked={form.explicit} onChange={(e) => setForm({ ...form, explicit: e.target.checked })} /> Paroles explicites (Explicit)</label>
          </div>
          <textarea className={field} rows={4} placeholder="Paroles complètes" value={form.lyrics} onChange={(e) => setForm({ ...form, lyrics: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="rounded-xl border border-dashed border-border p-4 text-sm cursor-pointer">
              {uploading === 'audio' ? 'Envoi audio…' : files.audio ? `Audio chargé : ${files.audioName}` : 'Master audio * (WAV/FLAC recommandé)'}
              <input type="file" accept="audio/*,.wav,.flac" className="hidden" onChange={(e) => upload('audio', e.target.files[0])} />
            </label>
            <label className="rounded-xl border border-dashed border-border p-4 text-sm cursor-pointer">
              {uploading === 'cover' ? 'Envoi pochette…' : files.cover ? 'Pochette chargée' : 'Pochette * (3000×3000)'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => upload('cover', e.target.files[0])} />
            </label>
          </div>
          {files.cover && <img src={files.cover} alt="Pochette" className="w-32 h-32 object-cover rounded-xl" />}
          <Button className="w-full" disabled={!form.title.trim() || !form.songwriter.trim() || !form.producer.trim() || !files.audio || !files.cover || submit.isPending} onClick={() => submit.mutate()}>
            Envoyer ma sortie au label
          </Button>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-bold">Mes sorties et leur suivi</h2>
        {submissions.length === 0 && <p className="text-sm text-muted-foreground">Aucune sortie envoyée pour le moment.</p>}
        {submissions.map((sub) => {
          const step = SUBMISSION_STATUSES.findIndex((s) => s.id === sub.status);
          return (
            <article key={sub.id} className="rounded-2xl border border-border/50 bg-card p-4 space-y-3">
              <div className="flex gap-3">
                {sub.cover_url && <img src={sub.cover_url} alt="" className="w-16 h-16 rounded-lg object-cover" />}
                <div className="min-w-0">
                  <p className="font-bold truncate">{sub.title}</p>
                  <p className="text-xs text-muted-foreground">{sub.artist_name} · {statusLabel(sub.status)} · paiement : {sub.payment_status === 'paye' ? 'confirmé' : sub.payment_status === 'offert' ? 'offert' : 'en attente'}</p>
                  {(sub.isrc || sub.upc) && <p className="text-xs">ISRC {sub.isrc || '—'} · UPC {sub.upc || '—'}</p>}
                </div>
              </div>
              <div className="flex gap-1">{SUBMISSION_STATUSES.slice(0, 5).map((s, i) => (
                <div key={s.id} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-border'}`} title={s.label} />
              ))}</div>
              {sub.payment_status === 'en_attente' && sub.payment_amount > 0 && (
                <div className="space-y-2">
                  <Button onClick={() => pay(sub)} className="w-full"><CreditCard size={16} className="mr-2" /> Payer {Number(sub.payment_amount).toLocaleString('fr-FR')} FCFA et démarrer</Button>
                  <a href={WAVE_PAY_LINK} target="_blank" rel="noreferrer" className="text-xs text-primary flex items-center gap-1">Ou payer via le lien Wave KKDmusic <ExternalLink size={12} /></a>
                  <div className="flex gap-2">
                    <input className={field} placeholder="Référence Wave / Orange Money" value={payRef[sub.id] || ''} onChange={(e) => setPayRef({ ...payRef, [sub.id]: e.target.value })} />
                    <Button variant="outline" onClick={async () => { await base44.entities.WavePayment.create({ user_email: user.email, item_type: 'distribution_submission', item_id: sub.id, item_title: sub.title, artist_name: sub.artist_name, amount: sub.payment_amount, wave_reference: payRef[sub.id] }); setMsg('Référence envoyée, validation du label en un clic.'); }}>Envoyer</Button>
                  </div>
                </div>
              )}
              {sub.platform_links && Object.entries(sub.platform_links).filter(([, v]) => v).length > 0 && (
                <div className="flex flex-wrap gap-2">{Object.entries(sub.platform_links).filter(([, v]) => v).map(([k, v]) => (
                  <a key={k} href={v} target="_blank" rel="noreferrer" className="text-xs rounded-full bg-primary/10 text-primary px-3 py-1 capitalize">{k}</a>
                ))}</div>
              )}
              {sub.stats && Object.keys(sub.stats).length > 0 && <p className="text-xs text-muted-foreground">Chiffres : {JSON.stringify(sub.stats)}</p>}
              <ol className="space-y-2 border-l border-border pl-4">
                {(sub.status_history || []).slice().reverse().map((h, i) => (
                  <li key={i} className="text-sm"><span className="font-semibold">{h.label}</span> <span className="text-xs text-muted-foreground">{new Date(h.at).toLocaleString('fr-FR')}</span><br /><span className="text-muted-foreground">{h.message}</span></li>
                ))}
              </ol>
            </article>
          );
        })}
      </section>
      <p className="text-xs text-muted-foreground flex gap-2"><Clock size={14} /> Délais plateformes : la revue du distributeur peut prendre quelques jours, surtout pendant les fêtes. Chaque changement de statut vous est notifié ici et par email.</p>
    </div>
  );
}
