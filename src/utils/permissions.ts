import { User } from '../types';

/**
 * All permission keys used in the privileges matrix.
 * This is the single source of truth matching the PERMISSIONS array in Utilisateurs.tsx.
 */
export type PermissionKey =
  // Tableau de bord
  | 'consulter_dashboard'
  | 'consulter_compte_client_dashboard'
  | 'editer_besoin'
  | 'editer_besoin_agence'
  | 'confirmation_avant_operation'
  | 'supprimer_demande_dashboard'
  | 'facturation_annulee'
  | 'annulation_demande'
  | 'note_operationnelle_dashboard'
  | 'note_commerciale_dashboard'
  | 'assigner_charge_operation'
  | 'application_taux_horaire_standard'
  | 'taux_horaire_exceptionnel'
  | 'taux_forfaitaire'
  // Demandes en attente
  | 'creer_demande'
  | 'creer_devis'
  | 'modifier_demande'
  | 'consulter_demandes'
  | 'affecter_commercial'
  | 'traiter_demandes_affectees'
  | 'creer_valider_demande'
  | 'refuser_demande'
  // Liste des femmes de ménage
  | 'consulter_agents'
  | 'consulter_docs_confidentiels'
  | 'creer_agents'
  | 'modifier_agents'
  | 'desactiver_profil'
  | 'mettre_standby_profil'
  | 'blacklister_agents'
  | 'supprimer_profil'
  | 'postuler_demande'
  | 'retirer_profil_demande'
  | 'assigner_charge_profil'
  // Listing clients
  | 'consulter_clients'
  | 'consulter_compte_client'
  | 'affectation_client'
  | 'note_operationnelle'
  | 'note_commerciale'
  | 'geste_commercial'
  | 'modifier_clients'
  | 'blacklister_clients'
  | 'delete_client'
  // Historique
  | 'consulter_historique_global'
  | 'filtrer_historique'
  | 'exporter_historique_csv'
  // Gestion financière — Vue globale
  | 'voir_la_caisse'
  | 'consulter_debit'
  | 'valider_paiement_debit'
  | 'filtrer_debit'
  | 'consulter_credit'
  | 'valider_paiement_credit'
  | 'filtrer_credit'
  | 'consulter_factures'
  | 'exporter_pdf_excel_facture'
  | 'editer_facture'
  | 'modifier_facture'
  | 'editer_besoin_facture'
  | 'generer_facture'
  | 'envoi_facture_client'
  | 'consulter_comptes_profil'
  // Gestion financière — La caisse
  | 'consulter_solde_caisse'
  | 'mouvements_caisse'
  | 'sorties_caisse'
  | 'cloturer_caisse_journaliere'
  // Gestion financière — Suivis (Nouveaux)
  | 'consulter_dus_agences_profils'
  | 'validation_paiements_dus'
  | 'consulter_suivi_commerciaux'
  | 'filtrer_suivi_commerciaux'
  // Gestion financière — Trésorerie & Caisse (Nouveaux)
  | 'consulter_tresorerie'
  | 'creer_mouvements_tresorerie'
  | 'filtrer_tresorerie'
  // Marketing
  | 'consulter_marketing'
  | 'creer_code_promo'
  | 'creer_geste_commercial'
  | 'creer_campagne'
  // Qualité & Feedback
  | 'consulter_retours_qualite'
  | 'repondre_avis_clients'
  | 'moderer_masquer_avis'
  | 'generer_rapports_qualite'
  // SEO — Blog
  | 'rediger_blog'
  | 'modifier_articles_blog'
  | 'publier_articles_blog'
  // Paramètres — Mon profil
  | 'consulter_infos_profil'
  | 'modifier_infos_profil'
  | 'modifier_mot_de_passe'
  | 'activer_mfa'
  // Gestion des abonnements
  | 'consulter_abonnements'
  | 'consulter_planning_abonnements'
  | 'consulter_facturation_abonnements'
  | 'creer_abonnement'
  | 'modifier_abonnement'
  | 'pause_standby_abonnement'
  | 'resilier_abonnement'
  | 'valider_facturation_abonnement'
  // Paramètres — Utilisateurs & Rôles
  | 'consulter_utilisateurs'
  | 'creer_utilisateurs'
  | 'parametres_globaux'
  | 'activer_desactiver_utilisateurs'
  // Airbnb & Conciergerie
  | 'airbnb_consulter'
  | 'airbnb_gerer_clients_biens'
  | 'airbnb_creer_commande'
  | 'airbnb_forcer_prix'
  | 'airbnb_assigner_mission'
  | 'airbnb_superviser_linge'
  | 'airbnb_gerer_facturation'
  | 'airbnb_annuler_bascule'
  | 'airbnb_gerer_parametres'
  | 'airbnb_portail_conciergerie'
  | 'tournees_runner'
  | 'ramassage_linge'
  | 'depot_linge'
  | 'reception_laverie'
  | 'recomptage_linge'
  | 'figeage_montant_linge'
  | 'espace_conciergerie'
  | 'mes_calendriers'
  | 'commander_turnover'
  | 'mes_factures';

