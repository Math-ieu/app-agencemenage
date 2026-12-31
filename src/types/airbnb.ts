export type TypologieBien = 'studio' | '1ch' | '2ch' | '3ch' | '4ch' | '5ch' | 'villa_riad';

export type AccesType = 'boite_cle' | 'serrure_connectee' | 'gardien' | 'physique';

export type StatutActivationBien = 'actif' | 'en_validation';

export type StatutCommande =
  | 'proposition'
  | 'brouillon'
  | 'confirmee'
  | 'saisie'
  | 'remontee_tdb'
  | 'assignee'
  | 'en_cours'
  | 'cloturee'
  | 'ecart_linge'
  | 'suspendue'
  | 'facturable'
  | 'facturee'
  | 'annulee';

export type CreneauCommande = 'matin' | 'apres_midi';

export type NatureLinge = 'depot_ramassage' | 'depot_seul' | 'ramassage_seul' | 'sans_linge';

export type RemiseEnEtatStatut =
  | 'aucune'
  | 'signalee'
  | 'validee_ops'
  | 'envoyee_client'
  | 'accord_ecrit'
  | 'refusee';

export type StatutFiletLinge =
  | 'compte_runner'
  | 'en_laverie'
  | 'en_traitement'
  | 'en_sechage'
  | 'pret'
  | 'remis_runner'
  | 'depose';

export type MotifObservationLinge =
  | 'taches_persistantes'
  | 'non_lavable'
  | 'inutilisable'
  | 'dechire';

export type MotifSignalementCommande =
  | 'bien_sale'
  | 'objet_oublie'
  | 'acces_impossible';

export type StatutSignalementCommande =
  | 'ouvert'
  | 'validee_ops'
  | 'transmis_client'
  | 'arbitre'
  | 'clos';

export type AccordClientSignalement = 'en_attente' | 'accepte' | 'refuse';

export type StatutObjetTrouve =
  | 'trouve'
  | 'mis_en_securite'
  | 'signale_client'
  | 'restitue'
  | 'conserve_agence';

export interface AirbnbArticleHorsSet {
  code: string;
  label: string;
  actif?: boolean;
  libelle_libre?: boolean;
}

export interface AirbnbConfig {
  id: string;
  prix_studio: number | string;
  prix_1ch: number | string;
  prix_2ch: number | string;
  prix_3ch: number | string;
  prix_4ch: number | string;
  prix_5ch: number | string;
  prix_villa_riad: number | string;
  prix_hote_studio?: number | string;
  prix_hote_1ch?: number | string;
  prix_hote_2ch?: number | string;
  prix_hote_3ch?: number | string;
  prix_hote_4ch?: number | string;
  prix_hote_5ch?: number | string;
  prix_hote_villa_riad?: number | string;
  surcharge_marrakech_par_intervenante?: number | string;
  tva_active_conciergerie?: boolean;
  tva_taux?: number | string;
  intervenantes_par_typologie: Record<string, number>;
  seuil_biens_conciergerie: number;
  tarif_repli_standard: number | string;
  delai_verif_seuil_mois: number;
  preavis_reclassement_jours: number;
  supplement_zone_eloignee: number | string;
  zones_eloignees_list: string[];
  prix_reassort_essentiel: number | string;
  prix_reassort_confort: number | string;
  prix_video: number | string;
  prix_materiel: number | string;
  tarif_remise_en_etat_heure: number | string;
  photos_attendues: string[];
  set_composition_standard: Record<string, number>;
  articles_hors_set: Array<string | AirbnbArticleHorsSet>;
  prix_set_linge_standard: number | string;
  prix_piece_supp_linge: number | string;
  forfait_min_linge: number | string;
  sets_rechange_requis: number;
  delai_lavage_heures: number;
  remplissage_max_filet_pct: number;
  ecart_tolere_pieces: number;
  cutoff_matin: string;
  cutoff_apres_midi: string;
  cutoff_apres_midi_illimite: boolean;
  jour_emission_mensuelle: number;
  delai_paiement_jours: number;
  duree_probatoire_mois: number;
  ical_frequence_jour: number;
  ical_heure_defaut: string;
  ical_horizon_jours: number;
  updated_at: string;
}

