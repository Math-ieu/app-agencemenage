import { apiClient, API_URL, toSameOriginApiUrl } from './client';
import type {
  AirbnbConfig,
  AirbnbStats,
  Bien,
  CalendrierEcheanceItem,
  CommandeAirbnb,
  CommandeStats,
  FacturationResume,
  FactureAirbnb,
  FiletLinge,
  GrilleTarifaireVersion,
  JournalAuditAirbnb,
  ObjetTrouve,
  ObservationLinge,
  SignalementCommande,
  SuggestionIntervenante,
  TdbInterventionsResponse,
  TourneeRunnerResponse,
} from '../types/airbnb';

// ─── Configuration Airbnb & Grilles Tarifaires ──────────────────────────────
export const getAirbnbConfig = () =>
  apiClient.get<AirbnbConfig>('/api/airbnb/config/');

export const getCurrentAirbnbConfig = () =>
  apiClient.get<AirbnbConfig>('/api/airbnb/config/current/');

export const updateAirbnbConfig = (id: string, data: Partial<AirbnbConfig>) =>
  apiClient.patch<AirbnbConfig>(`/api/airbnb/config/${id}/`, data);

export const getGrillesTarifaires = (params?: Record<string, unknown>) =>
  apiClient.get<GrilleTarifaireVersion[]>('/api/airbnb/grilles-tarifaires/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const getActiveGrilleTarifaire = () =>
  apiClient.get<GrilleTarifaireVersion>('/api/airbnb/grilles-tarifaires/active/');

export const createGrilleTarifaireVersion = (data: {
  version_label: string;
  date_entree_vigueur: string;
  tarifs_json?: Record<string, number>;
  intervenantes_json?: Record<string, number>;
  config_snapshot?: Record<string, unknown>;
}) => apiClient.post<GrilleTarifaireVersion>('/api/airbnb/grilles-tarifaires/', data);

// ─── Biens & Logements ───────────────────────────────────────────────────────
export const getBiens = (params?: Record<string, unknown>) =>
  apiClient.get<Bien[]>('/api/airbnb/biens/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const getBien = (id: string) =>
  apiClient.get<Bien>(`/api/airbnb/biens/${id}/`);

export const createBien = (data: Partial<Bien>) =>
  apiClient.post<Bien>('/api/airbnb/biens/', data);

export const updateBien = (id: string, data: Partial<Bien>) =>
  apiClient.patch<Bien>(`/api/airbnb/biens/${id}/`, data);

export const deleteBien = (id: string) =>
  apiClient.delete(`/api/airbnb/biens/${id}/`);

export const activerBien = (id: string) =>
  apiClient.post<{ success: boolean; bien?: Bien; statut_activation?: string }>(`/api/airbnb/biens/${id}/activer/`);

export const desactiverBien = (id: string) =>
  apiClient.post<{ success: boolean; bien?: Bien }>(`/api/airbnb/biens/${id}/desactiver/`);

export const getBienStats = () =>
  apiClient.get<AirbnbStats>('/api/airbnb/biens/stats/');

export const previewBienCode = (clientId: number, ville?: string) =>
  apiClient.get<{ code: string; trigramme?: string }>('/api/airbnb/biens/generate_code_preview/', {
    params: { client_id: clientId, ville },
  });

export const connecterBienIcal = (
  id: string,
  data: { ical_url: string; sync_now?: boolean; ical_content?: string },
) =>
  apiClient.post<{ success: boolean; ical_url: string; sync?: Record<string, unknown> }>(
    `/api/airbnb/biens/${id}/connecter_ical/`,
    data,
  );

export const syncBienIcal = (id: string, data?: { ical_content?: string }) =>
  apiClient.post<{
    success: boolean;
    events_found?: number;
    created_turnovers?: number;
    existing_turnovers?: number;
    propositions_ids?: string[];
    error?: string;
  }>(`/api/airbnb/biens/${id}/sync_ical/`, data || {});

export const retirerBienIcal = (id: string) =>
  apiClient.post<{ success: boolean }>(`/api/airbnb/biens/${id}/retirer_ical/`);

// ─── Commandes & Turnovers ──────────────────────────────────────────────────
export const getCommandesAirbnb = (params?: Record<string, unknown>) =>
  apiClient.get<CommandeAirbnb[]>('/api/airbnb/commandes/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const getCommandeAirbnb = (id: string) =>
  apiClient.get<CommandeAirbnb>(`/api/airbnb/commandes/${id}/`);

export const createCommandeAirbnb = (
  data: Partial<CommandeAirbnb> & {
    forcer_hors_delai?: boolean;
    motif_derogation?: string;
    ramassage_specifique?: boolean;
    menage_inclus?: boolean;
  }
) => apiClient.post<CommandeAirbnb>('/api/airbnb/commandes/', data);

export const updateCommandeAirbnb = (
  id: string,
  data: Partial<CommandeAirbnb> & {
    forcer_hors_delai?: boolean;
    motif_derogation?: string;
    ramassage_specifique?: boolean;
    menage_inclus?: boolean;
  }
) => apiClient.patch<CommandeAirbnb>(`/api/airbnb/commandes/${id}/`, data);

export const deleteCommandeAirbnb = (id: string) =>
  apiClient.delete(`/api/airbnb/commandes/${id}/`);

export const calculateCommandePrice = (data: {
  bien_id: string;
  typologie?: string;
  options?: Array<{ code: string; label?: string; prix?: number }>;
  remise_en_etat?: number;
  date_prestation?: string;
  heure_prestation?: string;
  creneau?: string;
  reassort?: string | null;
  video?: boolean;
  materiel?: boolean;
  ramassage_specifique?: boolean;
  menage_inclus?: boolean;
}) =>
  apiClient.post<{
    pricing: {
      typologie: string;
      grille_version?: string;
      grille_appliquee?: 'hote' | 'conciergerie';
      tarif_repli_applique?: boolean;
      is_b2b_ht?: boolean;
      devise_mention?: string;
      surcharge_marrakech?: number;
      prix_menage: number;
      is_zone_eloignee: boolean;
      supplement_zone: number;
      options?: Array<{ code: string; label: string; prix: number }>;
      prix_options: number;
      remise_en_etat: number;
      montant_ht?: number;
      montant_tva?: number;
      tva_active?: boolean;
      total_ttc_hors_linge: number;
    };
    cutoff: {
      allowed?: boolean;
      is_valid?: boolean;
      is_late?: boolean;
      message?: string;
      cutoff_time?: string;
    };
  }>('/api/airbnb/commandes/calculate_price/', data);

export const confirmerCommandeAirbnb = (
  id: string,
  data?: { forcer_hors_delai?: boolean; motif?: string },
) => apiClient.post<CommandeAirbnb>(`/api/airbnb/commandes/${id}/confirmer/`, data || {});

export const confirmerPropositionIcal = (
  id: string,
  data?: {
    forcer_hors_delai?: boolean;
    motif_derogation?: string;
    heure_prestation?: string;
    nature_linge?: string;
    consigne_ponctuelle?: string;
    options?: Array<{ code: string; label?: string; prix?: number }>;
    reassort?: string | null;
    video?: boolean;
    materiel?: boolean;
  },
) => apiClient.post<CommandeAirbnb>(`/api/airbnb/commandes/${id}/confirmer_proposition/`, data || {});

export const rejeterPropositionIcal = (id: string, data?: { motif?: string }) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/commandes/${id}/rejeter_proposition/`, data || {});

export const annulerCommandeAirbnb = (
  id: string,
  data?: { motif?: string; forcer_hors_delai?: boolean },
) =>
  apiClient.post<{ success: boolean; statut: string; horodatage_annulation?: string }>(
    `/api/airbnb/commandes/${id}/annuler/`,
    data || {},
  );

export const reactiverCommandeAirbnb = (id: string, data?: { motif?: string }) =>
  apiClient.post<{ success: boolean; statut: string; commande?: CommandeAirbnb }>(
    `/api/airbnb/commandes/${id}/reactiver/`,
    data || {},
  );

export const forcerPrixCommandeAirbnb = (
  id: string,
  data: { prix_menage: number; supplement_zone?: number | null; motif: string },
) => apiClient.post<CommandeAirbnb>(`/api/airbnb/commandes/${id}/forcer_prix/`, data);

export const remonterTdbCommande = (id: string) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/commandes/${id}/remonter_tdb/`);

export const demarrerCommandeAirbnb = (id: string) =>
  apiClient.post<{ success: boolean; statut: string; demarrage_reel_le?: string }>(
    `/api/airbnb/commandes/${id}/demarrer/`,
  );

export const assignerCommandeAirbnb = (
  id: string,
  data: {
    intervenante_id: number;
    intervenante_2_id?: number | null;
    runner_id?: number | null;
  },
) =>
  apiClient.post<{ success: boolean; message: string; statut: string }>(
    `/api/airbnb/commandes/${id}/assigner/`,
    data,
  );

export const getSuggestionsIntervenantes = (params: {
  commande_id?: string;
  bien_id?: string;
  date?: string;
  heure?: string;
  ville?: string;
  quartier?: string;
}) =>
  apiClient.get<{ date: string; suggestions: SuggestionIntervenante[] }>(
    '/api/airbnb/commandes/suggestions_intervenantes/',
    { params },
  );

export const cloturerCommandeAirbnb = (
  id: string,
  data: {
    photos: string[];
    rapport_notes?: string;
  },
) =>
  apiClient.post<{ success: boolean; message: string; statut: string; facturable?: boolean }>(
    `/api/airbnb/commandes/${id}/cloturer/`,
    data,
  );

export const validerRemiseEnEtat = (
  id: string,
  data: { heures?: number; montant?: number; photos?: string[] },
) =>
  apiClient.post<{ success: boolean; remise_en_etat_statut: string; remise_en_etat: string }>(
    `/api/airbnb/commandes/${id}/valider_remise_en_etat/`,
    data,
  );

export const transmettreRemiseEnEtat = (id: string) =>
  apiClient.post<{ success: boolean; remise_en_etat_statut: string }>(
    `/api/airbnb/commandes/${id}/transmettre_remise_en_etat/`,
  );

export const accordRemiseEnEtat = (
  id: string,
  data: { decision: 'accepte' | 'refusee'; accord_preuve: string; montant?: number },
) =>
  apiClient.post<{ success: boolean; remise_en_etat_statut: string }>(
    `/api/airbnb/commandes/${id}/accord_remise_en_etat/`,
    data,
  );

export const getMissionPdfData = (id: string) =>
  apiClient.get<Record<string, unknown>>(`/api/airbnb/commandes/${id}/mission_pdf_data/`);

export const downloadFicheMissionPdf = (id: string) =>
  apiClient.get<Blob>(`/api/airbnb/commandes/${id}/exporter_fiche_mission_pdf/`, {
    responseType: 'blob',
  });

export const getTdbInterventions = (params?: { date?: string }) =>
  apiClient.get<TdbInterventionsResponse>('/api/airbnb/commandes/tdb_interventions/', { params });

export const getPlanningGrid = (params?: { start?: string; days?: number }) =>
  apiClient.get<{ start: string; end: string; commandes: CommandeAirbnb[] }>(
    '/api/airbnb/commandes/planning_grid/',
    { params },
  );

export const getCommandeStats = () =>
  apiClient.get<CommandeStats>('/api/airbnb/commandes/stats/');

// ─── Chaîne du Linge & Observations ──────────────────────────────────────────
export const getFiletsLinge = (params?: Record<string, unknown>) =>
  apiClient.get<FiletLinge[]>('/api/airbnb/filets/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const getFiletLinge = (id: string) =>
  apiClient.get<FiletLinge>(`/api/airbnb/filets/${id}/`);

export const createFiletLinge = (data: Partial<FiletLinge>) =>
  apiClient.post<FiletLinge>('/api/airbnb/filets/', data);

export const confirmerRetraitBureau = (id: string) =>
  apiClient.post<{ success: boolean; message?: string }>(
    `/api/airbnb/filets/${id}/confirmer_retrait_bureau/`,
  );

export const contesterRetraitBureau = (
  id: string,
  data: { nb_conteste: number; motif: string },
) =>
  apiClient.post<{ success: boolean; message?: string }>(
    `/api/airbnb/filets/${id}/contester_retrait_bureau/`,
    data,
  );

export const compterRunnerFilet = (
  id: string,
  data: {
    comptage_runner: Record<string, number>;
    photo_ramassage?: string;
    remplissage_pct?: number;
    necessite_second_filet?: boolean;
  },
) =>
  apiClient.post<{
    success: boolean;
    premier_passage_bien?: boolean;
    alerte_deuxieme_sac?: boolean;
    calcul?: Record<string, unknown>;
    filet?: FiletLinge;
  }>(`/api/airbnb/filets/${id}/compter_runner/`, data);

export const recevoirLaverieFilet = (
  id: string,
  data: { comptage_laverie: Record<string, number>; motif_ecart?: string },
) =>
  apiClient.post<{
    success: boolean;
    ecart: number;
    fige: boolean;
    filet?: FiletLinge;
  }>(`/api/airbnb/filets/${id}/recevoir_laverie/`, data);

export const marquerLavageFilet = (id: string) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/filets/${id}/marquer_lavage/`);

export const marquerSechageFilet = (id: string) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/filets/${id}/marquer_sechage/`);

export const marquerPretFilet = (id: string) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/filets/${id}/marquer_pret/`);

export const remettreRunnerFilet = (id: string) =>
  apiClient.post<{ success: boolean; statut: string }>(`/api/airbnb/filets/${id}/remettre_runner/`);

export const deposerFiletLinge = (id: string, data?: { commande_depot_id?: string }) =>
  apiClient.post<{ success: boolean; statut: string }>(
    `/api/airbnb/filets/${id}/deposer/`,
    data || {},
  );

export const figerMontantLinge = (
  id: string,
  data?: { comptage_laverie?: Record<string, number> },
) =>
  apiClient.post<{ success: boolean; message: string; filet: FiletLinge }>(
    `/api/airbnb/filets/${id}/figer_montant/`,
    data || {},
  );

export const arbitrerEcartLinge = (
  id: string,
  data: { commentaire: string; base_retenue?: 'laverie' | 'runner' },
) =>
  apiClient.post<{ success: boolean; message: string; filet?: FiletLinge }>(
    `/api/airbnb/filets/${id}/arbitrer_ecart/`,
    data,
  );

export const getTourneeRunner = (params?: { date?: string }) =>
  apiClient.get<TourneeRunnerResponse>('/api/airbnb/filets/tournee_runner/', { params });

export const getObservationsLinge = (params?: { filet?: string; page_size?: number }) =>
  apiClient.get<ObservationLinge[]>('/api/airbnb/observations-linge/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const createObservationLinge = (data: {
  filet: string;
  article: string;
  quantite?: number;
  motif: string;
  photos?: string[];
  note?: string;
}) => apiClient.post<ObservationLinge>('/api/airbnb/observations-linge/', data);

export const activerFacturationObservation = (
  id: string,
  data: { facturee: boolean; montant_facture?: number },
) =>
  apiClient.post<{ success: boolean; observation?: ObservationLinge }>(
    `/api/airbnb/observations-linge/${id}/activer_facturation/`,
    data,
  );

export const notifierClientObservation = (
  id: string,
  data?: { message_commercial?: string },
) =>
  apiClient.post<{ success: boolean; observation?: ObservationLinge }>(
    `/api/airbnb/observations-linge/${id}/notifier_client/`,
    data || {},
  );

// ─── Signalements & Objets Trouvés ──────────────────────────────────────────
export const getSignalementsCommande = (params?: Record<string, unknown>) =>
  apiClient.get<SignalementCommande[]>('/api/airbnb/signalements/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const createSignalementCommande = (data: {
  commande: string;
  motif: 'bien_sale' | 'objet_oublie' | 'acces_impossible';
  description: string;
  photos?: string[];
  heures_estimees?: number;
  piece?: string;
}) => apiClient.post<SignalementCommande>('/api/airbnb/signalements/', data);

export const validerSignalement = (
  id: string,
  data?: { heures_estimees?: number; montant?: number },
) => apiClient.post<SignalementCommande>(`/api/airbnb/signalements/${id}/valider/`, data || {});

export const transmettreSignalementClient = (id: string) =>
  apiClient.post<SignalementCommande>(`/api/airbnb/signalements/${id}/transmettre_client/`);

export const accordClientSignalement = (
  id: string,
  data: { accord_client: 'accepte' | 'refuse'; accord_preuve: string; montant?: number },
) => apiClient.post<SignalementCommande>(`/api/airbnb/signalements/${id}/accord_client/`, data);

export const arbitrerSignalement = (
  id: string,
  data?: {
    commentaire?: string;
    decision_commande?: 'annuler' | 'reprendre' | 'reprogrammer' | 'confirmee' | 'saisie' | 'assignee';
    nouvelle_date_prestation?: string;
  },
) =>
  apiClient.post<SignalementCommande & { commande_statut?: string }>(
    `/api/airbnb/signalements/${id}/arbitrer/`,
    data || {},
  );

export const cloreSignalement = (
  id: string,
  data?: { decision_commande?: string; nouvelle_date_prestation?: string },
) => apiClient.post<SignalementCommande>(`/api/airbnb/signalements/${id}/clore/`, data || {});

export const getObjetsTrouves = (params?: Record<string, unknown>) =>
  apiClient.get<ObjetTrouve[]>('/api/airbnb/objets-trouves/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const createObjetTrouve = (data: Partial<ObjetTrouve>) =>
  apiClient.post<ObjetTrouve>('/api/airbnb/objets-trouves/', data);

export const updateObjetTrouve = (id: string, data: Partial<ObjetTrouve>) =>
  apiClient.patch<ObjetTrouve>(`/api/airbnb/objets-trouves/${id}/`, data);

export const mettreEnSecuriteObjetTrouve = (
  id: string,
  data: { photo_mise_en_securite: string },
) =>
  apiClient.post<ObjetTrouve>(`/api/airbnb/objets-trouves/${id}/mettre_en_securite/`, data);

export const notifierClientObjetTrouve = (id: string) =>
  apiClient.post<ObjetTrouve>(`/api/airbnb/objets-trouves/${id}/notifier_client/`);

export const indiquerInstructionObjetTrouve = (
  id: string,
  data: { instruction_client: string },
) =>
  apiClient.post<ObjetTrouve>(`/api/airbnb/objets-trouves/${id}/indiquer_instruction/`, data);

export const restituerObjetTrouve = (id: string, data: { remis_a: string }) =>
  apiClient.post<{ success: boolean; message: string }>(
    `/api/airbnb/objets-trouves/${id}/restituer/`,
    data,
  );

// ─── Facturation Airbnb & Journal d'Audit ───────────────────────────────────
export const getFacturesAirbnb = (params?: Record<string, unknown>) =>
  apiClient.get<FactureAirbnb[]>('/api/airbnb/facturation/', {
    params: { page_size: 500, ...(params || {}) },
  });

export const getFactureAirbnb = (id: number) =>
  apiClient.get<FactureAirbnb>(`/api/airbnb/facturation/${id}/`);

export const getFacturationResume = () =>
  apiClient.get<FacturationResume>('/api/airbnb/facturation/resume/');

export const getCalendrierFacturation = (clientId?: number, n: number = 5) =>
  apiClient.get<{ client_id: number; calendrier: CalendrierEcheanceItem[] }>(
    '/api/airbnb/facturation/calendrier_facturation/',
    { params: { client_id: clientId, n } },
  );

export const genererFacturePassage = (commandeId: string) =>
  apiClient.post<FactureAirbnb>('/api/airbnb/facturation/generer_facture_passage/', {
    commande_id: commandeId,
  });

export const genererFacturesCycle = (data?: { date?: string; client_id?: number }) =>
  apiClient.post<{
    date: string;
    bascules_count: number;
    factures_creees: FactureAirbnb[];
  }>('/api/airbnb/facturation/generer_factures_cycle/', data || {});

export const enregistrerPaiementAirbnb = (
  factureId: number,
  data: { montant: number; mode?: string; date?: string; reference?: string; notes?: string },
) =>
  apiClient.post<{
    success: boolean;
    facture: FactureAirbnb;
    entree_caisse_id?: number;
    client_reactive?: boolean;
  }>(`/api/airbnb/facturation/${factureId}/enregistrer_paiement/`, data);

export const declarerVirementAirbnb = (
  factureId: number,
  data: { reference: string; justificatif_url?: string; montant_declare?: number },
) =>
  apiClient.post<FactureAirbnb>(
    `/api/airbnb/facturation/${factureId}/declarer_virement/`,
    data,
  );

export const annulerFactureAirbnb = (
  factureId: number,
  data: { motif: string; commande_id?: string; ligne_ids?: string[] },
) =>
  apiClient.post<FactureAirbnb>(
    `/api/airbnb/facturation/${factureId}/annuler_facture/`,
    data,
  );

export const gesteCommercialAirbnb = (
  factureId: number,
  data: { montant: number; designation?: string; motif: string },
) =>
  apiClient.post<FactureAirbnb>(
    `/api/airbnb/facturation/${factureId}/geste_commercial/`,
    data,
  );

export const reductionPartielleAirbnb = (
  factureId: number,
  data: { montant: number; motif: string; commande_id?: string; designation?: string },
) =>
  apiClient.post<FactureAirbnb>(
    `/api/airbnb/facturation/${factureId}/reduction_partielle/`,
    data,
  );

export const annulerBasculeMensuelle = (data: { client_id: number; motif: string }) =>
  apiClient.post<{ success: boolean; client_id: number }>(
    '/api/airbnb/facturation/annuler_bascule_mensuelle/',
    data,
  );

export const leverSuspensionAirbnb = (data: { client_id: number; motif: string }) =>
  apiClient.post<{
    success: boolean;
    client_id: number;
    statut_airbnb: string;
    reactivable_count: number;
    reactivable_commandes: Array<{ id: string; numero: string; date_prestation: string }>;
  }>('/api/airbnb/facturation/lever_suspension/', data);

export const downloadFactureAirbnbPdf = (factureId: number) =>
  apiClient.get<Blob>(`/api/airbnb/facturation/${factureId}/exporter_facture_pdf/`, {
    responseType: 'blob',
  });

export const lancerCronAirbnb = (data: {
  job:
    | 'remontee_tdb_18h'
    | 'dispatch_whatsapp_20h'
    | 'sync_ical_turnovers'
    | 'verifier_suspensions_clients'
    | 'generer_factures_airbnb'
    | 'relances_execution_airbnb'
    | 'verifier_seuil_conciergerie';
  date?: string;
}) =>
  apiClient.post<{ success: boolean; job: string; output?: string }>(
    '/api/airbnb/facturation/lancer_cron/',
    data,
  );

export const getJournalAuditAirbnb = (params?: {
  entite?: string;
  entite_id?: string;
  action?: string;
  page_size?: number;
}) =>
  apiClient.get<JournalAuditAirbnb[]>('/api/airbnb/journal-audit/', {
    params: { page_size: 500, ...(params || {}) },
  });

// ─── Upload & Stockage Photos (Bucket Railway / S3) ──────────────────────────
export const uploadAirbnbPhoto = (file: File, category: string = 'general') => {
  const formData = new FormData();
  formData.append('photo', file);
  formData.append('category', category);
  return apiClient.post<{
    success: boolean;
    url: string;
    filename: string;
    path: string;
    size: number;
    content_type: string;
    category: string;
  }>('/api/airbnb/upload-photo/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
};

// ─── Utilitaire d'extraction paginée sécurisée & résolution médias ───────────
export function resolveAirbnbMediaUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed.charCodeAt(i) < 32) return '';
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('blob:')) {
    return toSameOriginApiUrl(trimmed);
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${API_URL.replace(/\/+$/, '')}${trimmed}`;
  }
  return '';
}

export function extractResults<T>(data: any): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.results)) return data.results;
  return [];
}