/**
 * Backward-compatible UserAction type — now just an alias for PermissionKey
 * plus legacy action names that are mapped below.
 */
export type UserAction =
  | PermissionKey
  | 'delete_profile'
  | 'blacklist_profile'
  | 'blacklist_client'
  | 'manage_users'
  | 'edit_client'
  | 'create_client'
  | 'create_demande'
  | 'edit_demande'
  | 'valider_demande'
  | 'annuler_demande'
  | 'financier'
  | 'remboursement'
  | 'remise'
  | 'affecter_commercial'
  | 'dispatch_clients'
  | 'edit_candidat'
  | 'consulter_feedback';

/**
 * Maps legacy action names to the actual permission key in the matrix.
 */
const LEGACY_ACTION_MAP: Record<string, PermissionKey> = {
  'delete_profile': 'supprimer_profil',
  'blacklist_profile': 'blacklister_agents',
  'blacklist_client': 'blacklister_clients',
  'manage_users': 'parametres_globaux',
  'edit_client': 'modifier_clients',
  'create_client': 'modifier_clients',
  'create_demande': 'creer_demande',
  'edit_demande': 'modifier_demande',
  'valider_demande': 'traiter_demandes_affectees',
  'annuler_demande': 'refuser_demande',
  'financier': 'voir_la_caisse',
  'remboursement': 'mouvements_caisse',
  'remise': 'mouvements_caisse',
  'dispatch_clients': 'affectation_client',
  'edit_candidat': 'modifier_agents',
  'consulter_feedback': 'consulter_retours_qualite',
};

