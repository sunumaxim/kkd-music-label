// Distribution KKDmusic — statuts, défauts paramétrables et contrat renforcé.
// Les valeurs ci-dessous sont des DÉFAUTS : l'admin les règle dans
// /admin/distribution (entité DistributionSettings), rien n'est figé en dur.
export const DISTRIBUTION_DEFAULTS = {
  submission_fee_fcfa: 0, // à définir par Sunu ; 0 = offert, suivi démarré quand même
  contract_duration_years: 3, // choix ouvert : 2 / 3 / 5
  artist_share_percent: 90, // modèle actuel ; commission 5 % évoquée = 95/5, à trancher
  label_share_percent: 10,
  catalogue_fate: 'A', // A recommandé, B transfert 60 j, C catalogue définitif
  priority_days: 15,
  payout_days: 30,
  payout_threshold_fcfa: 0,
};

export const SUBMISSION_STATUSES = [
  { id: 'recu', label: 'Reçu', hint: 'Votre sortie est bien arrivée chez KKDmusic.' },
  { id: 'en_preparation', label: 'En préparation', hint: 'Audio, pochette et crédits sont vérifiés et préparés.' },
  { id: 'soumis_onerpm', label: 'Soumis à ONErpm', hint: 'Envoyé aux plateformes depuis le compte du label.' },
  { id: 'approuve', label: 'Approuvé', hint: 'Validé par le distributeur, livraison en cours.' },
  { id: 'en_ligne', label: 'En ligne', hint: 'Disponible sur les plateformes.' },
  { id: 'refuse', label: 'À corriger', hint: 'Un élément doit être corrigé, voir le journal.' },
];

export const statusLabel = (id) => SUBMISSION_STATUSES.find((s) => s.id === id)?.label || id;

export function contractClauses(s = DISTRIBUTION_DEFAULTS) {
  const fate = {
    A: "les titres restent au catalogue du Label jusqu'au terme du contrat, même répartition ; l'Artiste peut ensuite demander le transfert, codes ISRC conservés, contre remboursement des avances/frais non récupérés",
    B: "les titres sont retirés ou transférés à l'Artiste sous 60 jours, codes ISRC conservés, après règlement des sommes dues",
    C: "les titres restent définitivement au catalogue du Label, l'Artiste conservant sa part de revenus",
  }[s.catalogue_fate] || '';
  return [
    ['Objet', "L'Artiste confie à KKDmusic (entreprise individuelle déclarée au nom de Madou Kane) la distribution, la promotion et l'exploitation numérique de ses titres sur toutes les plateformes, audio et vidéo. L'Artiste reste titulaire de ses droits et de ses masters, sauf accord écrit contraire."],
    ['Distribution centralisée', "Tous les titres sous contrat sont distribués exclusivement via le compte distributeur du Label, jamais via un compte personnel de l'Artiste ou d'un tiers. Les revenus sont versés au Label, qui reverse la part de l'Artiste avec relevé par titre et par plateforme. Les profils publics des plateformes restent au nom de l'Artiste."],
    ['Exclusivité', `Pendant le contrat, exclusivité de distribution numérique des titres au Label. Toute nouvelle sortie est proposée en priorité au Label, qui dispose de ${s.priority_days} jours pour accepter par écrit.`],
    ['ISRC et UPC', "Les codes ISRC et UPC sont générés et enregistrés au nom du Label. En cas de transfert, les mêmes ISRC sont conservés pour ne pas perdre écoutes, playlists et statistiques."],
    ['Durée', `${s.contract_duration_years} ans à compter de l'acceptation. Renouvellement uniquement par accord exprès écrit.`],
    ['Répartition des revenus', `${s.artist_share_percent} % pour l'Artiste / ${s.label_share_percent} % de commission KKDmusic, sur les revenus nets reçus. Paiement par Wave ou Orange Money au plus tard ${s.payout_days} jours après réception des fonds, avec relevé.${s.payout_threshold_fcfa ? ` Seuil minimum de versement : ${s.payout_threshold_fcfa} FCFA, reporté sans perte en dessous.` : ''}`],
    ['Avances et frais', "Avances consignées par écrit et récupérables sans intérêt sur la part de l'Artiste. Frais (jaquette, teaser, publicité, studio) récupérables seulement si approuvés par écrit avant dépense, avec justificatifs."],
    ['Content ID', "Le Label peut inscrire les titres à YouTube Content ID et équivalents via son distributeur, au nom du catalogue KKDmusic, même répartition. L'Artiste n'inscrit pas les mêmes titres ailleurs pendant le contrat."],
    ['Départ et catalogue', `À la fin du contrat ou en cas de départ, ${fate}. Les revenus générés avant le départ restent dus ; aucune partie ne bloque les sommes déjà acquises.`],
    ['Résiliation', "Manquement grave : résiliation après préavis écrit de 30 jours resté sans effet, sans supprimer les sommes acquises ni le sort du catalogue."],
    ['Signature', "L'acceptation en ligne depuis l'espace artiste enregistre identité, date et heure exactes, version du contrat et navigateur. Cette acceptation horodatée vaut signature."],
    ['Loi applicable', "Loi sénégalaise n° 2008-09 sur le droit d'auteur. Litiges : tribunaux de Tambacounda, après tentative amiable."],
  ];
}