export interface GrilleTarifaireVersion {
  id: string;
  version_label: string;
  date_entree_vigueur: string;
  is_active: boolean;
  notified_veille: boolean;
  tarifs_json: Record<string, number>;
  intervenantes_json: Record<string, number>;
  config_snapshot: Record<string, unknown>;
  created_by?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface Bien {
  id: string;
  code: string;
  client: number;
  client_name?: string;
  client_trigramme?: string;
  client_segment?: string;
  client_phone?: string;
  client_whatsapp?: string;
  client_email?: string;
  nom_bien?: string;
  ville: string;
  quartier: string;
  adresse: string;
  complement_adresse?: string;
  etage_porte?: string;
  zone_eloignee: boolean;
  typologie: TypologieBien;
  services_souscrits?: string[];
  chambres: number;
  couchages: Array<{ type: string; quantite: number; description?: string }>;
  salles_de_bain: number;
  autres_pieces?: string;
  acces_type: AccesType;
  acces_detail?: string;
  gardien_nom?: string;
  gardien_horaires?: string;
  consignes: string[];
  photos_attendues?: string[];
  set_composition?: Record<string, number>;
  sets_rechange_client: number;
  photo_principale?: string;
  photo_acces?: string;
  ical_url?: string;
  ical_derniere_lecture?: string | null;
  statut_activation?: StatutActivationBien;
  demande_activation_par?: number | null;
  commandes_actives_count?: number;
  stock_filets_count?: number;
  total_biens_client?: number;
  is_seuil_conciergerie?: boolean;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface OptionCommande {
  code: string;
  label: string;
  prix: number;
  quantite?: number;
}

export interface ObservationLinge {
  id: string;
  filet: string;
  filet_code?: string;
  article: string;
  quantite: number;
  motif: MotifObservationLinge;
  facturee?: boolean;
  montant_facture?: number | string;
  photos: string[];
  note?: string;
  message_commercial?: string;
  notifie_commercial_le?: string | null;
  notifie_client_le?: string | null;
  created_by?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface DetailsArticlesLinge {
  total_pieces: number;
  sets_calcules: number;
  nb_sets_complets: number;
  pieces_supp: number;
  nb_pieces_hors_set: number;
  montant?: number;
  montant_total?: number;
  montant_brut?: number;
  minimum_applique?: boolean;
  forfait_minimum_applique?: boolean;
  article_limitant: string | null;
  articles_limitants?: string[];
  manque_prochain_set?: Record<string, number>;
  details_articles?: Record<string, number>;
}

export interface FiletLinge {
  id: string;
  code_filet: string;
  bien: string;
  bien_code?: string;
  bien_sets_rechange_client?: number;
  client_name?: string;
  commande_ramassage?: string | null;
  commande_ramassage_numero?: string;
  commande_depot?: string | null;
  commande_depot_numero?: string;
  comptage_runner: Record<string, number>;
  comptage_laverie: Record<string, number>;
  photo_ramassage?: string;
  retire_bureau_confirme_par?: number | null;
  retire_bureau_confirme_le?: string | null;
  retire_bureau_conteste?: boolean;
  retire_bureau_nb_conteste?: number | null;
  remplissage_pct?: number | null;
  necessite_second_filet?: boolean;
  ecart: number;
  ecart_arbitre: boolean;
  ecart_commentaire?: string;
  motif_ecart?: string;
  total_pieces: number;
  sets_calcules: number;
  pieces_supp_calculees: number;
  montant?: number | string;
  montant_fige_le?: string | null;
  fige_par?: number | null;
  fige_par_name?: string;
  est_fige?: boolean;
  details_articles?: DetailsArticlesLinge | null;
  observations?: ObservationLinge[];
  statut: StatutFiletLinge;
  created_at: string;
  updated_at?: string;
}

export interface SignalementCommande {
  id: string;
  commande: string;
  commande_numero?: string;
  bien_code?: string;
  motif: MotifSignalementCommande;
  description: string;
  photos: string[];
  heures_estimees?: number | string | null;
  statut: StatutSignalementCommande;
  accord_client: AccordClientSignalement;
  accord_preuve?: string;
  signale_par?: number | null;
  signale_par_name?: string;
  valide_par?: number | null;
  valide_par_name?: string;
  arbitre_par?: number | null;
  arbitre_par_name?: string;
  created_at: string;
  arbitre_le?: string | null;
}

export interface ObjetTrouve {
  id: string;
  commande: string;
  commande_numero?: string;
  bien: string;
  bien_code?: string;
  client_name?: string;
  description: string;
  piece?: string;
  photo_url?: string;
  photo_mise_en_securite?: string;
  statut: StatutObjetTrouve;
  remis_a?: string;
  date_restitution?: string | null;
  notes?: string;
  signale_par?: number | null;
  signale_par_name?: string;
  signale_le?: string | null;
  mis_en_securite_par?: number | null;
  mis_en_securite_par_name?: string;
  mis_en_securite_le?: string | null;
  client_informe_par?: number | null;
  client_informe_par_name?: string;
  client_informe_le?: string | null;
  instruction_client?: string;
  relance_j1_le?: string | null;
  relance_j7_le?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface FactureLigneAirbnb {
  id: string;
  facture: number;
  commande?: string | null;
  commande_numero?: string;
  bien_code?: string;
  type_ligne: 'prestation' | 'geste_commercial' | 'reduction_partielle';
  designation: string;
  montant: number | string;
  motif?: string;
  created_by?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface PaiementAirbnb {
  id: number;
  montant: string;
  mode: string;
  date: string;
  reference: string;
  notes: string;
}

export interface FactureAirbnb {
  id: number;
  numero: string;
  client: number;
  client_name?: string;
  client_trigramme?: string;
  client_mode_paiement?: string;
  client_statut_airbnb?: 'actif' | 'suspendu';
  source: 'airbnb' | 'classique';
  mode_facturation: string;
  periode_debut?: string | null;
  periode_fin?: string | null;
  est_prorata: boolean;
  montant_total: number | string;
  montant_paye: number | string;
  reste_a_payer: number | string;
  statut: 'en_attente' | 'partiel' | 'paye' | 'annule';
  date_emission: string;
  date_echeance?: string | null;
  pdf_file?: string | null;
  notes?: string;
  motif_annulation?: string;
  annulee_le?: string | null;
  virement_declare_le?: string | null;
  virement_reference?: string;
  virement_justificatif_url?: string;
  virement_montant_declare?: number | string | null;
  lignes_airbnb?: FactureLigneAirbnb[];
  paiements?: PaiementAirbnb[];
  commandes_numeros?: string[];
  created_at: string;
}

export interface JournalAuditAirbnb {
  id: string;
  entite: string;
  entite_id: string;
  action: string;
  user?: number | null;
  user_name?: string;
  user_role?: string;
  motif?: string;
  valeur_avant?: Record<string, unknown> | null;
  valeur_apres?: Record<string, unknown> | null;
  timestamp: string;
}

export interface CommandeAirbnb {
  id: string;
  numero: string;
  bien: string;
  bien_code?: string;
  bien_nom?: string;
  bien_ville?: string;
  bien_quartier?: string;
  bien_details?: Bien;
  client_name?: string;
  date_prestation: string;
  heure_prestation: string;
  creneau: CreneauCommande;
  nature_linge: NatureLinge;
  options: OptionCommande[];
  consigne_ponctuelle?: string;
  grille_version?: string | null;
  prix_menage?: number | string;
  supplement_zone?: number | string;
  prix_options?: number | string;
  montant_linge?: number | string;
  remise_en_etat?: number | string;
  total_ttc?: number | string;
  prix_force_par?: number | null;
  prix_force_motif?: string;
  statut: StatutCommande;
  intervenante?: number | null;
  intervenante_name?: string;
  intervenante_2?: number | null;
  intervenante_2_name?: string;
  runner?: number | null;
  runner_name?: string;
  remontee_tdb_le?: string | null;
  demarrage_reel_le?: string | null;
  fin_reelle_le?: string | null;
  annulee_par_suspension?: boolean;
  reactivable_apres_suspension?: boolean;
  annulee_le?: string | null;
  annulation_motif?: string;
  remise_en_etat_heures?: number | string | null;
  remise_en_etat_statut?: RemiseEnEtatStatut;
  remise_en_etat_photos?: string[];
  remise_en_etat_accord_preuve?: string;
  remise_en_etat_accord_le?: string | null;
  photos_cloture: string[];
  rapport_notes?: string;
  source?: 'manuel' | 'portail_client' | 'ical_auto';
  ical_event_uid?: string;
  fiche_mission_pdf_url?: string;
  fiche_envoyee_le?: string | null;
  relance_2h_envoyee?: boolean;
  relance_fin_journee_envoyee?: boolean;
  relance_lendemain_envoyee?: boolean;
  hors_delai_derogation?: boolean;
  facture?: number | null;
  est_facturable?: boolean;
  est_facturable_details?: {
    facturable: boolean;
    blockers: string[];
  };
  avertissement_premier_passage?: string;
  objets_trouves?: ObjetTrouve[];
  filets_ramasses?: FiletLinge[];
  filets_deposes?: FiletLinge[];
  signalements?: SignalementCommande[];
  lignes_facture?: FactureLigneAirbnb[];
  created_by?: number | null;
  created_at: string;
  updated_at?: string;
}

export interface AirbnbStats {
  total_biens: number;
  biens_actifs: number;
  clients_conciergerie: number;
  biens_zone_eloignee: number;
  clients_sous_seuil_alerte: number;
}

export interface CommandeStats {
  total_mois: number;
  today_count: number;
  a_assigner_demain_18h: number;
  ecarts_linge_en_cours: number;
  propositions_ical?: number;
}

export interface SuggestionIntervenante {
  id: number;
  full_name: string;
  phone: string;
  city: string;
  neighborhood: string;
  disponible: boolean;
  conflits: Array<{
    source: string;
    id: string;
    reference: string;
    bien_code?: string;
    heure: string;
    agent_ids: number[];
  }>;
  continuite_bien: number;
  same_city: boolean;
  same_quartier: boolean;
  zone_recente: boolean;
  charge_jour: number;
  score: number;
}

export interface TdbInterventionsResponse {
  date: string;
  a_assigner: CommandeAirbnb[];
  assignees: CommandeAirbnb[];
  en_cours: CommandeAirbnb[];
  cloturees: CommandeAirbnb[];
  ecarts_linge: CommandeAirbnb[];
  sans_demarrage_2h: CommandeAirbnb[];
}

export interface TourneeRunnerResponse {
  date: string;
  missions_runner: CommandeAirbnb[];
  alertes_filets_non_prets: Array<{
    commande_id: string;
    commande_numero: string;
    bien_code: string;
    filet_ids: string[];
    message: string;
  }>;
}

export interface FacturationResume {
  nb_factures: number;
  total_facture: string;
  total_paye: string;
  factures_en_retard: number;
  clients_suspendus: number;
}

export interface CalendrierEcheanceItem {
  cycle?: number;
  cycle_label?: string;
  mode?: string;
  periode_debut: string;
  periode_fin: string;
  date_emission: string;
  date_echeance: string;
  probatoire?: boolean;
  est_probatoire?: boolean;
  est_prorata?: boolean;
  note?: string;
}