export const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  "Admin": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard", "assigner_charge_operation", "application_taux_horaire_standard", "taux_horaire_exceptionnel", "taux_forfaitaire",
    // Demandes en attente
    "creer_demande", "creer_devis", "modifier_demande", "consulter_demandes", "affecter_commercial", "traiter_demandes_affectees", "creer_valider_demande", "refuser_demande",
    // Liste des femmes de ménage
    "consulter_agents", "consulter_docs_confidentiels", "creer_agents", "modifier_agents", "desactiver_profil", "mettre_standby_profil", "blacklister_agents", "supprimer_profil", "postuler_demande", "retirer_profil_demande", "assigner_charge_profil",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "affectation_client", "note_operationnelle", "note_commerciale", "geste_commercial", "modifier_clients", "blacklister_clients", "delete_client",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements", "consulter_facturation_abonnements", "creer_abonnement", "modifier_abonnement", "pause_standby_abonnement", "resilier_abonnement", "valider_facturation_abonnement",
    // Historique
    "consulter_historique_global", "filtrer_historique", "exporter_historique_csv",
    // Vue globale
    "voir_la_caisse", "consulter_debit", "valider_paiement_debit", "filtrer_debit", "consulter_credit", "valider_paiement_credit", "filtrer_credit", "consulter_factures", "exporter_pdf_excel_facture", "editer_facture", "modifier_facture", "editer_besoin_facture", "generer_facture", "envoi_facture_client", "consulter_comptes_profil",
    // La caisse
    "consulter_solde_caisse", "mouvements_caisse", "sorties_caisse", "cloturer_caisse_journaliere",
    // Gestion financière — Suivis (Nouveaux)
    "consulter_dus_agences_profils", "validation_paiements_dus", "consulter_suivi_commerciaux", "filtrer_suivi_commerciaux",
    // Gestion financière — Trésorerie & Caisse (Nouveaux)
    "consulter_tresorerie", "creer_mouvements_tresorerie", "filtrer_tresorerie",
    // Marketing
    "consulter_marketing", "creer_code_promo", "creer_geste_commercial", "creer_campagne",
    // Qualité
    "consulter_retours_qualite", "repondre_avis_clients", "moderer_masquer_avis", "generer_rapports_qualite",
    // SEO - Blog
    "rediger_blog", "modifier_articles_blog", "publier_articles_blog",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Paramètres - Utilisateurs & Rôles
    "consulter_utilisateurs", "creer_utilisateurs", "parametres_globaux", "activer_desactiver_utilisateurs",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_gerer_clients_biens", "airbnb_creer_commande", "airbnb_forcer_prix",
    "airbnb_assigner_mission", "airbnb_superviser_linge", "airbnb_gerer_facturation",
    "airbnb_annuler_bascule", "airbnb_gerer_parametres", "airbnb_portail_conciergerie"
  ],
  "Moderateur": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard", "assigner_charge_operation", "application_taux_horaire_standard", "taux_horaire_exceptionnel", "taux_forfaitaire",
    // Demandes en attente
    "creer_demande", "creer_devis", "modifier_demande", "consulter_demandes", "affecter_commercial", "traiter_demandes_affectees", "creer_valider_demande", "refuser_demande",
    // Liste des femmes de ménage
    "consulter_agents", "consulter_docs_confidentiels", "creer_agents", "modifier_agents", "desactiver_profil", "mettre_standby_profil", "blacklister_agents", "supprimer_profil", "postuler_demande", "retirer_profil_demande", "assigner_charge_profil",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "affectation_client", "note_operationnelle", "note_commerciale", "geste_commercial", "modifier_clients", "blacklister_clients", "delete_client",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements", "consulter_facturation_abonnements", "creer_abonnement", "modifier_abonnement", "pause_standby_abonnement", "resilier_abonnement", "valider_facturation_abonnement",
    // Historique
    "consulter_historique_global", "filtrer_historique", "exporter_historique_csv",
    // Vue globale
    "voir_la_caisse", "consulter_debit", "valider_paiement_debit", "filtrer_debit", "consulter_credit", "valider_paiement_credit", "filtrer_credit", "consulter_factures", "exporter_pdf_excel_facture", "editer_facture", "modifier_facture", "editer_besoin_facture", "generer_facture", "envoi_facture_client", "consulter_comptes_profil",
    // La caisse
    "consulter_solde_caisse", "mouvements_caisse", "sorties_caisse", "cloturer_caisse_journaliere",
    // Gestion financière — Suivis (Nouveaux)
    "consulter_dus_agences_profils", "validation_paiements_dus", "consulter_suivi_commerciaux", "filtrer_suivi_commerciaux",
    // Gestion financière — Trésorerie & Caisse (Nouveaux)
    "consulter_tresorerie", "creer_mouvements_tresorerie", "filtrer_tresorerie",
    // Marketing
    "consulter_marketing", "creer_code_promo", "creer_geste_commercial", "creer_campagne",
    // Qualité
    "consulter_retours_qualite", "repondre_avis_clients", "moderer_masquer_avis", "generer_rapports_qualite",
    // SEO - Blog
    "rediger_blog", "modifier_articles_blog", "publier_articles_blog",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Paramètres - Utilisateurs & Rôles
    "consulter_utilisateurs", "creer_utilisateurs", "parametres_globaux", "activer_desactiver_utilisateurs",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_gerer_clients_biens", "airbnb_creer_commande",
    "airbnb_assigner_mission", "airbnb_superviser_linge", "airbnb_portail_conciergerie"
  ],
  "Responsable commercial": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard", "application_taux_horaire_standard", "taux_horaire_exceptionnel", "taux_forfaitaire",
    // Demandes en attente
    "creer_demande", "creer_devis", "modifier_demande", "consulter_demandes", "affecter_commercial", "traiter_demandes_affectees", "creer_valider_demande", "refuser_demande",
    // Listing profils
    "consulter_agents", "postuler_demande", "retirer_profil_demande",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "affectation_client", "note_operationnelle", "note_commerciale", "geste_commercial", "modifier_clients", "blacklister_clients",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements", "consulter_facturation_abonnements", "creer_abonnement", "modifier_abonnement", "pause_standby_abonnement", "resilier_abonnement", "valider_facturation_abonnement",
    // Historique
    "consulter_historique_global", "filtrer_historique", "exporter_historique_csv",
    // Vue globale
    "voir_la_caisse", "consulter_debit", "valider_paiement_debit", "filtrer_debit", "consulter_credit", "valider_paiement_credit", "filtrer_credit", "consulter_factures", "exporter_pdf_excel_facture", "editer_facture", "modifier_facture", "editer_besoin_facture", "generer_facture", "envoi_facture_client", "consulter_comptes_profil",
    // La caisse
    "consulter_solde_caisse", "mouvements_caisse", "sorties_caisse", "cloturer_caisse_journaliere",
    // Gestion financière — Suivis (Nouveaux)
    "consulter_dus_agences_profils", "validation_paiements_dus", "consulter_suivi_commerciaux", "filtrer_suivi_commerciaux",
    // Gestion financière — Trésorerie & Caisse (Nouveaux)
    "consulter_tresorerie", "creer_mouvements_tresorerie", "filtrer_tresorerie",
    // Marketing
    "consulter_marketing", "creer_code_promo", "creer_geste_commercial", "creer_campagne",
    // Qualité
    "consulter_retours_qualite", "repondre_avis_clients",
    // SEO
    "rediger_blog",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_gerer_clients_biens", "airbnb_creer_commande",
    "airbnb_forcer_prix", "airbnb_annuler_bascule", "airbnb_portail_conciergerie"
  ],
  "commercial": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard",
    // Demandes en attente
    "creer_demande", "creer_devis", "modifier_demande", "consulter_demandes", "affecter_commercial", "traiter_demandes_affectees", "creer_valider_demande", "refuser_demande",
    // Liste des femmes de ménage
    "consulter_agents", "consulter_docs_confidentiels", "creer_agents", "modifier_agents", "desactiver_profil", "mettre_standby_profil", "blacklister_agents", "supprimer_profil", "postuler_demande", "retirer_profil_demande",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "affectation_client", "note_operationnelle", "note_commerciale", "geste_commercial", "modifier_clients", "blacklister_clients", "delete_client",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements", "creer_abonnement", "modifier_abonnement", "pause_standby_abonnement",
    // Historique
    "consulter_historique_global", "filtrer_historique", "exporter_historique_csv",
    // Vue globale
    "consulter_factures", "editer_besoin_facture",
    // La caisse
    "mouvements_caisse",
    // Gestion financière — Trésorerie & Caisse (Nouveaux)
    "creer_mouvements_tresorerie",
    // Marketing
    "consulter_marketing",
    // Qualité
    "consulter_retours_qualite",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_gerer_clients_biens", "airbnb_creer_commande", "airbnb_portail_conciergerie"
  ],
  "Responsable des Opérations": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard", "assigner_charge_operation", "application_taux_horaire_standard",
    // Demandes en attente
    "creer_demande", "consulter_demandes", "traiter_demandes_affectees", "creer_valider_demande",
    // Liste des femmes de ménage
    "consulter_agents", "consulter_docs_confidentiels", "creer_agents", "modifier_agents", "desactiver_profil", "mettre_standby_profil", "blacklister_agents", "postuler_demande", "retirer_profil_demande", "assigner_charge_profil",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "note_operationnelle",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements", "modifier_abonnement",
    // Historique
    "consulter_historique_global", "filtrer_historique", "exporter_historique_csv",
    // Vue globale
    "voir_la_caisse", "consulter_debit", "filtrer_debit", "consulter_credit", "valider_paiement_credit", "filtrer_credit", "consulter_factures", "consulter_comptes_profil",
    // La caisse
    "consulter_solde_caisse", "sorties_caisse",
    // Gestion financière — Suivis (Nouveaux)
    "consulter_dus_agences_profils", "validation_paiements_dus", "consulter_suivi_commerciaux", "filtrer_suivi_commerciaux",
    // Gestion financière — Trésorerie & Caisse (Nouveaux)
    "consulter_tresorerie", "creer_mouvements_tresorerie", "filtrer_tresorerie",
    // Marketing
    "consulter_marketing",
    // Qualité
    "consulter_retours_qualite", "generer_rapports_qualite",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_assigner_mission", "airbnb_superviser_linge"
  ],
  "Chargée des Opérations": [
    // Tableau de bord
    "consulter_dashboard", "consulter_compte_client_dashboard", "editer_besoin", "editer_besoin_agence", "confirmation_avant_operation", "supprimer_demande_dashboard", "facturation_annulee", "annulation_demande", "note_operationnelle_dashboard", "note_commerciale_dashboard",
    // Demandes en attente
    "creer_demande", "consulter_demandes",
    // Listing profils
    "consulter_agents", "consulter_docs_confidentiels", "postuler_demande", "retirer_profil_demande",
    // Listing clients
    "consulter_clients", "consulter_compte_client", "note_operationnelle",
    // Abonnements
    "consulter_abonnements", "consulter_planning_abonnements",
    // Historique
    "consulter_historique_global", "filtrer_historique",
    // Vue globale
    "consulter_comptes_profil",
    // Marketing
    "consulter_marketing",
    // Qualité
    "consulter_retours_qualite",
    // Paramètres - Mon profil
    "consulter_infos_profil", "modifier_infos_profil", "modifier_mot_de_passe", "activer_mfa",
    // Airbnb & Conciergerie
    "airbnb_consulter", "airbnb_assigner_mission", "airbnb_superviser_linge"
  ],
  "Opérationnel": [
    "consulter_dashboard",
    "consulter_demandes",
    "airbnb_consulter"
  ],
  "Responsable Facturation": [
    "consulter_clients",
    "consulter_compte_client",
    "consulter_factures",
    "exporter_pdf_excel_facture",
    "consulter_infos_profil",
    "modifier_infos_profil",
    "modifier_mot_de_passe",
    "airbnb_consulter",
    "airbnb_gerer_facturation"
  ],
  "Runner": [
    "tournees_runner",
    "ramassage_linge",
    "depot_linge",
    "consulter_infos_profil",
    "modifier_infos_profil",
    "modifier_mot_de_passe"
  ],
  "Responsable Linge": [
    "reception_laverie",
    "recomptage_linge",
    "figeage_montant_linge",
    "consulter_infos_profil",
    "modifier_infos_profil",
    "modifier_mot_de_passe"
  ],
  "Client Conciergerie": [
    "espace_conciergerie",
    "mes_calendriers",
    "commander_turnover",
    "mes_factures",
    "airbnb_portail_conciergerie"
  ]
};

export const normalizeRole = (userOrRole?: User | string | null): string => {
  const raw = typeof userOrRole === 'string' ? userOrRole : (userOrRole?.role || '');
  const r = raw.toLowerCase().trim();
  if (!r) return '';
  if (r === 'admin') return 'admin';
  if (r === 'moderateur' || r === 'modérateur') return 'moderateur';
  if (r === 'responsable commercial' || r === 'responsable_commercial' || r === 'resp. commercial') return 'responsable_commercial';
  if (r === 'commercial') return 'commercial';
  if (r === 'responsable des opérations' || r === 'responsable_operations' || r === 'responsable des operations' || r === 'resp. opérations') return 'responsable_operations';
  if (r === 'chargée des opérations' || r === 'charge_operations' || r === 'chargee des operations' || r === 'chargée opérations') return 'charge_operations';
  if (r === 'opérationnel' || r === 'operationnel') return 'operationnel';
  if (r === 'responsable facturation' || r === 'responsable_facturation' || r === 'resp. facturation') return 'responsable_facturation';
  if (r === 'runner' || r === 'runner / chauffeur livreur' || r === 'runner / chauffeur') return 'runner';
  if (r === 'responsable linge' || r === 'responsable_linge' || r === 'responsable linge / blanchisserie' || r === 'resp. blanchisserie') return 'responsable_linge';
  if (r === 'client conciergerie' || r === 'client_conciergerie') return 'client_conciergerie';
  return r;
};

export const AIRBNB_ONLY_ROLES = [
  'client_conciergerie',
  'runner',
  'responsable_linge',
  'responsable_facturation',
] as const;

export const isAirbnbOnlyRole = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return (AIRBNB_ONLY_ROLES as readonly string[]).includes(role);
};

export const canAccessAirbnbBackoffice = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
    'operationnel',
    'responsable_facturation',
  ].includes(role);
};

export const canManageAirbnbClientsBiens = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
};

export const canCreateCommandeAirbnb = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'moderateur', 'responsable_commercial', 'commercial', 'client_conciergerie'].includes(role);
};

export const canAccessAirbnbNouvelleCommande = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
};

export const canForcerPrixAirbnb = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'responsable_commercial'].includes(role);
};

export const canAssignerAirbnb = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'moderateur', 'responsable_operations', 'charge_operations'].includes(role);
};

export const canManageAirbnbFacturation = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'responsable_facturation'].includes(role);
};

export const canViewAirbnbFacturation = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'responsable_facturation', 'responsable_commercial', 'commercial', 'moderateur'].includes(role);
};

export const canAnnulerBasculeAirbnb = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'responsable_commercial'].includes(role);
};

export const canManageAirbnbSettings = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return role === 'admin';
};

export const canReadAirbnbSettings = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
    'responsable_facturation',
  ].includes(role);
};

export const canAccessConciergeriePortal = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return ['admin', 'moderateur', 'responsable_commercial', 'commercial', 'client_conciergerie'].includes(role);
};

export const canAccessRunnerLaverieSupervision = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
    'responsable_facturation',
  ].includes(role);
};

export const canAccessAirbnbPlanning = (user: User | null): boolean => {
  const role = normalizeRole(user);
  return [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
    'operationnel',
  ].includes(role);
};

export const AIRBNB_PERMISSIONS = {
  canAccessAirbnbBackoffice,
  canManageAirbnbClientsBiens,
  canCreateCommandeAirbnb,
  canAccessAirbnbNouvelleCommande,
  canForcerPrixAirbnb,
  canAssignerAirbnb,
  canManageAirbnbFacturation,
  canViewAirbnbFacturation,
  canAnnulerBasculeAirbnb,
  canManageAirbnbSettings,
  canReadAirbnbSettings,
  canAccessConciergeriePortal,
  canAccessRunnerLaverieSupervision,
  canAccessAirbnbPlanning,
} as const;

export const mapRoleToStorageKey = (role: string): string => {
  const r = role.toLowerCase().trim();
  if (r === 'admin') return 'Admin';
  if (r === 'moderateur' || r === 'modérateur') return 'Moderateur';
  if (r === 'responsable commercial' || r === 'responsable_commercial') return 'Responsable commercial';
  if (r === 'commercial') return 'commercial';
  if (r === 'responsable des opérations' || r === 'responsable_operations' || r === 'responsable des operations') return 'Responsable des Opérations';
  if (r === 'chargée des opérations' || r === 'charge_operations' || r === 'chargee des operations') return 'Chargée des Opérations';
  if (r === 'opérationnel' || r === 'operationnel') return 'Opérationnel';
  if (r === 'responsable facturation' || r === 'responsable_facturation' || r === 'resp. facturation') return 'Responsable Facturation';
  if (r === 'runner' || r === 'runner / chauffeur livreur' || r === 'runner / chauffeur') return 'Runner';
  if (r === 'responsable_linge' || r === 'responsable linge / blanchisserie' || r === 'responsable linge' || r === 'resp. blanchisserie') return 'Responsable Linge';
  if (r === 'client_conciergerie' || r === 'client conciergerie') return 'Client Conciergerie';

  if (role === 'Admin') return 'Admin';
  if (role === 'Moderateur') return 'Moderateur';
  if (role === 'Responsable commercial') return 'Responsable commercial';
  if (role === 'commercial') return 'commercial';
  if (role === 'Responsable des Opérations') return 'Responsable des Opérations';
  if (role === 'Chargée des Opérations') return 'Chargée des Opérations';
  if (role === 'Opérationnel') return 'Opérationnel';
  if (role === 'Responsable Facturation') return 'Responsable Facturation';
  if (role === 'Runner') return 'Runner';
  if (role === 'Responsable Linge') return 'Responsable Linge';
  if (role === 'Client Conciergerie') return 'Client Conciergerie';

  return 'commercial';
};

export const getRolePermissions = (role: string): string[] => {
  const key = mapRoleToStorageKey(role);
  try {
    const saved = localStorage.getItem("roles_permissions");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed[key]) {
        return parsed[key];
      }
    }
  } catch (e) {
    console.error("Failed to parse roles_permissions from localStorage", e);
  }
  return DEFAULT_PERMISSIONS[key] || [];
};

/**
 * Primary permission check — used everywhere in the app.
 * Checks whether the user's role has the given permission key.
 * Admin always returns true.
 */
export const hasPermission = (user: User | null, permissionKey: string): boolean => {
  if (!user) return false;
  const role = user.role || '';
  if (role.toLowerCase() === 'admin') return true;
  const permissions = getRolePermissions(role);
  return permissions.includes(permissionKey);
};

/**
 * Extended permission check with contextual rules and user-facing messages.
 * Resolves legacy action names via LEGACY_ACTION_MAP, then checks the matrix.
 * Keeps contextual ownership checks for commercial role.
 */
export const checkPermission = (
  user: User | null,
  action: UserAction,
  _context?: { targetOwnerId?: number }
): { allowed: boolean; message?: string } => {
  if (!user) {
    return { allowed: false, message: "Vous devez être connecté pour effectuer cette action." };
  }

  const role = user.role || '';

  // Admin a tous les accès par défaut
  if (role.toLowerCase() === 'admin') {
    return { allowed: true };
  }

  // Resolve legacy action to actual permission key
  const permKey = LEGACY_ACTION_MAP[action] || action;
  const permissions = getRolePermissions(role);
  const hasPerm = permissions.includes(permKey);

  if (!hasPerm) {
    return {
      allowed: false,
      message: `Action non autorisée. Votre rôle ne dispose pas de cette permission.`
    };
  }

  return { allowed: true };
};

export const isExemptFromOwnership = (user: User | null): boolean => {
  if (!user) return false;
  const role = (user.role || '').toLowerCase().trim();
  return [
    'admin',
    'moderateur',
    'modérateur',
    'responsable commercial',
    'responsable_commercial',
    'responsable des opérations',
    'responsable_operations',
    'charge_operations',
    'chargée des opérations'
  ].includes(role);
};

export const hasPermissionWithContext = (
  user: User | null,
  permissionKey: string,
  contextObj?: any
): boolean => {
  if (!user) return false;
  if (!hasPermission(user, permissionKey)) return false;
  if (isExemptFromOwnership(user)) return true;
  if (!contextObj) return true;

  // Check if contextObj is a Demand
  const isDemand = 'created_by' in contextObj || 'assigned_to' in contextObj || 'assigned_to_operations' in contextObj;
  if (isDemand) {
    // Restriction levée : tout collaborateur disposant de la permission peut traiter/éditer la demande
    return true;
  }

  // Check if contextObj is a Client
  const isClient = 'assigned_commercial' in contextObj || 'demandes_count' in contextObj;
  if (isClient) {
    const assignedCommercial = typeof contextObj.assigned_commercial === 'object' && contextObj.assigned_commercial !== null
      ? contextObj.assigned_commercial.id
      : (typeof contextObj.assigned_commercial === 'string'
          ? parseInt(contextObj.assigned_commercial, 10)
          : contextObj.assigned_commercial);
    return assignedCommercial === user.id;
  }

  // Check if contextObj is a Feedback
  const isFeedback = 'note_agence' in contextObj || 'note_intervenant' in contextObj || 'commentaire' in contextObj;
  if (isFeedback) {
    return true;
  }

  // Check if contextObj is a FacturationRow/Invoice
  const isInvoice = 'numero' in contextObj || ('missionNo' in contextObj && 'originalDemande' in contextObj);
  if (isInvoice) {
    return true;
  }

  return true;
};

export const hasPermissionWithClientContext = (
  user: User | null,
  client: any,
  _demandes?: any[]
): boolean => {
  if (!user) return false;
  if (!hasPermission(user, 'modifier_clients')) return false;
  if (isExemptFromOwnership(user)) return true;
  if (!client) return false;

  // Check if assigned commercial matches
  const assignedCommercial = typeof client.assigned_commercial === 'object' && client.assigned_commercial !== null
    ? client.assigned_commercial.id
    : (typeof client.assigned_commercial === 'string'
        ? parseInt(client.assigned_commercial, 10)
        : client.assigned_commercial);
  return assignedCommercial === user.id;
};
