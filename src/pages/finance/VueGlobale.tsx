import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import StickyHorizontalScrollbar from '../../components/common/StickyHorizontalScrollbar';
import {
  ArrowUpRight,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Clock3,
  Download,
  Eye,
  FileText,
  Grid3X3,
  List,
  MapPin,
  RefreshCw,
  Search,
  Send,
  User,
  Users,
  X,
  XCircle,
  Archive,
  Pencil,
  TrendingUp,
  Building2,
  AlertCircle,
  AlertTriangle,
  Slash,
} from 'lucide-react';
import { fetchSecureDocBlob, generateDocument, getAgents, getDemandes, getDemandesHistorique, getMissions, sendWhatsApp, updateMission, updateDemande, getUsers, sendProfilToDemande, removeProfilFromDemande, getDemande } from '../../api/client';
import { User as ApiUser } from '../../types';
import { encodeId } from '../../utils/obfuscation';
import { useToastStore } from '../../store/toast';
import { useAuthStore } from '../../store/auth';
import { checkPermission, hasPermission, hasPermissionWithContext } from '../../utils/permissions';
import { isFinanceRowVisible } from '../../utils/statusUtils';
import { getDynamicMonthPassagesCount } from '../../utils/pricing';
import { getStatutPaiementFromMode } from '../../utils/paymentRules';
import { emitFinanceSync, useFinanceSync } from '../../utils/paymentSync';
import './VueGlobale.css';

type FinanceSubTab = 'vue-globale' | 'debit-profil' | 'credit-profil' | 'suivi-facturation' | 'comptes-profils';
type ProfileDisplayMode = 'cards' | 'table';
type MissionEntryMode = 'demande' | 'manuel';
type MissionDetailTab = 'infos' | 'paiement' | 'repartition';

interface MissionEditForm {
  statutMission: FacturationRow['statut'];
  commission: string;
  montantPaye: string;
  montantEncaisseProfil: string;
  modePaiementReel: string;
  datePaiement: string;
  statutPaiement: string;
  justificatifName: string;
  encaissePar: 'Agence' | 'Profil';
  partProfilVersee: 'Oui' | 'Non';
  dateVersementProfil: string;
  partAgenceReversee: 'Oui' | 'Non';
  dateRemiseAgence: string;
  partAgence: string;
  montantAgenceDoitProfil: string;
  commercialName: string;
  tvaRate: string;
  commentaire: string;
  montantHt: string;
  partsRepartition?: any[];
}

interface FacturationRow {
  missionId?: number;
  demandeId?: number;
  clientId?: number;
  profilId?: number;
  missionNo: string;
  date: string;
  client: string;
  ville: string;
  profil: string;
  service: string;
  segment: 'Particulier' | 'Entreprise';
  montant: number;
  modePaiement: string;
  partAgence: number;
  partProfil: number;
  encaissePar: 'Agence' | 'Profil';
  paiement: 'non_paye' | 'partiellement_paye' | 'paye';
  statut: 'Annulé' | 'Facturation annulée' | 'Intervention annulée' | 'Intervention gratuite' | 'Confirmée' | 'Terminée' | 'Payé' | 'En attente';
  reglementInterne: string;
  montantPaye?: number;
  montantEncaisseProfil?: number;
  datePaiement?: string;
  modePaiementReel?: string;
  commercialName?: string;
  partProfilVersee?: boolean;
  dateVersementProfil?: string;
  partAgenceReversee?: boolean;
  dateRemiseAgence?: string;
  parentDemandeId?: number | null;
  frequency?: string | null;
  isSubscriptionPrimary?: boolean;
  isSubscriptionSecondary?: boolean;
  subscriptionDenominator?: number;
  subscriptionRank?: number;
  subscriptionInterventionCA?: number;
  subscriptionMonth?: number | null;
  // New fields from Dashboard
  annulationRaison?: string;
  profilSeraPaye?: boolean;
  montantProfilAnnulation?: number;
  montantAgenceDoitProfil?: number;
  montantProfilDoitAgence?: number;
  statutPaiementUi?: string;
  phone?: string;
  tvaActive?: boolean;
  originalDemande?: any;
  originalMission?: any;
  parts_repartition?: any[];
  cao?: boolean | string | number;
  hasSupplementHeures?: boolean;
  supplementHeuresNombre?: number;
  supplementHeuresTarifHoraire?: number;
  supplementHeuresMontant?: number;
  supplementEncaissePar?: 'femme_de_menage' | 'agence' | string;
  supplementHeuresRecupereEspeces?: boolean;
  especesRecuperees?: number;
}

interface ProfileAccount {
  id: number;
  key: string;
  name: string;
  city: string;
  phone: string;
  missions: number;
  caTotal: number;
  partAgence: number;
  partProfil: number;
  verseAuProfil: number;
  recuDuProfil: number;
  totalDueToProfile: number;
  totalDueToAgence: number;
  factAnnulee: number;
}

interface ProfileBalance extends ProfileAccount {
  solde: number;
}

interface MissionApiItem {
  id: number;
  statut: string;
  encaisse_par?: 'agence' | 'profil';
  montant_paye?: string | number;
  montant_encaisse_profil?: string | number;
  mode_paiement_reel?: string;
  date_paiement?: string;
  paiement_client_statut?: 'non_paye' | 'en_attente' | 'effectue';
  part_profil_versee?: boolean;
  date_versement_profil?: string;
  part_agence_reversee?: boolean;
  date_remise_agence?: string;
  annulation_raison?: string;
  profil_sera_paye?: boolean;
  montant_profil_annulation?: string | number;
  montant_agence_doit_profil?: string | number;
  montant_profil_doit_agence?: string | number;
  has_supplement_heures?: boolean;
  supplement_heures_nombre?: number;
  supplement_heures_tarif_horaire?: number;
  supplement_heures_montant?: number;
  supplement_encaisse_par?: 'femme_de_menage' | 'agence' | string;
  supplement_heures_recupere_especes?: boolean;
  demande_detail?: {
    client?: number;
    id?: number;
    assigned_to_name?: string;
    date_intervention?: string;
    client_name?: string;
    client_city?: string;
    service?: string;
    segment?: string;
    prix?: string | number;
    mode_paiement?: string;
    mode_paiement_label?: string;
    statut_paiement?: string;
    reste_a_payer?: string | number;
    client_phone?: string;
    client_whatsapp?: string;
    part_agence?: string | number;
    parts_repartition?: any[];
  };
  agent_detail?: {
    id?: number;
    full_name?: string;
    city?: string;
    phone?: string;
  };
}

interface AgentApiItem {
  id: number;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  city?: string;
  phone?: string;
}

const money = (value: number): string => `${new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(value)} DH`;

const missionSourceOptions = [
  '#25 - DRISSI (CASABLANCA)',
  '#22 - Diane Adote (Casablanca)',
  '#23 - Meriem (Casablanca)',
  '#37 - julien client (Casablanca)',
  '#24 - agence premium services (Casablanca)',
  '#27 - Houda (Casablanca)',
  '#38 - julien client (Casablanca)',
  '#35 - maria (Casablanca)',
];

const missionProfileOptions = ['BONR Karidja', 'HARIT Imane', 'FLEAN Parfaite'];
const profileTypeOptions = ['Type de profil', 'Femme de ménage', 'Auxiliaire de vie'];
const segmentOptions = ['Particulier', 'Entreprise'];
const servicesBySegment: Record<'Particulier' | 'Entreprise', string[]> = {
  Particulier: [
    'Ménage standard',
    'Grand ménage',
    'Ménage Airbnb',
    'Ménage fin de chantier',
    'Ménage post-sinistre',
  ],
  Entreprise: [
    'Ménage de bureaux',
    'Ménage fin de chantier',
    'Ménage post-sinistre',
    'Personnel de ménage dédié',
    'Nettoyage clé en main',
  ],
};

const missionPaymentModes = ['Choisir', 'Virement Ag', 'Virement Com', 'Virement / Espèces', 'Espèces', 'Carte bancaire', 'Par chèque'];
const missionStatusOptions = ['Confirmée', 'Terminée', 'Payé', 'Annulé'];
const encaissementOptions: Array<'L\'Agence' | 'Le Profil'> = ["L'Agence", 'Le Profil'];
const paymentStatusOptions = [
  'Non confirmé',
  'Paiement en attente',
  'Agence payée / Client',
  'Profil payé / Client',
  'Commercial payé / client',
  'Payé',
  'Paiement partiel',
  'Annulé'
];

const paiementClass = (value: FacturationRow['paiement']): string => {
  if (value === 'paye') return 'fg-pill fg-pill-teal';
  if (value === 'partiellement_paye') return 'fg-pill fg-pill-dark-teal';
  return 'fg-pill fg-pill-red';
};

const statutClass = (value: FacturationRow['statut']): string => {
  if (value === 'Confirmée') return 'fg-pill fg-pill-green';
  if (value === 'Payé') return 'fg-pill fg-pill-light-green';
  if (value === 'Terminée') return 'fg-pill fg-pill-blue';
  return 'fg-pill fg-pill-pink';
};

const paiementLabel = (value: FacturationRow['paiement']): string => {
  if (value === 'partiellement_paye') return 'partiellement payé';
  return value.replace('_', ' ');
};

const getPaymentUiLabel = (uiCode: string | undefined): string => {
  if (!uiCode) return 'Non payé';
  const labels: Record<string, string> = {
    paye: 'Payé',
    agence_payee_client: 'Agence payée / Client',
    profil_paye_client: 'Profil payé / Client',
    commercial_paye_client: 'Commercial payé / client',
    paiement_partiel: 'Paiement partiel',
    paiement_en_attente: 'Paiement en attente',
    non_confirme: 'Non confirmé',
    facturation_annulee: 'Facturation annulée',
    intervention_gratuite: 'Intervention gratuite',
  };
  return labels[uiCode] || uiCode.replace(/_/g, ' ');
};

const shortMissionNo = (missionNo: string): string => {
  const match = missionNo.match(/(\d+)$/);
  if (!match) return missionNo;
  return `M-${parseInt(match[1], 10)}`;
};

const creditPaymentLabel = (row: FacturationRow | any): 'Payé' | 'Non payé' => {
  if (row._partProfilVersee !== undefined) {
    return row._partProfilVersee ? 'Payé' : 'Non payé';
  }
  return row.partProfilVersee ? 'Payé' : 'Non payé';
};

const debitPaymentLabel = (row: FacturationRow | any): 'Payé' | 'Non payé' => {
  if (row._partAgenceReversee !== undefined) {
    return row._partAgenceReversee ? 'Payé' : 'Non payé';
  }
  return row.partAgenceReversee ? 'Payé' : 'Non payé';
};

const missionFinanceLabel = (row: FacturationRow): 'Facturation annulée' | 'Intervention gratuite' | 'Facturée' => (
  row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite'
    ? 'Intervention gratuite'
    : row.statut === 'Facturation annulée' || row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Intervention annulée'
      ? 'Facturation annulée'
      : 'Facturée'
);

const getMontantPaye = (row: FacturationRow): number => Number(row.montantPaye ?? 0);

const getMontantEncaisseProfil = (row: FacturationRow): number => {
  if (row.encaissePar !== 'Profil') return 0;
  return Number(row.montantEncaisseProfil ?? row.montantPaye ?? 0);
};

const getPartProfilDueFromAgence = (row: FacturationRow): number => {
  const isVirEsp = row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce';
  if (isVirEsp) {
    return Number(row.montantAgenceDoitProfil || 0);
  }

  if (
    row.statutPaiementUi === 'agence_payee_client' ||
    row.statutPaiementUi === 'Agence payée / Client' ||
    row.statutPaiementUi === 'commercial_paye_client' ||
    row.statutPaiementUi === 'Commercial payé / client'
  ) {
    if (Number(row.montantAgenceDoitProfil || 0) > 0) {
      return Number(row.montantAgenceDoitProfil);
    }
  }

  const isInterventionGratuite = row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite';

  if (row.statutPaiementUi === 'facturation_annulee' || row.statutPaiementUi === 'Facturation annulée' || row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || isInterventionGratuite) {
    return row.profilSeraPaye ? Number(row.montantProfilAnnulation || 0) : 0;
  }

  if (row.encaissePar !== 'Agence') return 0;

  if (row.montantAgenceDoitProfil !== undefined && row.montantAgenceDoitProfil > 0) {
    return row.montantAgenceDoitProfil;
  }

  if (row.montant > 0) {
    const due = Number((getMontantPaye(row) * (row.partProfil / row.montant)).toFixed(2));
    if (due > 0) return Math.min(row.partProfil, due);
  }

  return row.partProfil;
};

const getPartAgenceDueFromProfil = (row: FacturationRow): number => {
  if (row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite') {
    return 0;
  }

  const supplementMontant = Number(row.supplementHeuresMontant || 0);
  const hasSupplement = Boolean(row.hasSupplementHeures && supplementMontant > 0);
  const isFdmCash = row.supplementEncaissePar === 'femme_de_menage' || (
    row.supplementEncaissePar !== 'agence' && Boolean(row.supplementHeuresRecupereEspeces)
  );
  const suppCash = (hasSupplement && isFdmCash) ? supplementMontant : 0;
  const especesRecuperees = Number(row.especesRecuperees || 0);

  const isVirEsp = row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce';
  if (isVirEsp) {
    return Math.max(Number(row.montantProfilDoitAgence || 0), especesRecuperees + suppCash);
  }

  if (row.montantProfilDoitAgence !== undefined && Number(row.montantProfilDoitAgence) > 0) {
    return Number(row.montantProfilDoitAgence);
  }

  if (row.statutPaiementUi === 'profil_paye_client' || row.statutPaiementUi === 'Profil payé / Client') {
    if (hasSupplement && row.supplementEncaissePar === 'agence') {
      return Math.max(0, row.partAgence - supplementMontant);
    }
    return row.partAgence;
  }

  if (row.statutPaiementUi === 'agence_payee_client' || row.statutPaiementUi === 'Agence payée / Client') {
    if (hasSupplement && isFdmCash) {
      return supplementMontant;
    }
    return 0;
  }

  if (row.encaissePar !== 'Profil') {
    if (hasSupplement && isFdmCash) {
      return supplementMontant;
    }
    return 0;
  }

  // Si la part agence a été entièrement réglée (statut upgradé de profil_paye_client vers 'paye'),
  // la commission est la totalité de la part agence.
  if (row.reglementInterne === 'Réglé' || row.partAgenceReversee) {
    return Number(row.partAgence || 0);
  }

  if (row.montant > 0) {
    const due = Number((getMontantEncaisseProfil(row) * (row.partAgence / row.montant)).toFixed(2));
    if (due > 0) return Math.min(row.partAgence, due);
  }

  return row.partAgence;
};

const getCommissionAgenceEncaissee = (row: FacturationRow, forKpi = false): number => {
  const isCanceled = row.statutPaiementUi === 'facturation_annulee' || 
                     row.statutPaiementUi === 'Facturation annulée' || 
                     row.statut === 'Facturation annulée' || 
                     row.statut === 'Intervention annulée';
  
  const isGratuit = row.statutPaiementUi === 'intervention_gratuite' || 
                    row.statut === 'Intervention gratuite';

  if (isCanceled) {
    if (forKpi) {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      if (isSub) {
        const interventionCA = row.subscriptionInterventionCA || 0;
        const profilePart = Number(row.montantProfilAnnulation || row.partProfil || 0);
        return -(interventionCA + (row.profilSeraPaye ? profilePart : 0));
      }
    }
    return row.profilSeraPaye ? -(Number(row.montantProfilAnnulation) || 0) : 0;
  }

  if (isGratuit) {
    return 0;
  }

  // --- LOGIQUE SPÉCIFIQUE AU CALCUL DU KPI GLOBAL (AGRÉGÉ) ---
  if (forKpi) {
    if (row.isSubscriptionSecondary) {
      const hasProfile = row.profilId || 
                         (row.parts_repartition && row.parts_repartition.length > 0) || 
                         (row.profil && row.profil !== '—' && row.profil !== 'Profil inconnu');
      return hasProfile ? -row.partProfil : 0;
    }

    if (row.isSubscriptionPrimary) {
      const isPaid = row.paiement === 'paye' ||
                     row.paiement === 'partiellement_paye' ||
                     ['paye', 'Payé', 'agence_payee_client', 'Agence payée / Client', 'profil_paye_client', 'Profil payé / Client'].includes(row.statutPaiementUi || '');
      if (!isPaid) return 0;
      return Math.max(0, row.montant - row.partProfil);
    }
  }

  // --- LOGIQUE POUR L'AFFICHAGE DU TABLEAU DÉBIT / CRÉDIT ET LIGNES INDIVIDUELLES ---
  // Dans le cas d'une intervention d'abonnement, chaque intervention a sa propre part agence
  if (row.isSubscriptionPrimary) {
    const childPartAgence = Number(
      row.originalDemande?.formulaire_data?.facturation?.part_agence ??
      row.originalDemande?.part_agence ??
      0
    );
    if (childPartAgence > 0) return childPartAgence;
    if (row.subscriptionDenominator && row.subscriptionDenominator > 1 && row.partAgence > 0) {
      return Math.round((row.partAgence / row.subscriptionDenominator) * 100) / 100;
    }
    return Number(row.partAgence || 0);
  }

  if (row.isSubscriptionSecondary) {
    if (row.partAgence > 0) return Number(row.partAgence);
    if (row.subscriptionInterventionCA && row.partProfil !== undefined) {
      return Math.max(0, row.subscriptionInterventionCA - row.partProfil);
    }
    return Number(row.partAgence || 0);
  }

  // Agence payée / Client : l'agence a déjà l'argent → commission = partAgence (immédiat)
  if (row.statutPaiementUi === 'agence_payee_client' || row.statutPaiementUi === 'Agence payée / Client') {
    return Number(row.partAgence || 0);
  }

  // Profil payé / Client : le profil a l'argent → commission = partAgence (due par le profil)
  if (row.statutPaiementUi === 'profil_paye_client' || row.statutPaiementUi === 'Profil payé / Client') {
    return Number(row.montantProfilDoitAgence || row.partAgence || 0);
  }

  // Commercial payé / client
  if (row.statutPaiementUi === 'commercial_paye_client' || row.statutPaiementUi === 'Commercial payé / client') {
    return Number(row.partAgence || 0);
  }

  // Mode Virement / Espèces ou Paiement partiel (ex: Société Atlas Finance)
  const isVirEsp = row.statutPaiementUi === 'paiement_partiel' || 
                   row.statutPaiementUi === 'Paiement partiel' || 
                   row.modePaiement === 'virement_especes' || 
                   (row as any).modePaiementReel === 'Virement / Espèce';
  if (isVirEsp) {
    return Number(row.partAgence || 0);
  }

  // Payé : le client a payé entièrement (et l'agence ou le profil a encaissé)
  if (row.statutPaiementUi === 'paye' || row.statutPaiementUi === 'Payé' || row.paiement === 'paye') {
    return Number(row.partAgence || 0);
  }

  if (row.paiement === 'partiellement_paye' || row.statutPaiementUi === 'paiement_partiel') {
    return Number(row.partAgence || 0);
  }

  if (row.encaissePar === 'Agence' && row.statut !== 'En attente') {
    const partProfilDue = getPartProfilDueFromAgence(row);
    return row.partAgence > 0 ? Number(row.partAgence) : Math.max(row.montant - partProfilDue, 0);
  }

  if (row.reglementInterne === 'Réglé') {
    return Number(row.partAgence || getPartAgenceDueFromProfil(row) || 0);
  }

  if (row.paiement === 'non_paye' && (row.statutPaiementUi === 'non_paye' || row.statutPaiementUi === 'non_confirme')) {
    return 0;
  }

  return Number(row.partAgence || 0);
};

const getISODateLocal = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getISOMonthLocal = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const formatDateFR = (value?: string): string => {
  if (!value) return '—';
  if (value.includes('/')) return value;
  const cleanValue = value.includes('T') ? value.split('T')[0] : value.split(' ')[0];
  const [year, month, day] = cleanValue.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
};

const formatDateISO = (value?: string): string => {
  if (!value || value === '—') return '';
  if (value.includes('-')) return value;
  const [day, month, year] = value.split('/');
  if (!year || !month || !day) return '';
  return `${year}-${month}-${day}`;
};

const parseFrenchDate = (value?: string): Date | null => {
  if (!value) return null;
  if (value.includes('-')) {
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const [day, month, year] = value.split('/');
  if (!year || !month || !day) return null;
  const d = new Date(`${year}-${month}-${day}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const getIsoWeekValue = (date: Date): string => {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((copy.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const csvCell = (value: string | number): string => {
  const raw = String(value ?? '');
  const trimmed = raw.trim();
  const safe =
    trimmed &&
    /^[=+\-@\t\r]/.test(raw) &&
    !/^-?\d+(?:[.,]\d+)?$/.test(trimmed)
      ? `'${raw}`
      : raw;
  if (safe.includes(';') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

const modeLabelFromCode = (value?: string): string => {
  if (value === 'virement') return 'Virement';
  if (value === 'cheque') return 'Chèque';
  if (value === 'especes') return 'Espèces';
  if (value === 'virement_especes') return 'Virement / Espèce';
  if (value === 'carte') return 'Carte Bancaire';
  if (value === 'especes_agence') return "Espèces à l'agence";
  if (value === 'sur_place') return 'Sur place';
  return '—';
};

const modeCodeFromLabel = (value?: string): string => {
  if (value === 'Virement') return 'virement';
  if (value === 'Chèque') return 'cheque';
  if (value === 'Espèces') return 'especes';
  if (value === 'Carte Bancaire') return 'carte';
  if (value === "Espèces à l'agence") return 'especes_agence';
  if (value === 'Sur place') return 'sur_place';
  return '';
};

const statutMissionCodeFromLabel = (value: FacturationRow['statut']): string => {
  if (value === 'Facturation annulée' || value === 'Annulé') return 'annulee';
  if (value === 'Confirmée') return 'confirmee';
  if (value === 'Terminée') return 'terminee';
  if (value === 'Payé') return 'terminee';
  return 'en_attente';
};

const paiementStatusCodeFromLabel = (value: string): string => {
  if (value === 'Payé') return 'paye';
  if (value === 'Agence payée / Client') return 'agence_payee_client';
  if (value === 'Profil payé / Client') return 'profil_paye_client';
  if (value === 'Commercial payé / client') return 'commercial_paye_client';
  if (value === 'Paiement partiel') return 'paiement_partiel';
  if (value === 'Paiement en attente') return 'paiement_en_attente';
  if (value === 'Facturation annulée' || value === 'Annulé') return 'facturation_annulee';
  return 'non_confirme';
};

const mapMissionToFacturationRow = (item: MissionApiItem): FacturationRow => {
  const demande = item.demande_detail;
  const agent = item.agent_detail;
  const facturationData = (demande as any)?.formulaire_data?.facturation || {};
  const rawMontant = Number(demande?.prix) || Number(facturationData?.montant_ht) || 0;
  const rawMontantPaye = item.montant_paye !== undefined ? Number(item.montant_paye) : 0;

  // Source de vérité : formulaire_data.facturation.statut_paiement_ui (défini par le Dashboard)
  // Puis statut mission, puis mapping des valeurs API legacy de statut_paiement
  const rawStatutPaiementUi =
    facturationData.statut_paiement_ui ||
    item.paiement_client_statut ||
    (demande?.statut_paiement === 'integral' ? 'paye' :
      demande?.statut_paiement === 'acompte' ? 'paiement_en_attente' :
        demande?.statut_paiement === 'partiel' ? 'paiement_partiel' :
          'non_paye');

  const commercialNameFallback = (demande as any)?.assigned_to_name || (demande as any)?.commercial_name || facturationData.commercial_name || '—';

  // Dériver le responsable de l'encaissement
  let encaissePar: FacturationRow['encaissePar'] = 'Agence';

  if (item.encaisse_par === 'profil') {
    encaissePar = 'Profil';
  } else if (item.encaisse_par === 'agence') {
    encaissePar = 'Agence';
  } else if (demande?.mode_paiement === 'sur_place') {
    encaissePar = 'Profil';
  } else if (['profil_paye_client', 'Profil payé / Client'].includes(rawStatutPaiementUi)) {
    encaissePar = 'Profil';
  } else if (['agence_payee_client', 'Agence payée / Client'].includes(rawStatutPaiementUi)) {
    encaissePar = 'Agence';
  } else if (['paye', 'integral', 'effectue'].includes(rawStatutPaiementUi)) {
    if (item.part_agence_reversee || facturationData.part_agence_reversee) {
      encaissePar = 'Profil';
    } else if (item.part_profil_versee || facturationData.part_profil_versee) {
      encaissePar = 'Agence';
    }
  }

  // Check if all profiles have received their share
  const parts = facturationData.parts_repartition || (demande as any)?.parts_repartition || [];
  let allProfilesPaid = false;
  if (Array.isArray(parts) && parts.length > 0) {
    allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
  } else {
    if (encaissePar === 'Profil') {
      allProfilesPaid = true;
    } else {
      allProfilesPaid = Boolean(item.part_profil_versee || facturationData.part_profil_versee);
    }
  }

  const isPaidStatus = ['paye', 'integral', 'effectue', 'profil_paye_client', 'Profil payé / Client', 'agence_payee_client', 'Agence payée / Client', 'commercial_paye_client', 'Commercial payé / client'].includes(rawStatutPaiementUi);
  const isPartiallyPaidStatus = ['paiement_partiel', 'paiement_en_attente', 'Paiement partiel', 'Paiement en attente', 'partiel', 'acompte'].includes(rawStatutPaiementUi);

  const paiement: FacturationRow['paiement'] =
    (isPaidStatus && allProfilesPaid)
      ? 'paye'
      : (isPartiallyPaidStatus || isPaidStatus)
        ? 'partiellement_paye'
        : 'non_paye';

  const missionStatus = item.statut;
  const isGratuit = rawStatutPaiementUi === 'intervention_gratuite';
  const isFacturationAnnulee = !isGratuit && (facturationData.facturation_annulee === true || rawStatutPaiementUi === 'facturation_annulee' || rawStatutPaiementUi === 'Facturation annulée');
  const isInterventionAnnulee = !isFacturationAnnulee && (missionStatus === 'annulee' || missionStatus === 'annulé' || (demande as any)?.statut === 'annule' || (demande as any)?.statut === 'annulée' || (demande as any)?.statut === 'refuse' || (demande as any)?.statut === 'rejete');

  const statut: FacturationRow['statut'] =
    isGratuit
      ? 'Intervention gratuite'
      : isInterventionAnnulee
        ? 'Intervention annulée'
        : isFacturationAnnulee
          ? 'Facturation annulée'
          : paiement === 'paye'
            ? 'Payé'
            : paiement === 'partiellement_paye'
              ? 'Confirmée' // Un paiement partiel implique que ce n'est plus en attente
              : missionStatus === 'terminee'
                ? 'Terminée'
                : missionStatus === 'en_attente'
                  ? 'En attente'
                  : 'Confirmée';
  const partProfilVersee = Boolean(item.part_profil_versee || facturationData.part_profil_versee || (encaissePar === 'Agence' && allProfilesPaid));
  const partAgenceReversee = Boolean(item.part_agence_reversee || facturationData.part_agence_reversee || (encaissePar === 'Profil' && allProfilesPaid));

  // Calcule du ratio pour multi-profils
  const numMissions = Math.max(1, parts.length);
  const profilId = agent?.id;
  const partInfo = parts.find((p: any) => Number(p.profile_id) === Number(profilId));
  const montantProfile = Number(partInfo?.amount || 0);
  const totalProfilsAmount = parts.reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0);
  const ratio = totalProfilsAmount > 0 && montantProfile > 0 ? (montantProfile / totalProfilsAmount) : (1 / numMissions);

  const montant = rawMontant * ratio;

  // Rétrocompatibilité montant : si la BDD renvoie 0.00 mais que le statut est "payé", on calcule le dû réel
  let montantPaye = rawMontantPaye * ratio;
  if (isPaidStatus) {
    montantPaye = Number(facturationData.montant_verse) || montant;
  } else if (isPartiallyPaidStatus) {
    montantPaye = Number(facturationData.montant_verse) || 0;
  } else if (montantPaye === 0 && paiement === 'paye') {
    montantPaye = montant;
  }

  let montantEncaisseProfil = item.montant_encaisse_profil !== undefined ? Number(item.montant_encaisse_profil) : 0;
  montantEncaisseProfil = montantEncaisseProfil * ratio;
  if (encaissePar === 'Profil' && montantEncaisseProfil === 0 && montantPaye > 0) {
    montantEncaisseProfil = montantPaye;
  }

  const reglementInterne = partProfilVersee ? 'Réglé' : 'Non réglé';

  // Nouveaux champs top-level du modèle Demande (Dashboard)
  const d_part_agence = (demande as any)?.part_agence;
  const d_parts_repartition = (demande as any)?.parts_repartition;

  const rawPartAgence = (facturationData.part_agence !== null && facturationData.part_agence !== undefined)
    ? Number(facturationData.part_agence)
    : (d_part_agence !== null && d_part_agence !== undefined)
      ? Number(d_part_agence)
      : 0;

  const partsSum = (d_parts_repartition && Array.isArray(d_parts_repartition))
    ? d_parts_repartition.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0)
    : 0;

  const rawPartProfil = partsSum > 0
    ? partsSum
    : Number(facturationData.part_profil ?? (facturationData.montant_agence_doit_profil || (rawMontant - rawPartAgence)));

  const partAgence = rawPartAgence * ratio;
  const partProfil = rawPartProfil * ratio;

  return {
    missionId: item.id,
    demandeId: demande?.id,
    clientId: demande?.client,
    profilId: agent?.id,
    missionNo: `MSN-${String(item.id).padStart(6, '0')}`,
    date: formatDateFR(demande?.date_intervention),
    client: demande?.client_name || '—',
    ville: demande?.client_city || 'Casablanca',
    profil: agent?.full_name || '—',
    service: demande?.service || 'Service',
    segment: demande?.segment === 'entreprise' ? 'Entreprise' : 'Particulier',
    montant,
    modePaiement: demande?.mode_paiement_label || modeLabelFromCode(demande?.mode_paiement) || modeLabelFromCode(item.mode_paiement_reel),
    partAgence,
    partProfil,
    encaissePar,
    paiement,
    statut,
    reglementInterne,
    montantPaye,
    montantEncaisseProfil,
    datePaiement: item.date_paiement ? formatDateFR(item.date_paiement) : (paiement === 'non_paye' ? '—' : (demande?.date_intervention ? formatDateFR(demande.date_intervention) : formatDateFR((demande as any)?.created_at))),
    modePaiementReel: modeLabelFromCode(item.mode_paiement_reel) || demande?.mode_paiement_label || modeLabelFromCode(demande?.mode_paiement) || '—',
    commercialName: commercialNameFallback,
    phone: agent?.phone || demande?.client_phone || '—',
    partProfilVersee,
    dateVersementProfil: item.date_versement_profil || '—',
    partAgenceReversee,
    dateRemiseAgence: item.date_remise_agence || '—',
    parentDemandeId: (demande as any)?.parent_demande || (demande as any)?.parent_demande_id || null,
    frequency: (demande as any)?.frequency || ((demande as any)?.parent_demande ? 'abonnement' : null),
    subscriptionMonth: (demande as any)?.formulaire_data?.subscription_month || null,
    // New fields
    annulationRaison: (demande as any)?.annulation_raison || item.annulation_raison || facturationData.annulation_raison,
    profilSeraPaye: (() => {
      const raw = (demande as any)?.profil_sera_paye !== undefined
        ? (demande as any).profil_sera_paye
        : (item.profil_sera_paye !== undefined ? item.profil_sera_paye : facturationData.profil_sera_paye);
      return raw === true || raw === 1 || raw === '1' || String(raw).trim().toLowerCase() === 'oui' || String(raw).trim().toLowerCase() === 'true';
    })(),
    montantProfilAnnulation: Number((demande as any)?.montant_profil_annulation || item.montant_profil_annulation || facturationData.montant_profil_annulation || 0) * ratio,
    montantAgenceDoitProfil: Number((demande as any)?.montant_agence_doit_profil || item.montant_agence_doit_profil || facturationData.montant_agence_doit_profil || 0) * ratio,
    montantProfilDoitAgence: (() => {
      const isVirEsp = rawStatutPaiementUi === 'paiement_partiel' || rawStatutPaiementUi === 'Paiement partiel' || demande?.mode_paiement === 'virement_especes' || facturationData.mode_paiement === 'virement_especes' || (item as any).mode_paiement_reel === 'Virement / Espèce' || (item as any).mode_paiement === 'virement_especes';
      const esp = Number(
        facturationData.montant_especes ??
        (demande as any)?.formulaire_data?.facturation?.montant_especes ??
        (demande as any)?.formulaire_data?.montant_especes ??
        (demande as any)?.montant_especes ??
        (item as any)?.montant_especes ??
        (isVirEsp
          ? Math.max(0, Number(demande?.prix || (item as any)?.montant || 0) - Number((demande as any)?.avance_paiement || (demande as any)?.formulaire_data?.montant_virement || facturationData.montant_virement || facturationData.montant_verse || 0))
          : 0)
      );
      const suppMontant = Number(facturationData.supplement_heures_montant ?? (demande as any)?.supplement_heures_montant ?? item.supplement_heures_montant ?? 0);
      const isFdm = (
        facturationData.supplement_encaisse_par === 'femme_de_menage' ||
        (demande as any)?.supplement_encaisse_par === 'femme_de_menage' ||
        item.supplement_encaisse_par === 'femme_de_menage' ||
        Boolean(facturationData.supplement_heures_recupere_especes ?? (demande as any)?.supplement_heures_recupere_especes ?? item.supplement_heures_recupere_especes ?? false)
      );
      const suppCash = isFdm ? suppMontant : 0;
      const dbVal = Number((demande as any)?.montant_profil_doit_agence || item.montant_profil_doit_agence || facturationData.montant_profil_doit_agence || 0);
      return Math.max(dbVal, isVirEsp ? (esp + suppCash) : 0) * ratio;
    })(),
    statutPaiementUi: rawStatutPaiementUi,
    tvaActive: Boolean(facturationData.tva_active ?? (demande as any)?.tva_active),
    originalDemande: demande,
    originalMission: item,
    parts_repartition: Array.isArray(facturationData.parts_repartition) && facturationData.parts_repartition.length > 0 ? facturationData.parts_repartition : Array.isArray(d_parts_repartition) && d_parts_repartition.length > 0 ? d_parts_repartition : undefined,
    cao: (demande as any)?.cao || (item?.demande_detail as any)?.cao || (item as any)?.cao,
    hasSupplementHeures: Boolean(
      facturationData.has_supplement_heures ??
      (demande as any)?.has_supplement_heures ??
      item.has_supplement_heures ??
      (Number(facturationData.supplement_heures_montant ?? (demande as any)?.supplement_heures_montant ?? item.supplement_heures_montant ?? 0) > 0 ||
       Boolean(facturationData.supplement_heures_recupere_especes ?? (demande as any)?.supplement_heures_recupere_especes ?? item.supplement_heures_recupere_especes ?? false))
    ),
    supplementHeuresNombre: Number(facturationData.supplement_heures_nombre ?? (demande as any)?.supplement_heures_nombre ?? item.supplement_heures_nombre ?? 0),
    supplementHeuresTarifHoraire: Number(facturationData.supplement_heures_tarif_horaire ?? (demande as any)?.supplement_heures_tarif_horaire ?? item.supplement_heures_tarif_horaire ?? 0),
    supplementHeuresMontant: Number(facturationData.supplement_heures_montant ?? (demande as any)?.supplement_heures_montant ?? item.supplement_heures_montant ?? 0),
    supplementEncaissePar: (
      facturationData.supplement_encaisse_par ||
      (demande as any)?.supplement_encaisse_par ||
      item.supplement_encaisse_par ||
      (facturationData.supplement_heures_recupere_especes === false && (facturationData.has_supplement_heures || item.has_supplement_heures) ? 'agence' : 'femme_de_menage')
    ),
    supplementHeuresRecupereEspeces: Boolean(facturationData.supplement_heures_recupere_especes ?? (demande as any)?.supplement_heures_recupere_especes ?? item.supplement_heures_recupere_especes ?? false),
    especesRecuperees: (() => {
      const isVirEsp = rawStatutPaiementUi === 'paiement_partiel' || rawStatutPaiementUi === 'Paiement partiel' || demande?.mode_paiement === 'virement_especes' || facturationData.mode_paiement === 'virement_especes' || (item as any).mode_paiement_reel === 'Virement / Espèce' || (item as any).mode_paiement === 'virement_especes';
      const esp = Number(
        facturationData.montant_especes ??
        (demande as any)?.formulaire_data?.facturation?.montant_especes ??
        (demande as any)?.formulaire_data?.montant_especes ??
        (demande as any)?.montant_especes ??
        (item as any)?.montant_especes ??
        (isVirEsp
          ? Math.max(0, Number(demande?.prix || (item as any)?.montant || 0) - Number((demande as any)?.avance_paiement || (demande as any)?.formulaire_data?.montant_virement || facturationData.montant_virement || facturationData.montant_verse || 0))
          : 0)
      );
      return esp * ratio;
    })(),
  };
};

const mapDemandeToFacturationRow = (demande: any): FacturationRow => {
  const facturationData = demande?.formulaire_data?.facturation || {};
  const montant = Number(demande?.prix) || Number(facturationData?.montant_ht) || 0;

  // Nouveaux champs top-level du modèle Demande (Dashboard)
  const d_part_agence = demande?.part_agence;
  const d_parts_repartition = demande?.parts_repartition;

  const partAgence = (facturationData.part_agence !== null && facturationData.part_agence !== undefined)
    ? Number(facturationData.part_agence)
    : (d_part_agence !== null && d_part_agence !== undefined)
      ? Number(d_part_agence)
      : 0;

  const partsSum = (d_parts_repartition && Array.isArray(d_parts_repartition))
    ? d_parts_repartition.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0)
    : 0;

  const partProfil = partsSum > 0
    ? partsSum
    : Number(facturationData.part_profil ?? (facturationData.montant_agence_doit_profil || (montant - partAgence)));

  // Source de vérité : formulaire_data.facturation.statut_paiement_ui (défini par le Dashboard)
  // Puis champ calculé par le backend (statut_paiement_ui du serializer historique)
  // Puis mapping des valeurs API legacy de statut_paiement
  const rawStatutPaiementUi =
    facturationData.statut_paiement_ui ||
    demande.statut_paiement_ui ||
    (demande.statut_paiement === 'integral' ? 'paye' :
      demande.statut_paiement === 'acompte' ? 'paiement_en_attente' :
        demande.statut_paiement === 'partiel' ? 'paiement_partiel' :
          'non_confirme');

  // Deriver le responsable de l'encaissement en fonction du statut ou de la demande
  let encaissePar: FacturationRow['encaissePar'] = demande?.mode_paiement === 'sur_place' ? 'Profil' : 'Agence';
  if (['profil_paye_client', 'Profil payé / Client'].includes(rawStatutPaiementUi)) {
    encaissePar = 'Profil';
  } else if (['agence_payee_client', 'Agence payée / Client'].includes(rawStatutPaiementUi)) {
    encaissePar = 'Agence';
  } else if (['paye', 'integral', 'effectue'].includes(rawStatutPaiementUi)) {
    if (facturationData.part_agence_reversee || facturationData.montant_profil_doit_agence > 0) {
      encaissePar = 'Profil';
    } else if (facturationData.part_profil_versee || facturationData.montant_agence_doit_profil > 0) {
      encaissePar = 'Agence';
    }
  }

  // Check if all profiles have received their share
  const parts = facturationData.parts_repartition || demande?.parts_repartition || [];
  let allProfilesPaid = false;
  if (Array.isArray(parts) && parts.length > 0) {
    allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
  } else {
    if (encaissePar === 'Profil') {
      allProfilesPaid = true;
    } else {
      allProfilesPaid = Boolean(facturationData.part_profil_versee);
    }
  }

  const isPaidStatus = ['paye', 'integral', 'effectue', 'profil_paye_client', 'Profil payé / Client', 'agence_payee_client', 'Agence payée / Client', 'commercial_paye_client', 'Commercial payé / client'].includes(rawStatutPaiementUi);
  const isPartiallyPaidStatus = ['paiement_partiel', 'paiement_en_attente', 'Paiement partiel', 'Paiement en attente', 'partiel', 'acompte'].includes(rawStatutPaiementUi);

  const paiement: FacturationRow['paiement'] =
    (isPaidStatus && allProfilesPaid)
      ? 'paye'
      : (isPartiallyPaidStatus || isPaidStatus)
        ? 'partiellement_paye'
        : 'non_paye';

  const isGratuit = rawStatutPaiementUi === 'intervention_gratuite';
  const isFacturationAnnulee = !isGratuit && (facturationData.facturation_annulee === true || rawStatutPaiementUi === 'facturation_annulee' || rawStatutPaiementUi === 'Facturation annulée');
  const isInterventionAnnulee = !isFacturationAnnulee && (demande.statut === 'annule' || demande.statut === 'annulée' || demande.statut === 'refuse' || demande.statut === 'rejete');

  const statut: FacturationRow['statut'] =
    isGratuit ? 'Intervention gratuite' :
      isInterventionAnnulee ? 'Intervention annulée' :
        isFacturationAnnulee ? 'Facturation annulée' :
          paiement === 'paye' ? 'Payé' :
            paiement === 'partiellement_paye' ? 'Confirmée' :
              demande.statut === 'en_attente' ? 'En attente' : 'Confirmée';

  // For demands without missions, we check if payment was marked in formulaire_data
  const partProfilVersee = Boolean(facturationData.part_profil_versee);
  const partAgenceReversee = Boolean(facturationData.part_agence_reversee);
  const reglementInterne = (encaissePar === 'Agence' ? partProfilVersee : partAgenceReversee) ? 'Réglé' : 'Non réglé';

  return {
    demandeId: demande?.id,
    clientId: demande?.client,
    profilId: demande?.profil_id,
    missionNo: `DEM-${String(demande?.id).padStart(6, '0')}`,
    date: demande?.date_intervention ? formatDateFR(demande.date_intervention) : formatDateFR(demande?.created_at),
    client: demande?.client_name || '—',
    ville: demande?.client_city || 'Casablanca',
    profil: demande?.profil_name || '—',
    service: demande?.service || 'Service',
    segment: demande?.segment === 'entreprise' ? 'Entreprise' : 'Particulier',
    montant,
    modePaiement: demande?.mode_paiement_label || modeLabelFromCode(demande?.mode_paiement) || '—',
    partAgence,
    partProfil,
    encaissePar,
    paiement,
    statut,
    reglementInterne,
    montantPaye: isPaidStatus
      ? (Number(facturationData.montant_verse) || montant)
      : (isPartiallyPaidStatus ? (Number(facturationData.montant_verse) || 0) : 0),
    montantEncaisseProfil: Number(facturationData.montant_encaisse_profil || 0),
    datePaiement: facturationData.date_paiement ? formatDateFR(facturationData.date_paiement) : (paiement === 'non_paye' ? '—' : (demande?.date_intervention ? formatDateFR(demande.date_intervention) : formatDateFR(demande?.created_at))),
    modePaiementReel: demande?.mode_paiement_label || modeLabelFromCode(demande?.mode_paiement) || '—',
    commercialName: (demande as any)?.assigned_to_name || (demande as any)?.commercial_name || (demande?.formulaire_data?.facturation?.commercial_name) || '—',
    phone: demande?.client_phone || '—',
    partProfilVersee,
    dateVersementProfil: facturationData.date_versement_profil || '—',
    partAgenceReversee,
    dateRemiseAgence: facturationData.date_remise_agence || '—',
    parentDemandeId: demande?.parent_demande || demande?.parent_demande_id || null,
    frequency: demande?.frequency || (demande?.parent_demande ? 'abonnement' : null),
    subscriptionMonth: demande?.formulaire_data?.subscription_month || null,
    annulationRaison: demande.annulation_raison || demande.motif || facturationData.annulation_raison,
    profilSeraPaye: (() => {
      const raw = demande?.profil_sera_paye !== undefined ? demande.profil_sera_paye : facturationData.profil_sera_paye;
      return raw === true || raw === 1 || raw === '1' || String(raw).trim().toLowerCase() === 'oui' || String(raw).trim().toLowerCase() === 'true';
    })(),
    montantProfilAnnulation: Number(demande.montant_profil_annulation || facturationData.montant_profil_annulation || 0),
    montantAgenceDoitProfil: Number(demande.montant_agence_doit_profil || facturationData.montant_agence_doit_profil || 0),
    montantProfilDoitAgence: (() => {
      const isVirEsp = rawStatutPaiementUi === 'paiement_partiel' || rawStatutPaiementUi === 'Paiement partiel' || demande?.mode_paiement === 'virement_especes' || facturationData.mode_paiement === 'virement_especes';
      const esp = Number(
        facturationData.montant_especes ??
        demande?.formulaire_data?.facturation?.montant_especes ??
        demande?.formulaire_data?.montant_especes ??
        demande?.montant_especes ??
        (isVirEsp
          ? Math.max(0, Number(demande?.prix || 0) - Number(demande?.avance_paiement || demande?.formulaire_data?.montant_virement || facturationData.montant_virement || facturationData.montant_verse || 0))
          : 0)
      );
      const suppMontant = Number(facturationData.supplement_heures_montant ?? demande?.supplement_heures_montant ?? 0);
      const isFdm = (
        facturationData.supplement_encaisse_par === 'femme_de_menage' ||
        demande?.supplement_encaisse_par === 'femme_de_menage' ||
        Boolean(facturationData.supplement_heures_recupere_especes ?? demande?.supplement_heures_recupere_especes ?? false)
      );
      const suppCash = isFdm ? suppMontant : 0;
      const dbVal = Number(demande.montant_profil_doit_agence || facturationData.montant_profil_doit_agence || 0);
      return Math.max(dbVal, isVirEsp ? (esp + suppCash) : 0);
    })(),
    statutPaiementUi: rawStatutPaiementUi,
    tvaActive: Boolean(facturationData.tva_active ?? demande?.tva_active),
    originalDemande: demande,
    originalMission: null,
    parts_repartition: Array.isArray(facturationData.parts_repartition) && facturationData.parts_repartition.length > 0 ? facturationData.parts_repartition : Array.isArray(d_parts_repartition) && d_parts_repartition.length > 0 ? d_parts_repartition : undefined,
    cao: demande?.cao,
    hasSupplementHeures: Boolean(
      facturationData.has_supplement_heures ??
      demande?.has_supplement_heures ??
      (Number(facturationData.supplement_heures_montant ?? demande?.supplement_heures_montant ?? 0) > 0 ||
       Boolean(facturationData.supplement_heures_recupere_especes ?? demande?.supplement_heures_recupere_especes ?? false))
    ),
    supplementHeuresNombre: Number(facturationData.supplement_heures_nombre ?? demande?.supplement_heures_nombre ?? 0),
    supplementHeuresTarifHoraire: Number(facturationData.supplement_heures_tarif_horaire ?? demande?.supplement_heures_tarif_horaire ?? 0),
    supplementHeuresMontant: Number(facturationData.supplement_heures_montant ?? demande?.supplement_heures_montant ?? 0),
    supplementEncaissePar: (
      facturationData.supplement_encaisse_par ||
      demande?.supplement_encaisse_par ||
      (facturationData.supplement_heures_recupere_especes === false && (facturationData.has_supplement_heures || demande?.has_supplement_heures) ? 'agence' : 'femme_de_menage')
    ),
    supplementHeuresRecupereEspeces: Boolean(facturationData.supplement_heures_recupere_especes ?? demande?.supplement_heures_recupere_especes ?? false),
    especesRecuperees: (() => {
      const isVirEsp = rawStatutPaiementUi === 'paiement_partiel' || rawStatutPaiementUi === 'Paiement partiel' || demande?.mode_paiement === 'virement_especes' || facturationData.mode_paiement === 'virement_especes';
      const esp = Number(
        facturationData.montant_especes ??
        demande?.formulaire_data?.facturation?.montant_especes ??
        demande?.formulaire_data?.montant_especes ??
        demande?.montant_especes ??
        (isVirEsp
          ? Math.max(0, Number(demande?.prix || 0) - Number(demande?.avance_paiement || demande?.formulaire_data?.montant_virement || facturationData.montant_virement || facturationData.montant_verse || 0))
          : 0)
      );
      return esp;
    })(),
  };
};

export default function VueGlobale() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const addToast = useToastStore((state) => state.addToast);
  const [commerciaux, setCommerciaux] = useState<ApiUser[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const suiviTableWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getUsers({ role: 'commercial' })
      .then(res => setCommerciaux(res.data?.results || res.data || []))
      .catch(console.error);

    getAgents({ include_desactive: 'true' }).then(res => setAgents(res.data?.results || res.data || [])).catch(console.error);
  }, []);

  const [activeTab, setActiveTab] = useState<FinanceSubTab>('vue-globale');
  const [displayMode, setDisplayMode] = useState<ProfileDisplayMode>('cards');

  useEffect(() => {
    if (activeTab === 'debit-profil' && !hasPermission(user, 'consulter_debit')) {
      setActiveTab('vue-globale');
    } else if (activeTab === 'credit-profil' && !hasPermission(user, 'consulter_credit')) {
      setActiveTab('vue-globale');
    } else if (activeTab === 'suivi-facturation' && !hasPermission(user, 'consulter_factures')) {
      setActiveTab('vue-globale');
    } else if (activeTab === 'comptes-profils' && !hasPermission(user, 'consulter_comptes_profil')) {
      setActiveTab('vue-globale');
    }
  }, [activeTab, user]);
  const [showNewMissionModal, setShowNewMissionModal] = useState(false);
  const [selectedMission, setSelectedMission] = useState<FacturationRow | null>(null);
  const [selectedProfileAccount, setSelectedProfileAccount] = useState<ProfileBalance | null>(null);
  const [missionDetailTab, setMissionDetailTab] = useState<MissionDetailTab>('infos');
  const [showMissionEditModal, setShowMissionEditModal] = useState(false);
  const [isSavingMissionEdit, setIsSavingMissionEdit] = useState(false);
  const [missionEditForm, setMissionEditForm] = useState<MissionEditForm>({
    statutMission: 'Confirmée',
    commission: '50',
    montantPaye: '0',
    montantEncaisseProfil: '0',
    modePaiementReel: 'Choisir',
    datePaiement: '',
    statutPaiement: 'Non payé',
    justificatifName: 'Aucun fichier choisi',
    encaissePar: 'Agence',
    partProfilVersee: 'Oui',
    dateVersementProfil: '',
    partAgenceReversee: 'Non',
    dateRemiseAgence: '',
    partAgence: '0',
    montantAgenceDoitProfil: '0',
    commercialName: '',
    tvaRate: '20',
    commentaire: '',
    montantHt: '0',
  });
  const [entryMode, setEntryMode] = useState<MissionEntryMode>('demande');
  const [isSourceOpen, setIsSourceOpen] = useState(false);
  const [isEncaissementOpen, setIsEncaissementOpen] = useState(false);
  const [selectedSource, setSelectedSource] = useState('Choisir une demande');
  const [selectedProfile, setSelectedProfile] = useState('Choisir un profil (optionnel)');
  const [commission, setCommission] = useState('50');
  const [paymentMode, setPaymentMode] = useState('Choisir');
  const [missionStatus, setMissionStatus] = useState('Confirmée');
  const [encaissementPar, setEncaissementPar] = useState<"L'Agence" | 'Le Profil'>("L'Agence");
  const [manualDateIntervention, setManualDateIntervention] = useState('');
  const [manualProfileType, setManualProfileType] = useState('Type de profil');
  const [manualClientName, setManualClientName] = useState('');
  const [manualCity, setManualCity] = useState('Casablanca');
  const [manualServiceType, setManualServiceType] = useState('Ménage standard');
  const [manualSegment, setManualSegment] = useState<'Particulier' | 'Entreprise'>('Particulier');
  const [manualAmount, setManualAmount] = useState('0');

  const [globalPeriodMode, setGlobalPeriodMode] = useState<'jour' | 'semaine' | 'mois' | 'periode'>('mois');
  const [globalDay, setGlobalDay] = useState(() => getISODateLocal(new Date()));
  const [globalWeek, setGlobalWeek] = useState(() => getIsoWeekValue(new Date()));
  const [globalMonth, setGlobalMonth] = useState(() => getISOMonthLocal(new Date()));
  const [globalDateFrom, setGlobalDateFrom] = useState('');
  const [globalDateTo, setGlobalDateTo] = useState('');
  const [globalTableDateFrom, setGlobalTableDateFrom] = useState('');
  const [globalTableDateTo, setGlobalTableDateTo] = useState('');
  const [globalTableSearch, setGlobalTableSearch] = useState('');
  const [debitDateFrom, setDebitDateFrom] = useState('');
  const [debitDateTo, setDebitDateTo] = useState('');
  const [debitSegmentFilter, setDebitSegmentFilter] = useState<'Tous les segments' | 'Particulier' | 'Entreprise'>('Tous les segments');
  const [debitPaymentFilter, setDebitPaymentFilter] = useState<'Non payé' | 'Payé' | 'Tous'>('Non payé');
  const [debitSearch, setDebitSearch] = useState('');
  const [searchProfiles, setSearchProfiles] = useState('');
  const [suiviSearch, setSuiviSearch] = useState('');
  const [creditDateFrom, setCreditDateFrom] = useState('');
  const [creditDateTo, setCreditDateTo] = useState('');
  const [creditSegmentFilter, setCreditSegmentFilter] = useState<'Tous les segments' | 'Particulier' | 'Entreprise'>('Tous les segments');
  const [creditPaymentFilter, setCreditPaymentFilter] = useState<'Non payé' | 'Payé' | 'Tous'>('Non payé');
  const [creditSearch, setCreditSearch] = useState('');
  const [suiviDateFrom, setSuiviDateFrom] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [suiviDateTo, setSuiviDateTo] = useState(() => {
    const today = new Date();
    return getISODateLocal(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  });
  const [suiviPaiementFilter, setSuiviPaiementFilter] = useState('Tous les paiements');
  const [suiviSegmentFilter, setSuiviSegmentFilter] = useState('Tous les segments');
  const [facturationData, setFacturationData] = useState<FacturationRow[]>([]);
  const [profileAccountsData, setProfileAccountsData] = useState<ProfileAccount[]>([]);
  const [invoicePreview, setInvoicePreview] = useState<{ url: string; type: 'devis' | 'png' | 'facture'; name: string; demandeId: number } | null>(null);
  const [isGeneratingInvoice, setIsGeneratingInvoice] = useState(false);
  const [isSendingInvoice, setIsSendingInvoice] = useState(false);
  const [showInvoicePreviewPopup, setShowInvoicePreviewPopup] = useState(false);
  const [activeProfilIds, setActiveProfilIds] = useState<Set<number>>(new Set());

  const loadFinanceData = useCallback(async () => {
    const missions: MissionApiItem[] = [];
    const agents: AgentApiItem[] = [];
    const demands: any[] = [];

    try {
      let missionPage = 1;
      while (true) {
        const response = await getMissions({ ordering: '-created_at', page: missionPage });
        const data = response.data;
        const rows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
        missions.push(...(rows as MissionApiItem[]));
        if (!data?.next || rows.length === 0) break;
        missionPage += 1;
      }
    } catch {
      // Missions can fail independently
    }

    try {
      let demandPage = 1;
      while (true) {
        const response = await getDemandesHistorique({ ordering: '-created_at', page: demandPage });
        const data = response.data;
        const rows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
        demands.push(...rows);
        if (!data?.next || rows.length === 0) break;
        demandPage += 1;
      }
    } catch {
      // Demands can fail independently
    }

    try {
      let agentPage = 1;
      while (true) {
        const response = await getAgents({ ordering: '-created_at', page: agentPage, include_desactive: 'true' });
        const data = response.data;
        const rows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
        agents.push(...(rows as AgentApiItem[]));
        if (!data?.next || rows.length === 0) break;
        agentPage += 1;
      }
    } catch {
      // Agents can fail
    }

    // Charger d'abord les demandes complètes du Dashboard pour enrichissement
    let dashDemandes: any[] = [];
    const activeIds = new Set<number>();
    try {
      const dashRes = await getDemandes({ no_page: 'true' });
      const dashData = dashRes.data;
      dashDemandes = Array.isArray(dashData?.results) ? dashData.results : (Array.isArray(dashData) ? dashData : []);

      const getPaymentUiValue = (statutPaiement: string, facturationAnnulee: boolean): string => {
        if (facturationAnnulee) return 'facturation_annulee';
        if (statutPaiement === 'integral') return 'paye';
        if (statutPaiement === 'acompte') return 'paiement_en_attente';
        if (statutPaiement === 'partiel') return 'paiement_partiel';
        return 'non_confirme';
      };

      for (const d of dashDemandes) {
        if (d.statut === 'en_attente') continue;

        const factDataDef = d.formulaire_data?.facturation || {};
        const statutUi = factDataDef.statut_paiement_ui || d.statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(factDataDef.facturation_annulee));

        const isAnnule = d.statut === 'annule' || statutUi === 'facturation_annulee' || factDataDef.facturation_annulee;
        if (isAnnule) {
          const profilSeraPaye = d.profil_sera_paye !== undefined ? Boolean(d.profil_sera_paye) : Boolean(factDataDef.profil_sera_paye);
          if (profilSeraPaye) {
            let allProfilesPaid = false;
            const parts = d.parts_repartition || factDataDef.parts_repartition || d.formulaire_data?.parts_repartition || [];
            if (Array.isArray(parts) && parts.length > 0) {
              allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
            } else {
              allProfilesPaid = Boolean(factDataDef.part_profil_versee);
            }
            if (allProfilesPaid) continue;
          } else {
            continue;
          }
        } else if (statutUi === 'paye') {
          continue;
        }

        // Collecter depuis profils_envoyes
        if (Array.isArray(d.profils_envoyes)) {
          for (const p of d.profils_envoyes) {
            if (p.id) activeIds.add(p.id);
          }
        }

        // Collecter aussi depuis parts_repartition (formulaire_data)
        const factData = d.formulaire_data?.facturation || {};
        const parts = d.parts_repartition || factData.parts_repartition || d.formulaire_data?.parts_repartition || [];
        if (Array.isArray(parts)) {
          for (const part of parts) {
            const pid = Number(part.profile_id);
            if (pid) activeIds.add(pid);
          }
        }
      }
      setActiveProfilIds(activeIds);
    } catch (e) {
      console.error("Failed to load dashboard demands for enrichment", e);
    }

    const dashDemandsMap = new Map<number, any>();
    dashDemandes.forEach(d => {
      if (d.id) dashDemandsMap.set(Number(d.id), d);
    });

    const allDemandsMap = new Map<number, any>();
    demands.forEach(d => {
      if (d.id) allDemandsMap.set(Number(d.id), d);
    });
    dashDemandes.forEach(d => {
      if (d.id) allDemandsMap.set(Number(d.id), d);
    });

    const parentIdsWithChildren = new Set(
      demands.filter(d => !!d.parent_demande).map(d => Number(d.parent_demande))
    );

    // Fusionner les données : Missions prioritaires, puis Demandes sans mission
    const missionDemandeIds = new Set(missions.map(m => String(m.demande_detail?.id)).filter(id => id !== 'undefined' && id !== 'null'));
    const uniqueDemands = demands.filter(d => {
      if (missionDemandeIds.has(String(d.id))) return false;
      const isRootContractWithChildren =
        !d.parent_demande &&
        d.frequency === 'abonnement' &&
        parentIdsWithChildren.has(Number(d.id));
      if (isRootContractWithChildren) return false;
      return true;
    });

    // Enrichir uniqueDemands avec les données complètes du Dashboard
    uniqueDemands.forEach(d => {
      const dashD = dashDemandsMap.get(Number(d.id));
      if (dashD) {
        d.profils_envoyes = dashD.profils_envoyes;
        d.parts_repartition = dashD.parts_repartition || d.parts_repartition;
        if (d.formulaire_data && dashD.formulaire_data) {
          d.formulaire_data.facturation = {
            ...d.formulaire_data.facturation,
            ...dashD.formulaire_data.facturation,
          };
        }
      }
    });

    // Enrichir les missions avec les données complètes du Dashboard
    missions.forEach(m => {
      if (m.demande_detail?.id) {
        const dashD = dashDemandsMap.get(Number(m.demande_detail.id));
        const detailObj = m.demande_detail as any;
        if (dashD && detailObj) {
          detailObj.profils_envoyes = dashD.profils_envoyes;
          detailObj.parts_repartition = dashD.parts_repartition || detailObj.parts_repartition;
          if (detailObj.formulaire_data && dashD.formulaire_data) {
            detailObj.formulaire_data.facturation = {
              ...detailObj.formulaire_data.facturation,
              ...dashD.formulaire_data.facturation,
            };
          }
        }
      }
    });

    const missionRows = missions.map(mapMissionToFacturationRow);
    const demandRows = uniqueDemands.map(mapDemandeToFacturationRow);
    const allRows = [...missionRows, ...demandRows]
      .filter((row) => !!row.clientId && row.originalDemande?.statut !== 'en_attente')
      .sort((a, b) => {
        const dateA = parseFrenchDate(a.date)?.getTime() || 0;
        const dateB = parseFrenchDate(b.date)?.getTime() || 0;
        return dateB - dateA;
      });

    // Group by subscription and identify primary vs secondary rows
    const subscriptionGroups = new Map<number, FacturationRow[]>();
    for (const row of allRows) {
      const subId = row.parentDemandeId || (row.frequency === 'abonnement' ? row.demandeId : null);
      if (subId) {
        if (!subscriptionGroups.has(subId)) {
          subscriptionGroups.set(subId, []);
        }
        subscriptionGroups.get(subId)!.push(row);
      }
    }

    for (const [subId, groupRows] of subscriptionGroups.entries()) {
      const parentDemande = allDemandsMap.get(Number(subId)) || groupRows.find(r => !r.parentDemandeId)?.originalDemande;
      const weeks = parentDemande?.planning?.semaines;
      
      let totalPlanned = 0;
      if (weeks && Array.isArray(weeks)) {
        weeks.forEach(week => {
          if (week.jours) {
            Object.keys(week.jours).forEach(dayKey => {
              if (week.jours[dayKey]?.selected) {
                totalPlanned++;
              }
            });
          }
        });
      }
      
      const parentMontant = Number(parentDemande?.prix) || Number(parentDemande?.montant) || Number(parentDemande?.formulaire_data?.facturation?.montant_ht) || 0;
      const denominator = totalPlanned > 0 ? totalPlanned : (parentDemande ? getDynamicMonthPassagesCount(parentDemande, demands) : groupRows.length);
      const interventionCA = denominator > 0 ? parentMontant / denominator : 0;

      const monthGroups = new Map<number, FacturationRow[]>();
      for (const row of groupRows) {
        const m = row.subscriptionMonth || 1;
        if (!monthGroups.has(m)) {
          monthGroups.set(m, []);
        }
        monthGroups.get(m)!.push(row);
      }

      for (const [, rows] of monthGroups.entries()) {
        const sorted = [...rows].sort((a, b) => {
          const dateA = parseFrenchDate(a.date)?.getTime() || 0;
          const dateB = parseFrenchDate(b.date)?.getTime() || 0;
          if (dateA !== dateB) return dateA - dateB;
          return (a.demandeId || 0) - (b.demandeId || 0);
        });

        for (let i = 0; i < sorted.length; i++) {
          const row = sorted[i];
          const isPrimary = i === 0;
          row.isSubscriptionPrimary = isPrimary;
          row.isSubscriptionSecondary = !isPrimary;
          row.subscriptionRank = i + 1;
          row.subscriptionDenominator = denominator || sorted.length;
          row.subscriptionInterventionCA = Number(interventionCA.toFixed(2));

          if (isPrimary && parentMontant > 0) {
            row.montant = parentMontant;
            if (parentDemande?.part_agence !== undefined && parentDemande?.part_agence !== null) {
              row.partAgence = Number(parentDemande.part_agence);
            }
          }

          // Inherit invoice payment status from parentDemande if child doesn't have an explicit override
          if (parentDemande?.formulaire_data?.facturation) {
            const pFact = parentDemande.formulaire_data.facturation;
            if (!row.statutPaiementUi || row.statutPaiementUi === 'non_confirme' || row.statutPaiementUi === 'non_paye') {
              if (pFact.statut_paiement_ui) {
                row.statutPaiementUi = pFact.statut_paiement_ui;
                if (['paye', 'integral', 'effectue', 'profil_paye_client', 'agence_payee_client'].includes(pFact.statut_paiement_ui)) {
                  row.paiement = 'paye';
                  row.statut = 'Payé';
                }
              }
            }
          }
        }
      }
    }

    const activeSubscriptionCounts = new Map<number, number>();
    for (const [subId, groupRows] of subscriptionGroups.entries()) {
      const activeCount = groupRows.filter(row => {
        const isAnn = row.statut === 'Facturation annulée' ||
                      row.statut === 'Intervention annulée' ||
                      row.statutPaiementUi === 'facturation_annulee' ||
                      row.statut === 'Intervention gratuite' ||
                      row.statutPaiementUi === 'intervention_gratuite';
        if (isAnn) return false;

        const hasProfile = row.profilId || 
                           (row.parts_repartition && row.parts_repartition.length > 0) || 
                           (row.profil && row.profil !== '—' && row.profil !== 'Profil inconnu' && row.profil !== 'Non assigné');
        return hasProfile;
      }).length;
      activeSubscriptionCounts.set(subId, activeCount || 1);
    }

    setFacturationData(allRows);


    const grouped = new Map<string, ProfileAccount>();

    for (const agent of agents) {
      const fullName =
        agent.full_name?.trim()
        || `${agent.first_name || ''} ${agent.last_name || ''}`.trim()
        || '';
      if (!fullName || fullName === '—' || fullName === 'Profil inconnu' || fullName === 'Non assigné') continue;
      const accountKey = `agent-${agent.id}`;

      if (!grouped.has(accountKey)) {
        grouped.set(accountKey, {
          id: agent.id,
          key: accountKey,
          name: fullName,
          city: agent.city || 'Casablanca',
          phone: agent.phone || '—',
          missions: 0,
          caTotal: 0,
          partAgence: 0,
          partProfil: 0,
          verseAuProfil: 0,
          recuDuProfil: 0,
          totalDueToProfile: 0,
          totalDueToAgence: 0,
          factAnnulee: 0,
        });
      }
    }

    for (const item of allRows) {
      let partsRep = item.parts_repartition;
      let hasExplicitParts = true;
      if ((!partsRep || partsRep.length === 0) && item.originalDemande?.profils_envoyes && item.originalDemande.profils_envoyes.length > 0) {
        hasExplicitParts = false;
        const count = item.originalDemande.profils_envoyes.length;
        const defaultAmount = item.partProfil / count;
        partsRep = item.originalDemande.profils_envoyes.map((p: any, idx: number) => ({
          profile_id: p.id,
          amount: defaultAmount,
          is_delegate: idx === 0,
        }));
      }

      if (partsRep && partsRep.length > 0) {
        // Multi-profile logic
        let partsToProcess = partsRep;
        if (item.missionId && item.profilId) {
          const specificPart = partsRep.find((p: any) => Number(p.profile_id) === item.profilId);
          if (specificPart) {
            partsToProcess = [specificPart];
          } else {
            continue;
          }
        }

        const totalProfilsAmount = partsRep.reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0);
        const splitPartAgence = item.partAgence / partsRep.length;


        for (const part of partsToProcess) {
          const profileId = Number(part.profile_id);
          // If we can't find the name in the part object, we'll try to find it in the agents list
          const agentObj = agents.find(a => a.id === profileId);
          const profileName = part.profile_name || (agentObj ? (agentObj.full_name || `${agentObj.first_name || ''} ${agentObj.last_name || ''}`).trim() : '');
          if (!profileName || profileName.trim() === '—' || profileName === 'Profil inconnu' || profileName === 'Non assigné') {
            continue;
          }
          const accountKey = `agent-${profileId}`;
          const amount = Number(part.amount || 0);
          const ratio = totalProfilsAmount > 0 && amount > 0 ? (amount / totalProfilsAmount) : (1 / partsRep.length);

          if (!grouped.has(accountKey)) {
            grouped.set(accountKey, {
              id: profileId,
              key: accountKey,
              name: profileName,
              city: item.ville || 'Casablanca',
              phone: agentObj?.phone || '—',
              missions: 0,
              caTotal: 0,
              partAgence: 0,
              partProfil: 0,
              verseAuProfil: 0,
              recuDuProfil: 0,
              totalDueToProfile: 0,
              totalDueToAgence: 0,
              factAnnulee: 0,
            });
          }

          const profile = grouped.get(accountKey)!;

          profile.missions += 1;
          const isAnnule = item.statut === 'Facturation annulée' || item.statut === 'Intervention annulée' || item.statutPaiementUi === 'facturation_annulee' || item.statut === 'Intervention gratuite' || item.statutPaiementUi === 'intervention_gratuite';

          if (isAnnule) {
            if (item.profilSeraPaye) {
              const annulationAmount = Number(item.montantProfilAnnulation || (hasExplicitParts ? amount : (item.partProfil * ratio)));
              profile.factAnnulee += annulationAmount;

              if (item.encaissePar === 'Agence') {
                profile.totalDueToProfile += annulationAmount;
                const isPaid = Boolean(part.part_profil_versee || item.partProfilVersee || item.reglementInterne === 'Réglé');
                if (isPaid) {
                  profile.verseAuProfil += annulationAmount;
                  profile.partProfil += annulationAmount;
                }
              }
            }
          } else {
            let baseMontant = amount + splitPartAgence;
            const subId = item.parentDemandeId || (item.frequency === 'abonnement' ? item.demandeId : null);
            if (subId && item.isSubscriptionSecondary) {
              baseMontant = amount;
            }

            profile.caTotal += baseMontant;
            profile.partAgence += splitPartAgence;

            const encaissePar = item.encaissePar;
            const isConfirmed = item.statut !== 'En attente';

            if (encaissePar === 'Agence') {
              const due = (item.paiement !== 'non_paye' && isConfirmed) ? amount : 0;
              profile.totalDueToProfile += due;
              const isPaid = Boolean(part.part_profil_versee || item.partProfilVersee || item.reglementInterne === 'Réglé');
              if (due > 0 && isPaid) {
                profile.verseAuProfil += due;
                profile.partProfil += due;
              }
            } else if (encaissePar === 'Profil') {
              const isDelegate = part === (partsRep.find((p: any) => p.is_delegate) || partsRep[0]);
              if (isDelegate) {
                const due = (item.paiement !== 'non_paye' && isConfirmed) ? getPartAgenceDueFromProfil(item) : 0;
                profile.totalDueToAgence += due;
                const isPaid = Boolean(part.part_agence_reversee || item.partAgenceReversee || item.reglementInterne === 'Réglé');
                if (due > 0 && isPaid) {
                  profile.recuDuProfil += due;
                }
              }
            }
          }
        }
      } else {
        // Legacy single profile logic
        const profileName = (item.profil || '').trim();
        const profileId = item.profilId;
        const accountKey = profileId ? `agent-${profileId}` : `mission-${profileName}`;
        const partAgence = item.partAgence;
        const partProfil = item.partProfil;

        if (!profileName || profileName === '—' || profileName === 'Profil inconnu' || profileName === 'Non assigné') continue;

        if (!grouped.has(accountKey)) {
          grouped.set(accountKey, {
            id: profileId ?? grouped.size + 1,
            key: accountKey,
            name: profileName,
            city: item.ville || 'Casablanca',
            phone: item.phone || '—',
            missions: 0,
            caTotal: 0,
            partAgence: 0,
            partProfil: 0,
            verseAuProfil: 0,
            recuDuProfil: 0,
            totalDueToProfile: 0,
            totalDueToAgence: 0,
            factAnnulee: 0,
          });
        }

        const profile = grouped.get(accountKey)!;
        profile.missions += 1;
        const isAnnule = item.statut === 'Facturation annulée' || item.statut === 'Intervention annulée' || item.statutPaiementUi === 'facturation_annulee' || item.statut === 'Intervention gratuite' || item.statutPaiementUi === 'intervention_gratuite';

        if (isAnnule) {
          if (item.profilSeraPaye) {
            const annulationAmount = Number(item.montantProfilAnnulation || item.partProfil || 0);
            profile.factAnnulee += annulationAmount;

            if (item.encaissePar === 'Agence') {
              profile.totalDueToProfile += annulationAmount;
              const isPaid = Boolean(item.partProfilVersee || item.reglementInterne === 'Réglé');
              if (isPaid) {
                profile.verseAuProfil += annulationAmount;
                profile.partProfil += annulationAmount;
              }
            }
          }
        } else {
          let baseMontant = partProfil + partAgence;
          const subId = item.parentDemandeId || (item.frequency === 'abonnement' ? item.demandeId : null);
          if (subId && item.isSubscriptionSecondary) {
            baseMontant = partProfil;
          }

          profile.caTotal += baseMontant;
          profile.partAgence += partAgence;

          const encaissePar = item.encaissePar;
          const isConfirmed = item.statut !== 'En attente';

          if (encaissePar === 'Agence') {
            const due = (item.paiement !== 'non_paye' && isConfirmed) ? getPartProfilDueFromAgence(item) : 0;
            profile.totalDueToProfile += due;
            if (due > 0 && Boolean(item.partProfilVersee || item.reglementInterne === 'Réglé')) {
              profile.verseAuProfil += due;
              profile.partProfil += due;
            }
          } else if (encaissePar === 'Profil') {
            const due = (item.paiement !== 'non_paye' && isConfirmed) ? getPartAgenceDueFromProfil(item) : 0;
            profile.totalDueToAgence += due;
            if (due > 0 && Boolean(item.partAgenceReversee || item.reglementInterne === 'Réglé')) {
              profile.recuDuProfil += due;
            }
          }
        }
      }
    }

    const accounts = Array.from(grouped.values())
      .filter((a) => a.name && a.name.trim() !== '—' && a.name !== 'Profil inconnu' && a.name !== 'Non assigné')
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    setProfileAccountsData(accounts);
    return allRows;
  }, []);

  useEffect(() => {
    void loadFinanceData();
  }, [loadFinanceData]);

  useFinanceSync(loadFinanceData, { ignoreSource: 'VueGlobale' });

  const periodFilteredRows = useMemo(() => {
    return facturationData.filter((row) => {
      const date = parseFrenchDate(row.date);
      if (!date) return false;
      const isoDate = getISODateLocal(date);

      if (globalPeriodMode === 'jour') {
        return isoDate === globalDay;
      }

      if (globalPeriodMode === 'semaine') {
        return getIsoWeekValue(date) === globalWeek;
      }

      if (globalPeriodMode === 'mois') {
        const rowMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        return rowMonth === globalMonth;
      }

      if (globalDateFrom && isoDate < globalDateFrom) return false;
      if (globalDateTo && isoDate > globalDateTo) return false;
      return true;
    });
  }, [facturationData, globalDay, globalDateFrom, globalDateTo, globalMonth, globalPeriodMode, globalWeek]);

  const globalTableRows = useMemo(() => {
    return facturationData.filter((row) => {
      // Filtrer pour n'afficher que les éléments avec des dettes/crédits réels
      if (row.statut === 'En attente') return false; // Exclure les demandes en attente de traitement
      if (row.paiement === 'paye' && row.reglementInterne === 'Réglé') return false; // Exclure les éléments déjà entièrement payés ET réglés en interne

      if (row.encaissePar === 'Profil' && row.reglementInterne === 'Réglé') return false;

      const date = parseFrenchDate(row.date);
      if (!date) return false;
      const isoDate = getISODateLocal(date);

      if (globalTableDateFrom && isoDate < globalTableDateFrom) return false;
      if (globalTableDateTo && isoDate > globalTableDateTo) return false;

      if (globalTableSearch.trim()) {
        const needle = globalTableSearch.toLowerCase();
        const haystack = `${row.client} ${row.profil}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });
  }, [facturationData, globalTableDateFrom, globalTableDateTo, globalTableSearch]);

  const suiviBaseRows = useMemo(() => {
    return facturationData.filter(isFinanceRowVisible);
  }, [facturationData]);

  const filteredSuiviRows = useMemo(() => {
    return suiviBaseRows.filter((row) => {
      if (suiviSegmentFilter !== 'Tous les segments' && row.segment !== suiviSegmentFilter) return false;



      if (suiviPaiementFilter !== 'Tous les paiements') {
        const rowUi = row.statutPaiementUi;
        if (suiviPaiementFilter === 'Non payé' && rowUi !== 'non_paye' && rowUi !== 'non_confirme') return false;
        if (suiviPaiementFilter === 'Paiement en attente' && rowUi !== 'paiement_en_attente') return false;
        if (suiviPaiementFilter === 'Agence payée / Client' && rowUi !== 'agence_payee_client') return false;
        if (suiviPaiementFilter === 'Profil payé / Client' && rowUi !== 'profil_paye_client') return false;
        if (suiviPaiementFilter === 'Paiement partiel' && rowUi !== 'paiement_partiel') return false;
        if (suiviPaiementFilter === 'Payé' && rowUi !== 'paye') return false;
        if (suiviPaiementFilter === 'Confirmé' && row.statut !== 'Confirmée') return false;
        if (suiviPaiementFilter === 'Facturation annulée' && rowUi !== 'facturation_annulee' && row.statut !== 'Facturation annulée') return false;
      }

      if (suiviDateFrom || suiviDateTo) {
        const parts = row.date.split('/');
        if (parts.length === 3) {
          const isoDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
          if (suiviDateFrom && isoDate < suiviDateFrom) return false;
          if (suiviDateTo && isoDate > suiviDateTo) return false;
        }
      }

      if (suiviSearch.trim()) {
        const needle = suiviSearch.toLowerCase();
        const haystack = `${row.missionNo} ${row.client} ${row.ville} ${row.profil} ${row.service}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });
  }, [suiviBaseRows, suiviDateFrom, suiviDateTo, suiviPaiementFilter, suiviSearch, suiviSegmentFilter]);

  const agenceNonPayeByProfile = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of facturationData) {
      if (row.statut === 'En attente') continue;

      // Si le règlement interne est déjà Réglé ou que la part agence a été reversée :
      // Exclure immédiatement : ce n'est plus "Agence non payée"
      if (row.reglementInterne === 'Réglé' || row.partAgenceReversee === true) continue;

      const isVirEsp = row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce';
      const isDebit = row.statutPaiementUi === 'profil_paye_client' ||
        row.statutPaiementUi === 'Profil payé / Client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Profil') ||
        (!row.statutPaiementUi && row.encaissePar === 'Profil') ||
        (isVirEsp && (Number(row.montantProfilDoitAgence || 0) > 0 || Number(row.especesRecuperees || 0) > 0)) ||
        (Number(row.montantProfilDoitAgence || 0) > 0) ||
        (Boolean(row.hasSupplementHeures) && (row.supplementEncaissePar === 'femme_de_menage' || Boolean(row.supplementHeuresRecupereEspeces)) && Number(row.supplementHeuresMontant || 0) > 0) ||
        getPartAgenceDueFromProfil(row) >= 0.01;
      if (!isDebit) continue;

      const totalDue = getPartAgenceDueFromProfil(row);
      if (totalDue <= 0.009) continue;

      if (row.parts_repartition && row.parts_repartition.length > 0) {
        // Seul le délégué doit sa part à l'agence, pas de répartition entre tous les profils
        const delegatePart = row.parts_repartition.find((p: any) => p.is_delegate) || row.parts_repartition[0];
        if (delegatePart) {
          const isPaid = Boolean(delegatePart.part_agence_reversee || row.partAgenceReversee || row.reglementInterne === 'Réglé');
          if (!isPaid) {
            const profileId = Number(delegatePart.profile_id);
            const pName = profileAccountsData.find(a => a.id === profileId)?.name || delegatePart.profile_name || row.profil;
            if (pName && pName.trim() !== '—' && pName !== 'Profil inconnu' && pName !== 'Non assigné') {
              map.set(pName, (map.get(pName) || 0) + totalDue);
            }
          }
        }
      } else {
        const pName = (row.profil || '').trim();
        if (pName && pName !== '—' && pName !== 'Profil inconnu' && pName !== 'Non assigné') {
          map.set(pName, (map.get(pName) || 0) + totalDue);
        }
      }
    }
    return Array.from(map.entries())
      .filter(([name]) => name && name.trim() !== '—' && name !== 'Profil inconnu' && name !== 'Non assigné')
      .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
      .filter((item) => item.amount >= 0.01)
      .sort((a, b) => b.amount - a.amount);
  }, [facturationData, profileAccountsData]);

  const profilNonPayeByProfile = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of facturationData) {
      if (row.statut === 'En attente') continue;

      // Si le règlement interne est déjà Réglé ou que la part profil a été versée :
      // Exclure immédiatement : ce n'est plus "Profil non payé"
      if (row.reglementInterne === 'Réglé' || row.partProfilVersee === true) continue;

      const isCredit = row.statutPaiementUi === 'agence_payee_client' ||
        row.statutPaiementUi === 'Agence payée / Client' ||
        row.statutPaiementUi === 'commercial_paye_client' ||
        row.statutPaiementUi === 'Commercial payé / client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Agence') ||
        (row.statutPaiementUi === 'facturation_annulee' && row.profilSeraPaye) ||
        (row.statutPaiementUi === 'Facturation annulée' && row.profilSeraPaye) ||
        (row.statut === 'Facturation annulée' && row.profilSeraPaye) ||
        (row.statut === 'Intervention annulée' && row.profilSeraPaye) ||
        row.statutPaiementUi === 'intervention_gratuite' ||
        row.statut === 'Intervention gratuite' ||
        (!row.statutPaiementUi && row.encaissePar === 'Agence') ||
        ((row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce') && Number(row.montantAgenceDoitProfil || 0) > 0);
      if (!isCredit) continue;

      const totalDue = getPartProfilDueFromAgence(row);
      if (totalDue <= 0.009) continue;

      let partsRep = row.parts_repartition;
      if ((!partsRep || partsRep.length === 0) && row.originalDemande?.profils_envoyes && row.originalDemande.profils_envoyes.length > 0) {
        const count = row.originalDemande.profils_envoyes.length;
        const defaultAmount = totalDue / count;
        partsRep = row.originalDemande.profils_envoyes.map((p: any, idx: number) => ({
          profile_id: p.id,
          profile_name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
          amount: defaultAmount,
          is_delegate: idx === 0,
        }));
      }

      if (partsRep && partsRep.length > 0) {
        const totalPartsAmount = partsRep.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
        for (const part of partsRep) {
          const isPaid = Boolean(part.part_profil_versee || row.partProfilVersee || row.reglementInterne === 'Réglé');
          if (isPaid) continue;

          const pId = Number(part.profile_id);
          const pName = profileAccountsData.find(a => a.id === pId)?.name || part.profile_name || row.profil;
          if (!pName || pName.trim() === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;

          let portion = totalPartsAmount > 0 ? Number(part.amount || 0) : (totalDue / partsRep.length);
          const isGratuit = row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';
          const isAnnule = !isGratuit && (row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'facturation_annulee');
          if (isAnnule) {
            const ratio = portion / (totalPartsAmount || 1);
            portion = Number(row.montantProfilAnnulation || 0) * ratio;
          }
          if (portion >= 0.01) {
            map.set(pName, (map.get(pName) || 0) + portion);
          }
        }
      } else {
        const pName = (row.profil || '').trim();
        if (pName && pName !== '—' && pName !== 'Profil inconnu' && pName !== 'Non assigné') {
          map.set(pName, (map.get(pName) || 0) + totalDue);
        }
      }
    }
    return Array.from(map.entries())
      .filter(([name]) => name && name.trim() !== '—' && name !== 'Profil inconnu' && name !== 'Non assigné')
      .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
      .filter((item) => item.amount >= 0.01)
      .sort((a, b) => b.amount - a.amount);
  }, [facturationData, profileAccountsData]);

  const agenceNonPayeAmount = useMemo(
    () => agenceNonPayeByProfile.reduce((sum, item) => sum + item.amount, 0),
    [agenceNonPayeByProfile]
  );

  const profilNonPayeAmount = useMemo(
    () => profilNonPayeByProfile.reduce((sum, item) => sum + item.amount, 0),
    [profilNonPayeByProfile]
  );

  const profileBalances = useMemo<ProfileBalance[]>(
    () =>
      profileAccountsData
        .filter((profile) => activeProfilIds.has(profile.id) && profile.name && profile.name.trim() !== '—' && profile.name !== 'Profil inconnu' && profile.name !== 'Non assigné')
        .map((profile) => {
          const profilDoitAgence = Math.max(0, profile.totalDueToAgence - profile.recuDuProfil);
          const agenceDoitProfil = Math.max(0, profile.totalDueToProfile - profile.verseAuProfil);
          return {
            ...profile,
            profilDoitAgence,
            agenceDoitProfil,
            solde: agenceDoitProfil - profilDoitAgence,
          };
        })
        .filter((profile) =>
          `${profile.name} ${profile.city}`.toLowerCase().includes(searchProfiles.toLowerCase())
        ),
    [profileAccountsData, searchProfiles, activeProfilIds]
  );

  const availableManualServices = useMemo(
    () => servicesBySegment[manualSegment],
    [manualSegment]
  );

  const selectedProfileMissions = useMemo(
    () =>
      selectedProfileAccount
        ? facturationData.filter((row) =>
          row.profilId
            ? row.profilId === selectedProfileAccount.id
            : row.profil === selectedProfileAccount.name
        )
        : [],
    [selectedProfileAccount, facturationData]
  );

  const suiviRecap = useMemo(() => {
    const totalFacture = filteredSuiviRows.length;
    const activeRows = filteredSuiviRows.filter((row) => 
      row.statut !== 'Facturation annulée' && 
      row.statut !== 'Intervention annulée' && 
      row.statut !== 'Intervention gratuite' && 
      row.statutPaiementUi !== 'facturation_annulee' && 
      row.statutPaiementUi !== 'intervention_gratuite'
    );
    const cancelledRows = filteredSuiviRows.filter((row) => 
      row.statut === 'Facturation annulée' || 
      row.statut === 'Intervention annulée' || 
      row.statut === 'Intervention gratuite' || 
      row.statutPaiementUi === 'facturation_annulee' || 
      row.statutPaiementUi === 'intervention_gratuite'
    );

    const subCancellations = cancelledRows.filter(row => {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      return isSub && (row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée');
    });
    const totalSubCancellationsCA = subCancellations.reduce((sum, row) => sum + (row.subscriptionInterventionCA || 0), 0);

    const isCaoConfirmed = (row: FacturationRow): boolean => {
      const val = row.cao ?? row.originalDemande?.cao ?? (row.originalMission as any)?.demande_detail?.cao;
      return val === true || val === 1 || String(val).toLowerCase() === 'oui' || String(val).toLowerCase() === 'true';
    };

    const isClientPaidStatus = (statutUi?: string): boolean => {
      if (!statutUi) return false;
      return ['paye', 'integral', 'effectue', 'profil_paye_client', 'Profil payé / Client', 'agence_payee_client', 'Agence payée / Client', 'commercial_paye_client', 'Commercial payé / client'].includes(statutUi);
    };

    const isCountedInCA = (row: FacturationRow) => {
      const isPaid = row.paiement !== 'non_paye' || isClientPaidStatus(row.statutPaiementUi);
      const isCao = isCaoConfirmed(row);
      return (isPaid || isCao) && !row.isSubscriptionSecondary;
    };

    const getRowCA = (row: FacturationRow) => {
      if ((row.frequency === 'abonnement' || row.parentDemandeId) && row.isSubscriptionPrimary) {
        return row.montant;
      }
      if (isCaoConfirmed(row) || isClientPaidStatus(row.statutPaiementUi) || row.paiement === 'paye') {
        return row.montant;
      }
      return (row.montantPaye && row.montantPaye > 0) ? row.montantPaye : (row.paiement !== 'non_paye' ? row.montant : 0);
    };

    const chiffreAffaires = Math.max(0, activeRows
      .filter(isCountedInCA)
      .reduce((sum, row) => sum + getRowCA(row), 0) - totalSubCancellationsCA);

    const commissionBrute = activeRows.reduce((sum, row) => sum + getCommissionAgenceEncaissee(row, true), 0);
    const pertes = cancelledRows.reduce((sum, row) => {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      if (isSub) {
        const interventionCA = row.subscriptionInterventionCA || 0;
        const profilePart = Number(row.montantProfilAnnulation || row.partProfil || 0);
        return sum + interventionCA + (row.profilSeraPaye ? profilePart : 0);
      }
      const loss = Number(row.montantProfilAnnulation || 0);
      return sum + (row.profilSeraPaye ? loss : 0);
    }, 0);
    const commissionAgence = commissionBrute - pertes;

    return { totalFacture, chiffreAffaires, commissionAgence };
  }, [filteredSuiviRows]);

  const missionsEnCours = useMemo(() => {
    const getPaymentUiValueLocal = (statutPaiement: string, facturationAnnulee: boolean, fallback?: string): string => {
      const options = [
        { value: 'non_confirme', apiValue: 'non_confirme', label: 'Non confirmé' },
        { value: 'paiement_en_attente', apiValue: 'paiement_en_attente', label: 'Paiement en attente' },
        { value: 'agence_payee_client', apiValue: 'agence_payee_client', label: 'Agence payée / Client' },
        { value: 'profil_paye_client', apiValue: 'profil_paye_client', label: 'Profil payé / Client' },
        { value: 'commercial_paye_client', apiValue: 'commercial_paye_client', label: 'Commercial payé / client' },
        { value: 'paiement_partiel', apiValue: 'partiel', label: 'Paiement partiel' },
        { value: 'paye', apiValue: 'integral', label: 'Payé' },
        { value: 'facturation_annulee', apiValue: 'non_paye', label: 'Facturation annulée' },
      ];
      if (fallback && options.some((option) => option.value === fallback)) return fallback;
      if (facturationAnnulee) return 'facturation_annulee';
      if (statutPaiement === 'integral') return 'paye';
      if (statutPaiement === 'acompte') return 'paiement_en_attente';
      if (statutPaiement === 'partiel') return 'paiement_partiel';
      return 'non_confirme';
    };

    return periodFilteredRows.filter(row => {
      if (!row.originalDemande) return false;
      const d = row.originalDemande;
      if (d.statut === 'en_attente') return false;

      const facturation = d.formulaire_data?.facturation || {};
      const statutUi = facturation.statut_paiement_ui || getPaymentUiValueLocal(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));

      // Une mission est en cours si le statut de paiement n'est pas "payé" (c-à-d 'paye', 'integral' ou 'effectue')
      const isPaye = statutUi === 'paye';
      return !isPaye;
    });
  }, [periodFilteredRows]);

  const globalSegmentStats = useMemo(() => {
    const particulier = missionsEnCours.filter((row) => row.segment === 'Particulier').length;
    const entreprise = missionsEnCours.filter((row) => row.segment === 'Entreprise').length;
    const total = particulier + entreprise;
    const particulierRatio = total > 0 ? (particulier / total) * 100 : 0;
    const entrepriseRatio = total > 0 ? (entreprise / total) * 100 : 0;
    return { particulier, entreprise, total, particulierRatio, entrepriseRatio };
  }, [missionsEnCours]);

  const globalKpis = useMemo(() => {
    const activeRows = periodFilteredRows.filter((row) => 
      row.statut !== 'Facturation annulée' && 
      row.statut !== 'Intervention annulée' && 
      row.statut !== 'Intervention gratuite' && 
      row.statutPaiementUi !== 'facturation_annulee' && 
      row.statutPaiementUi !== 'intervention_gratuite'
    );
    const cancelledRows = periodFilteredRows.filter((row) => 
      row.statut === 'Facturation annulée' || 
      row.statut === 'Intervention annulée' || 
      row.statut === 'Intervention gratuite' || 
      row.statutPaiementUi === 'facturation_annulee' || 
      row.statutPaiementUi === 'intervention_gratuite'
    );

    const missions = missionsEnCours.length;

    const subCancellations = cancelledRows.filter(row => {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      return isSub && (row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée');
    });
    const totalSubCancellationsCA = subCancellations.reduce((sum, row) => sum + (row.subscriptionInterventionCA || 0), 0);

    const isCaoConfirmed = (row: FacturationRow): boolean => {
      const val = row.cao ?? row.originalDemande?.cao ?? (row.originalMission as any)?.demande_detail?.cao;
      return val === true || val === 1 || String(val).toLowerCase() === 'oui' || String(val).toLowerCase() === 'true';
    };

    const isClientPaidStatus = (statutUi?: string): boolean => {
      if (!statutUi) return false;
      return ['paye', 'integral', 'effectue', 'profil_paye_client', 'Profil payé / Client', 'agence_payee_client', 'Agence payée / Client', 'commercial_paye_client', 'Commercial payé / client'].includes(statutUi);
    };

    const isCountedInCA = (row: FacturationRow) => {
      const isPaid = row.paiement !== 'non_paye' || isClientPaidStatus(row.statutPaiementUi);
      const isCao = isCaoConfirmed(row);
      return (isPaid || isCao) && !row.isSubscriptionSecondary;
    };

    const getRowCA = (row: FacturationRow) => {
      if ((row.frequency === 'abonnement' || row.parentDemandeId) && row.isSubscriptionPrimary) {
        return row.montant;
      }
      if (isCaoConfirmed(row) || isClientPaidStatus(row.statutPaiementUi) || row.paiement === 'paye') {
        return row.montant;
      }
      return (row.montantPaye && row.montantPaye > 0) ? row.montantPaye : (row.paiement !== 'non_paye' ? row.montant : 0);
    };

    const chiffreAffaires = Math.max(0, activeRows
      .filter(isCountedInCA)
      .reduce((sum, row) => sum + getRowCA(row), 0) - totalSubCancellationsCA);

    const unfilteredActiveRows = facturationData.filter((row) => 
      row.statut !== 'Facturation annulée' && 
      row.statut !== 'Intervention annulée' && 
      row.statut !== 'Intervention gratuite' && 
      row.statutPaiementUi !== 'facturation_annulee' && 
      row.statutPaiementUi !== 'intervention_gratuite'
    );

    const unfilteredCancelledRows = facturationData.filter((row) => 
      row.statut === 'Facturation annulée' || 
      row.statut === 'Intervention annulée' || 
      row.statut === 'Intervention gratuite' || 
      row.statutPaiementUi === 'facturation_annulee' || 
      row.statutPaiementUi === 'intervention_gratuite'
    );

    const unfilteredSubCancellations = unfilteredCancelledRows.filter(row => {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      return isSub && (row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée');
    });
    const totalUnfilteredSubCancellationsCA = unfilteredSubCancellations.reduce((sum, row) => sum + (row.subscriptionInterventionCA || 0), 0);

    const chiffreAffairesTotal = Math.max(0, unfilteredActiveRows
      .filter(isCountedInCA)
      .reduce((sum, row) => sum + getRowCA(row), 0) - totalUnfilteredSubCancellationsCA);

    // Commission brute (hors annulations)
    const commissionBrute = activeRows.reduce((sum, row) => sum + getCommissionAgenceEncaissee(row, true), 0);

    // Perte = total payé au profil pour les facturations annulées + subscription intervention CA and profile part
    const losses = cancelledRows.reduce((sum, row) => {
      const isSub = row.frequency === 'abonnement' || row.originalDemande?.frequency === 'abonnement' || row.parentDemandeId;
      if (isSub) {
        const interventionCA = row.subscriptionInterventionCA || 0;
        const profilePart = Number(row.montantProfilAnnulation || row.partProfil || 0);
        return sum + interventionCA + (row.profilSeraPaye ? profilePart : 0);
      }
      const loss = Number(row.montantProfilAnnulation || 0);
      return sum + (row.profilSeraPaye ? loss : 0);
    }, 0);

    // Commission nette = brute - pertes
    const commissionAgence = commissionBrute - losses;

    return { missions, chiffreAffaires, chiffreAffairesTotal, commissionAgence, facturationAnnulee: losses };
  }, [periodFilteredRows, missionsEnCours, facturationData]);

  const debitRows = useMemo(
    () => facturationData.filter((row) => {
      if (!isFinanceRowVisible(row)) return false;
      if (row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite') return false;

      const isCanceled =
        row.statut === 'Facturation annulée' ||
        row.statut === 'Intervention annulée' ||
        row.statutPaiementUi === 'facturation_annulee';

      if (isCanceled) {
        return row.encaissePar === 'Profil';
      }

      const hasSupplementFdmCash = Boolean(row.hasSupplementHeures) &&
        (row.supplementEncaissePar === 'femme_de_menage' || Boolean(row.supplementHeuresRecupereEspeces)) &&
        Number(row.supplementHeuresMontant || 0) > 0;

      const isDebit =
        row.statutPaiementUi === 'profil_paye_client' ||
        row.statutPaiementUi === 'Profil payé / Client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Profil') ||
        (!row.statutPaiementUi && row.encaissePar === 'Profil') ||
        ((row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce') && (Number(row.montantProfilDoitAgence || 0) > 0 || Number(row.especesRecuperees || 0) > 0)) ||
        Number(row.montantProfilDoitAgence || 0) > 0 ||
        hasSupplementFdmCash ||
        getPartAgenceDueFromProfil(row) >= 0.01;

      return isDebit;
    }),
    [facturationData]
  );

  const filteredDebitRows = useMemo(() => {
    return debitRows.filter((row) => {
      const rowDate = parseFrenchDate(row.date);
      if (!rowDate) return false;
      const isoDate = getISODateLocal(rowDate);

      if (debitDateFrom && isoDate < debitDateFrom) return false;
      if (debitDateTo && isoDate > debitDateTo) return false;

      if (debitSegmentFilter !== 'Tous les segments' && row.segment !== debitSegmentFilter) return false;

      if (debitPaymentFilter === 'Non payé' && row.reglementInterne === 'Réglé') return false;
      if (debitPaymentFilter === 'Payé' && row.reglementInterne !== 'Réglé') return false;


      if (debitSearch.trim()) {
        const needle = debitSearch.toLowerCase();
        const haystack = `${row.client} ${row.profil} ${row.ville}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });
  }, [debitDateFrom, debitDateTo, debitPaymentFilter, debitRows, debitSearch, debitSegmentFilter]);

  const creditRows = useMemo(
    () => facturationData.filter((row) =>
      isFinanceRowVisible(row) &&
      row.reglementInterne !== 'Réglé' &&
      (row.statutPaiementUi === 'agence_payee_client' ||
        row.statutPaiementUi === 'Agence payée / Client' ||
        row.statutPaiementUi === 'commercial_paye_client' ||
        row.statutPaiementUi === 'Commercial payé / client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Agence') ||
        row.statutPaiementUi === 'intervention_gratuite' ||
        row.statut === 'Intervention gratuite' ||
        (!row.statutPaiementUi && row.encaissePar === 'Agence') ||
        ((row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce') && Number(row.montantAgenceDoitProfil || 0) > 0) ||
        (
          (row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'facturation_annulee') &&
          row.profilSeraPaye &&
          row.encaissePar === 'Agence'
        ))
    ),
    [facturationData]
  );

  const filteredCreditRows = useMemo(() => {
    return creditRows.filter((row) => {
      const rowDate = parseFrenchDate(row.date);
      if (!rowDate) return false;
      const isoDate = getISODateLocal(rowDate);

      if (creditDateFrom && isoDate < creditDateFrom) return false;
      if (creditDateTo && isoDate > creditDateTo) return false;

      if (creditSegmentFilter !== 'Tous les segments' && row.segment !== creditSegmentFilter) return false;

      if (creditPaymentFilter === 'Non payé' && creditPaymentLabel(row) === 'Payé') return false;
      if (creditPaymentFilter === 'Payé' && creditPaymentLabel(row) !== 'Payé') return false;


      if (creditSearch.trim()) {
        const needle = creditSearch.toLowerCase();
        const haystack = `${row.client} ${row.profil} ${row.ville}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });
  }, [creditDateFrom, creditDateTo, creditPaymentFilter, creditRows, creditSearch, creditSegmentFilter]);



  const expandedDebitRows = useMemo(() => {
    const result: any[] = [];
    for (const row of filteredDebitRows) {
      if (row.parts_repartition && row.parts_repartition.length > 0) {
        const totalDue = getPartAgenceDueFromProfil(row);
        for (const part of row.parts_repartition) {
          const isPaid = Boolean(part.part_agence_reversee || row.partAgenceReversee || row.reglementInterne === 'Réglé');

          if (debitPaymentFilter === 'Non payé' && isPaid) continue;
          if (debitPaymentFilter === 'Payé' && !isPaid) continue;

          const isDelegate = part === (row.parts_repartition.find((p: any) => p.is_delegate) || row.parts_repartition[0]);
          if (!isDelegate) continue;

          const pId = Number(part.profile_id);
          const pName = profileAccountsData.find(a => a.id === pId)?.name || part.profile_name || row.profil;
          if (!pName || pName.trim() === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;

          const portion = totalDue;

          if (portion < 0.01) continue;

          result.push({
            ...row,
            profilId: pId,
            profil: pName,
            _partAgenceDue: portion,
            _partAgenceReversee: isPaid,
            _uniqueKey: `${row.missionNo}-${pId}`
          });
        }
      } else {
        const pName = (row.profil || '').trim();
        if (!pName || pName === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;

        const isPaid = Boolean(row.partAgenceReversee || row.reglementInterne === 'Réglé');
        if (debitPaymentFilter === 'Non payé' && isPaid) continue;
        if (debitPaymentFilter === 'Payé' && !isPaid) continue;

        const partAgenceDue = getPartAgenceDueFromProfil(row);
        if (partAgenceDue >= 0.01) {
          result.push({
            ...row,
            _partAgenceDue: partAgenceDue,
            _partAgenceReversee: isPaid,
            _uniqueKey: row.missionNo
          });
        }
      }
    }
    return result;
  }, [filteredDebitRows, profileAccountsData, debitPaymentFilter]);

  const debitTotal = useMemo(
    () => expandedDebitRows.reduce((sum, row) => sum + (row._partAgenceDue || 0), 0),
    [expandedDebitRows]
  );

  const debitProfilesCount = useMemo(
    () => new Set(expandedDebitRows.map((row) => row.profilId || row.profil)).size,
    [expandedDebitRows]
  );



  const expandedCreditRows = useMemo(() => {
    const result: any[] = [];
    for (const row of filteredCreditRows) {
      let partsRep = row.parts_repartition;
      if ((!partsRep || partsRep.length === 0) && row.originalDemande?.profils_envoyes && row.originalDemande.profils_envoyes.length > 0) {
        const count = row.originalDemande.profils_envoyes.length;
        const totalProfilsAmount = getPartProfilDueFromAgence(row);
        const defaultAmount = totalProfilsAmount / count;
        partsRep = row.originalDemande.profils_envoyes.map((p: any, idx: number) => ({
          profile_id: p.id,
          profile_name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
          amount: defaultAmount,
          is_delegate: idx === 0,
        }));
      }

      if (partsRep && partsRep.length > 0) {
        for (const part of partsRep) {
          const isPaid = Boolean(part.part_profil_versee || row.partProfilVersee || row.reglementInterne === 'Réglé');
          if (creditPaymentFilter === 'Non payé' && isPaid) continue;
          if (creditPaymentFilter === 'Payé' && !isPaid) continue;

          const pId = Number(part.profile_id);
          const pName = profileAccountsData.find(a => a.id === pId)?.name || part.profile_name || row.profil;
          if (!pName || pName.trim() === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;

          let portion = Number(part.amount || 0);
          const isGratuit = row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';
          const isAnnule = !isGratuit && (row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'facturation_annulee');
          if (isAnnule) {
            const totalProfilsAmount = partsRep.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) || 1;
            const ratio = portion / totalProfilsAmount;
            portion = Number(row.montantProfilAnnulation || 0) * ratio;
          }

          if (portion < 0.01) continue;

          result.push({
            ...row,
            profilId: pId,
            profil: pName,
            _partProfilDue: portion,
            _partProfilVersee: isPaid,
            _uniqueKey: `${row.missionNo}-${pId}`
          });
        }
      } else {
        const pName = (row.profil || '').trim();
        if (!pName || pName === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;

        const partProfilDue = getPartProfilDueFromAgence(row);
        if (partProfilDue >= 0.01) {
          result.push({
            ...row,
            _partProfilDue: partProfilDue,
            _uniqueKey: row.missionNo
          });
        }
      }
    }
    return result;
  }, [filteredCreditRows, profileAccountsData, creditPaymentFilter]);

  const creditTotal = useMemo(
    () => expandedCreditRows.reduce((sum, row) => sum + (row._partProfilDue || 0), 0),
    [expandedCreditRows]
  );




  const expandedGlobalTableRows = useMemo(() => {
    const result: any[] = [];
    const addedCommissionMissions = new Set<string>();

    for (const row of globalTableRows) {
      const hasFdmSuppCash = Boolean(row.hasSupplementHeures) &&
        (row.supplementEncaissePar === 'femme_de_menage' || Boolean(row.supplementHeuresRecupereEspeces)) &&
        Number(row.supplementHeuresMontant || 0) > 0;

      const isVirEsp = row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce';
      const isDebit =
        row.statutPaiementUi === 'profil_paye_client' ||
        row.statutPaiementUi === 'Profil payé / Client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Profil') ||
        (!row.statutPaiementUi && row.encaissePar === 'Profil') ||
        (isVirEsp && (Number(row.montantProfilDoitAgence || 0) > 0 || Number(row.especesRecuperees || 0) > 0)) ||
        (Number(row.montantProfilDoitAgence || 0) > 0) ||
        hasFdmSuppCash ||
        getPartAgenceDueFromProfil(row) >= 0.01;

      const isCredit =
        row.statutPaiementUi === 'agence_payee_client' ||
        row.statutPaiementUi === 'Agence payée / Client' ||
        row.statutPaiementUi === 'commercial_paye_client' ||
        row.statutPaiementUi === 'Commercial payé / client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Agence') ||
        (Number(row.montantAgenceDoitProfil || 0) > 0) ||
        (row.statutPaiementUi === 'facturation_annulee' && row.profilSeraPaye) ||
        (row.statutPaiementUi === 'Facturation annulée' && row.profilSeraPaye) ||
        (row.statut === 'Facturation annulée' && row.profilSeraPaye) ||
        row.statutPaiementUi === 'intervention_gratuite' ||
        row.statut === 'Intervention gratuite' ||
        (!row.statutPaiementUi && row.encaissePar === 'Agence');

      if (row.parts_repartition && row.parts_repartition.length > 0) {
        if (isDebit) {
          const totalDue = getPartAgenceDueFromProfil(row);
          for (let i = 0; i < row.parts_repartition.length; i++) {
            const part = row.parts_repartition[i];
            const isDelegate = part === (row.parts_repartition.find((p: any) => p.is_delegate) || row.parts_repartition[0]);
            if (!isDelegate) continue;

            const isPaid = Boolean(part.part_agence_reversee || row.partAgenceReversee || row.reglementInterne === 'Réglé');
            if (isPaid) continue;

            const pId = Number(part.profile_id);
            const pName = (profileAccountsData.find(a => a.id === pId)?.name || part.profile_name || row.profil || '').trim();
            if (!pName || pName === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;
            const portion = totalDue;

            if (portion < 0.01) continue;

            const showCommission = !addedCommissionMissions.has(row.missionNo);
            if (showCommission) {
              addedCommissionMissions.add(row.missionNo);
            }

            result.push({
              ...row,
              profilId: pId,
              profil: pName,
              _partAgenceDue: portion,
              _partProfilDue: null,
              _commission: showCommission ? getCommissionAgenceEncaissee(row) : null,
              _uniqueKey: `${row.missionNo}-${pId}-debit`,
              _isDebit: true,
              _isCredit: false
            });
          }
        }
        if (isCredit) {
          const totalDue = getPartProfilDueFromAgence(row);
          const totalPartsAmount = row.parts_repartition.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
          for (let i = 0; i < row.parts_repartition.length; i++) {
            const part = row.parts_repartition[i];
            const isPaid = Boolean(part.part_profil_versee || row.partProfilVersee || row.reglementInterne === 'Réglé');
            if (isPaid) continue;

            const pId = Number(part.profile_id);
            const pName = (profileAccountsData.find(a => a.id === pId)?.name || part.profile_name || row.profil || '').trim();
            if (!pName || pName === '—' || pName === 'Profil inconnu' || pName === 'Non assigné') continue;
            const portion = totalPartsAmount > 0 ? Number(part.amount || 0) : (totalDue / row.parts_repartition.length);

            if (portion < 0.01) continue;

            const showCommission = !addedCommissionMissions.has(row.missionNo);
            if (showCommission) {
              addedCommissionMissions.add(row.missionNo);
            }

            result.push({
              ...row,
              profilId: pId,
              profil: pName,
              _partAgenceDue: null,
              _partProfilDue: portion,
              _commission: showCommission ? getCommissionAgenceEncaissee(row) : null,
              _uniqueKey: `${row.missionNo}-${pId}-credit`,
              _isDebit: false,
              _isCredit: true
            });
          }
        }
      } else {
        if (isDebit) {
          const isPaid = row.partAgenceReversee || row.reglementInterne === 'Réglé';
          if (!isPaid) {
            const pName = (row.profil || '').trim();
            if (pName && pName !== '—' && pName !== 'Profil inconnu' && pName !== 'Non assigné') {
              const partAgenceDue = getPartAgenceDueFromProfil(row);
              if ((partAgenceDue || 0) >= 0.01) {
                const showCommission = !addedCommissionMissions.has(row.missionNo);
                if (showCommission) {
                  addedCommissionMissions.add(row.missionNo);
                }
                result.push({
                  ...row,
                  profil: pName,
                  _partAgenceDue: partAgenceDue,
                  _partProfilDue: null,
                  _commission: showCommission ? getCommissionAgenceEncaissee(row) : null,
                  _uniqueKey: `${row.missionNo}-debit`,
                  _isDebit: true,
                  _isCredit: false
                });
              }
            }
          }
        }
        if (isCredit) {
          const isPaid = row.partProfilVersee || row.reglementInterne === 'Réglé';
          if (!isPaid) {
            const pName = (row.profil || '').trim();
            if (pName && pName !== '—' && pName !== 'Profil inconnu' && pName !== 'Non assigné') {
              const partProfilDue = getPartProfilDueFromAgence(row);
              if ((partProfilDue || 0) >= 0.01) {
                const showCommission = !addedCommissionMissions.has(row.missionNo);
                if (showCommission) {
                  addedCommissionMissions.add(row.missionNo);
                }
                result.push({
                  ...row,
                  profil: pName,
                  _partAgenceDue: null,
                  _partProfilDue: partProfilDue,
                  _commission: showCommission ? getCommissionAgenceEncaissee(row) : null,
                  _uniqueKey: `${row.missionNo}-credit`,
                  _isDebit: false,
                  _isCredit: true
                });
              }
            }
          }
        }
      }
    }
    return result;
  }, [globalTableRows, profileAccountsData]);

  const globalTableTotals = useMemo(() => {
    return expandedGlobalTableRows.reduce(
      (acc, row) => {
        if (row._isDebit) acc.debit += (row._partAgenceDue || 0);
        if (row._isCredit) acc.credit += (row._partProfilDue || 0);
        if (row._commission !== null) acc.commission += row._commission;
        return acc;
      },
      { debit: 0, credit: 0, commission: 0 }
    );
  }, [expandedGlobalTableRows]);

  const goToClientDetails = useCallback((clientId?: number) => {
    if (!clientId) return;
    navigate(`/clients/${encodeId(clientId)}`);
  }, [navigate]);

  const goToProfilDetails = useCallback((profilId?: number) => {
    if (!profilId) return;
    navigate(`/profils/${encodeId(profilId)}`);
  }, [navigate]);

  const closeMissionModal = () => {
    setShowNewMissionModal(false);
    setIsSourceOpen(false);
    setIsEncaissementOpen(false);
  };

  const openMissionDetails = (mission: FacturationRow) => {
    setSelectedMission(mission);
    setMissionDetailTab('infos');
  };

  const closeMissionDetails = () => {
    if (invoicePreview?.url) {
      URL.revokeObjectURL(invoicePreview.url);
    }
    setShowInvoicePreviewPopup(false);
    setInvoicePreview(null);
    setSelectedMission(null);
  };

  const openProfileAccountDetails = (profile: ProfileBalance) => {
    setSelectedProfileAccount(profile);
  };

  const closeProfileAccountDetails = () => {
    setSelectedProfileAccount(null);
  };

  const openMissionEditModal = (mission?: FacturationRow) => {
    const target = mission || selectedMission;
    if (!target) return;

    if (mission) setSelectedMission(mission);

    const mappedStatutPaiement = target.statutPaiementUi
      ? getPaymentUiLabel(target.statutPaiementUi)
      : target.paiement === 'paye'
        ? 'Payé'
        : target.paiement === 'partiellement_paye'
          ? 'Paiement partiel'
          : 'Non confirmé';

    // Commission auto-calculée : (partAgence / montant TTC) * 100, 0 si facturation annulée ou gratuite
    const autoCommission = target.statut === 'Facturation annulée' || target.statut === 'Intervention gratuite' || target.montant === 0
      ? '0'
      : String(Math.round((target.partAgence / target.montant) * 100));

    const isProfilPayeClient = target.statutPaiementUi === 'profil_paye_client';
    const isAgencePayeeClient = target.statutPaiementUi === 'agence_payee_client';
    const isPayeAndProfilEncaisse = ['paye', 'integral', 'effectue'].includes(target.statutPaiementUi || '') && target.encaissePar === 'Profil';
    const isPayeAndAgenceEncaisse = ['paye', 'integral', 'effectue'].includes(target.statutPaiementUi || '') && target.encaissePar === 'Agence';
    const isPayeStatus = ['paye', 'integral', 'effectue', 'Payé'].includes(target.statutPaiementUi || '') || target.paiement === 'paye';

    const isProfilPaidTarget = isProfilPayeClient || isPayeAndProfilEncaisse || isPayeStatus || target.partProfilVersee;
    const isAgencePaidTarget = isAgencePayeeClient || isPayeAndAgenceEncaisse || isPayeStatus || target.partAgenceReversee;

    const initialPartProfilVersee = isProfilPaidTarget ? 'Oui' : 'Non';
    const initialPartAgenceReversee = isAgencePaidTarget ? 'Oui' : 'Non';

    // Get a common date from whatever is filled
    const sharedDateVal = target.dateVersementProfil || target.dateRemiseAgence || target.datePaiement || getISODateLocal(new Date());

    const initialDateVersementProfil = formatDateISO(
      isProfilPaidTarget ? sharedDateVal : target.dateVersementProfil
    );
    const initialDateRemiseAgence = formatDateISO(
      isAgencePaidTarget ? sharedDateVal : target.dateRemiseAgence
    );

    let initialParts = target.parts_repartition;
    if ((!initialParts || initialParts.length === 0) && target.originalDemande?.profils_envoyes && target.originalDemande.profils_envoyes.length > 0) {
      const count = target.originalDemande.profils_envoyes.length;
      const defaultAmount = (target.montant - target.partAgence) / count;
      initialParts = target.originalDemande.profils_envoyes.map((p: any, idx: number) => ({
        profile_id: p.id,
        profile_name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
        amount: defaultAmount,
        is_delegate: idx === 0,
      }));
    }

    const mappedParts = (initialParts ? JSON.parse(JSON.stringify(initialParts)) : []).map((p: any, idx: number) => {
      if (!p.profile_name && p.profile_id) {
        const agent = agents.find(a => a.id === Number(p.profile_id));
        if (agent) {
          p.profile_name = agent.full_name || `${agent.first_name} ${agent.last_name}`;
        }
      }
      const isDel = p.is_delegate || ((!initialParts!.some((x: any) => x.is_delegate)) && idx === 0);
      const partSharedDate = p.date_versement_profil || p.date_remise_agence || target.dateVersementProfil || target.dateRemiseAgence || target.datePaiement || getISODateLocal(new Date());

      if (isProfilPayeClient || isPayeAndProfilEncaisse || isPayeStatus) {
        p.part_profil_versee = true;
        p.date_versement_profil = partSharedDate;
      }
      
      if (isDel) {
        if (p.part_agence_amount === undefined || p.part_agence_amount === null || isAgencePayeeClient || isPayeAndAgenceEncaisse || isPayeStatus) {
          p.part_agence_amount = target.partAgence;
        }
        if (isAgencePayeeClient || isPayeAndAgenceEncaisse || isPayeStatus) {
          p.part_agence_reversee = true;
          p.date_remise_agence = partSharedDate;
        }
      }
      return p;
    });

    setMissionEditForm({
      statutMission: target.statut as any,
      commission: autoCommission,
      montantPaye: String(target.montantPaye ?? 0),
      montantEncaisseProfil: target.encaissePar === 'Profil'
        ? String(target.montantPaye ?? target.montant)
        : '0',
      modePaiementReel: target.modePaiementReel ?? 'Choisir',
      datePaiement: formatDateISO(target.datePaiement),
      statutPaiement: mappedStatutPaiement,
      justificatifName: 'Aucun fichier choisi',
      encaissePar: target.encaissePar,
      partProfilVersee: initialPartProfilVersee,
      dateVersementProfil: initialDateVersementProfil,
      partAgenceReversee: initialPartAgenceReversee,
      dateRemiseAgence: initialDateRemiseAgence,
      partAgence: String(target.partAgence ?? 0),
      montantAgenceDoitProfil: String(target.montantAgenceDoitProfil ?? 0),
      commercialName: target.commercialName || '',
      tvaRate: target.tvaActive ? '20' : '0',
      commentaire: target.originalDemande?.note_commercial || '',
      montantHt: target.tvaActive
        ? String(Number((target.montant / 1.2).toFixed(2)))
        : String(target.montant),
      partsRepartition: mappedParts,
    });

    setShowMissionEditModal(true);
  };

  const closeMissionEditModal = () => {
    setShowMissionEditModal(false);
  };

  const updateCreditPaymentStatus = async (row: FacturationRow, nextStatus: 'Payé' | 'Non payé') => {
    const isPaid = nextStatus === 'Payé';
    const todayIso = getISODateLocal(new Date());

    let allPaid = isPaid; // By default if single profile
    let newParts = row.originalDemande?.formulaire_data?.facturation?.parts_repartition;

    if (row.demandeId && row.originalDemande) {
      const originalFormData = row.originalDemande.formulaire_data || {};
      const facturation = originalFormData.facturation || {};
      newParts = facturation.parts_repartition;

      const profilsEnvoyes = row.originalDemande.profils_envoyes;
      if ((!newParts || newParts.length === 0) && profilsEnvoyes && profilsEnvoyes.length > 0) {
        const count = profilsEnvoyes.length;
        const totalProfilsAmount = getPartProfilDueFromAgence(row);
        const defaultAmount = totalProfilsAmount / count;
        newParts = profilsEnvoyes.map((p: any, idx: number) => ({
          profile_id: p.id,
          profile_name: p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
          amount: defaultAmount,
          is_delegate: idx === 0,
          part_profil_versee: Number(p.id) === row.profilId ? isPaid : false,
          date_versement_profil: Number(p.id) === row.profilId && isPaid ? todayIso : null,
        }));
        allPaid = newParts.every((p: any) => p.part_profil_versee);
      } else if (Array.isArray(facturation.parts_repartition) && facturation.parts_repartition.length > 0 && row.profilId) {
        newParts = facturation.parts_repartition.map((p: any) => {
          if (Number(p.profile_id) === row.profilId) {
            return { ...p, part_profil_versee: isPaid, date_versement_profil: isPaid ? todayIso : null };
          }
          return p;
        });
        allPaid = newParts.every((p: any) => p.part_profil_versee);
      }
    }

    const fallbackStatut = getStatutPaiementFromMode(row.originalDemande?.mode_paiement || row.modePaiement);

    if (row.missionId) {
      const originalFormData = row.originalDemande?.formulaire_data || {};
      const facturation = originalFormData.facturation || {};
      const isCancelled = facturation.statut_paiement_ui === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statutPaiementUi === 'facturation_annulee' || facturation.statut_paiement_ui === 'intervention_gratuite' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';

      await updateMission(row.missionId, {
        part_profil_versee: allPaid,
        date_versement_profil: allPaid ? todayIso : null,
        paiement_client_statut: isCancelled ? (facturation.statut_paiement_ui === 'intervention_gratuite' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'intervention_gratuite' : 'facturation_annulee') : (allPaid ? 'paye' : (fallbackStatut || 'agence_payee_client'))
      });
    }

    if (row.demandeId && row.originalDemande) {
      const originalFormData = row.originalDemande.formulaire_data || {};
      const facturation = originalFormData.facturation || {};
      const newDoitProfil = allPaid ? 0 : Number(facturation.montant_agence_doit_profil || row.montantAgenceDoitProfil || 0);

      await updateDemande(row.demandeId, {
        montant_agence_doit_profil: newDoitProfil,
        formulaire_data: {
          ...originalFormData,
          facturation: {
            ...facturation,
            parts_repartition: newParts,
            // Sync règlement interne if all are paid or single
            part_profil_versee: allPaid,
            date_versement_profil: allPaid ? todayIso : null,
            montant_agence_doit_profil: newDoitProfil,
            // Sync statut Dashboard : Keep facturation_annulee or set to paye
            statut_paiement_ui: facturation.statut_paiement_ui === 'facturation_annulee'
              ? 'facturation_annulee'
              : facturation.statut_paiement_ui === 'intervention_gratuite'
                ? 'intervention_gratuite'
                : (allPaid ? 'paye' : (fallbackStatut || 'agence_payee_client')),
          }
        },
        // Sync champ API : integral ou partiel
        statut_paiement: allPaid ? 'integral' : 'partiel',
      });
    }

    await loadFinanceData();
  };

  const updateDebitPaymentStatus = async (row: FacturationRow, nextStatus: 'Payé' | 'Non payé') => {
    const isPaid = nextStatus === 'Payé';
    const todayIso = getISODateLocal(new Date());

    let allPaid = isPaid; // By default if single profile
    let newParts = row.originalDemande?.formulaire_data?.facturation?.parts_repartition;

    if (row.demandeId && row.originalDemande) {
      const originalFormData = row.originalDemande.formulaire_data || {};
      const facturation = originalFormData.facturation || {};

      if (Array.isArray(facturation.parts_repartition) && facturation.parts_repartition.length > 0 && row.profilId) {
        newParts = facturation.parts_repartition.map((p: any) => {
          if (Number(p.profile_id) === row.profilId) {
            const updated: any = { ...p, part_agence_reversee: isPaid, date_remise_agence: isPaid ? todayIso : null };
            if (row.encaissePar === 'Profil') {
              updated.part_profil_versee = true;
              if (!updated.date_versement_profil) {
                updated.date_versement_profil = todayIso;
              }
            }
            return updated;
          }
          return p;
        });
        allPaid = newParts.every((p: any) => p.part_agence_reversee);
      }
    }

    const originalFormData = row.originalDemande?.formulaire_data || {};
    const facturation = originalFormData.facturation || {};
    const isCancelled = facturation.statut_paiement_ui === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statutPaiementUi === 'facturation_annulee' || facturation.statut_paiement_ui === 'intervention_gratuite' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';
    const fallbackStatut = getStatutPaiementFromMode(row.originalDemande?.mode_paiement || row.modePaiement);

    if (row.missionId) {
      await updateMission(row.missionId, {
        part_agence_reversee: allPaid,
        date_remise_agence: allPaid ? todayIso : null,
        paiement_client_statut: isCancelled ? (facturation.statut_paiement_ui === 'intervention_gratuite' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'intervention_gratuite' : 'facturation_annulee') : (allPaid ? 'paye' : (fallbackStatut || 'profil_paye_client')),
        ...(row.encaissePar === 'Profil' ? {
          part_profil_versee: true,
          date_versement_profil: row.dateVersementProfil && row.dateVersementProfil !== '—' ? row.dateVersementProfil : todayIso
        } : {})
      });
    }

    if (row.demandeId && row.originalDemande) {
      const newDoitAgence = allPaid ? 0 : Number((row as any)._partAgenceDue || facturation.montant_profil_doit_agence || row.montantProfilDoitAgence || 0);
      await updateDemande(row.demandeId, {
        montant_profil_doit_agence: newDoitAgence,
        formulaire_data: {
          ...originalFormData,
          facturation: {
            ...facturation,
            parts_repartition: newParts,
            // Sync règlement interne if all are paid or single
            part_agence_reversee: allPaid,
            date_remise_agence: allPaid ? todayIso : null,
            montant_profil_doit_agence: newDoitAgence,
            ...(row.encaissePar === 'Profil' ? {
              part_profil_versee: true,
              date_versement_profil: facturation.date_versement_profil || todayIso
            } : {}),
            // Sync statut Dashboard : Keep facturation_annulee / intervention_gratuite or set to paye / profil_paye_client
            statut_paiement_ui: isCancelled
              ? (facturation.statut_paiement_ui === 'intervention_gratuite' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'intervention_gratuite' : 'facturation_annulee')
              : (allPaid ? 'paye' : (fallbackStatut || 'profil_paye_client')),
          }
        },
        // Sync champ API : integral ou partiel
        statut_paiement: allPaid ? 'integral' : 'partiel',
      });
    }

    emitFinanceSync({ source: 'VueGlobale', missionId: row.missionId, demandeId: row.demandeId });
    await loadFinanceData();
  };

  const isMissionRegle = (row: FacturationRow): boolean => {
    if (row.parts_repartition && row.parts_repartition.length > 0) {
      const isDebit =
        row.statutPaiementUi === 'profil_paye_client' ||
        row.statutPaiementUi === 'Profil payé / Client' ||
        (row.statutPaiementUi === 'paye' && row.encaissePar === 'Profil') ||
        (!row.statutPaiementUi && row.encaissePar === 'Profil') ||
        ((row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce') && (Number(row.montantProfilDoitAgence || 0) > 0 || Number(row.especesRecuperees || 0) > 0)) ||
        Number(row.montantProfilDoitAgence || 0) > 0;
      if (isDebit) {
        const delegate = row.parts_repartition.find((p: any) => p.is_delegate) || row.parts_repartition[0];
        return Boolean(delegate?.part_agence_reversee || row.partAgenceReversee || row.reglementInterne === 'Réglé');
      }
      return row.parts_repartition.every((p: any) => Boolean(p.part_profil_versee || row.partProfilVersee || row.reglementInterne === 'Réglé'));
    }
    return row.reglementInterne === 'Réglé' || Boolean(row.encaissePar === 'Profil' ? row.partAgenceReversee : row.partProfilVersee);
  };

  const updateMissionReglementStatus = async (row: FacturationRow, nextStatus: 'Payé' | 'Non payé') => {
    const isPaid = nextStatus === 'Payé';
    const todayIso = getISODateLocal(new Date());

    const isDebit =
      row.statutPaiementUi === 'profil_paye_client' ||
      row.statutPaiementUi === 'Profil payé / Client' ||
      (row.statutPaiementUi === 'paye' && row.encaissePar === 'Profil') ||
      (!row.statutPaiementUi && row.encaissePar === 'Profil') ||
      ((row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel' || row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce') && (Number(row.montantProfilDoitAgence || 0) > 0 || Number(row.especesRecuperees || 0) > 0)) ||
      Number(row.montantProfilDoitAgence || 0) > 0;

    let newParts = row.originalDemande?.formulaire_data?.facturation?.parts_repartition || row.parts_repartition;
    if (Array.isArray(newParts) && newParts.length > 0) {
      newParts = newParts.map((p: any) => ({
        ...p,
        part_profil_versee: isPaid,
        date_versement_profil: isPaid ? (p.date_versement_profil || todayIso) : null,
        part_agence_reversee: isPaid,
        date_remise_agence: isPaid ? (p.date_remise_agence || todayIso) : null,
      }));
    }

    const originalFormData = row.originalDemande?.formulaire_data || {};
    const facturation = originalFormData.facturation || {};
    const isCancelled = facturation.statut_paiement_ui === 'facturation_annulee' || row.statut === 'Facturation annulée' || row.statutPaiementUi === 'facturation_annulee' || facturation.statut_paiement_ui === 'intervention_gratuite' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';
    const fallbackStatut = getStatutPaiementFromMode(row.originalDemande?.mode_paiement || row.modePaiement);

    if (row.missionId) {
      await updateMission(row.missionId, {
        part_profil_versee: isPaid,
        date_versement_profil: isPaid ? todayIso : null,
        part_agence_reversee: isPaid,
        date_remise_agence: isPaid ? todayIso : null,
        paiement_client_statut: isCancelled
          ? (facturation.statut_paiement_ui === 'intervention_gratuite' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'intervention_gratuite' : 'facturation_annulee')
          : (isPaid ? 'paye' : (fallbackStatut || 'agence_payee_client'))
      });
    }

    if (row.demandeId && row.originalDemande) {
      const newDoitProfil = isPaid ? 0 : Number(facturation.montant_agence_doit_profil || row.montantAgenceDoitProfil || 0);
      const newDoitAgence = isPaid ? 0 : Number(facturation.montant_profil_doit_agence || row.montantProfilDoitAgence || 0);

      await updateDemande(row.demandeId, {
        montant_agence_doit_profil: newDoitProfil,
        montant_profil_doit_agence: newDoitAgence,
        formulaire_data: {
          ...originalFormData,
          facturation: {
            ...facturation,
            parts_repartition: newParts,
            part_profil_versee: isPaid,
            date_versement_profil: isPaid ? todayIso : null,
            part_agence_reversee: isPaid,
            date_remise_agence: isPaid ? todayIso : null,
            montant_agence_doit_profil: newDoitProfil,
            montant_profil_doit_agence: newDoitAgence,
            statut_paiement_ui: isCancelled
              ? (facturation.statut_paiement_ui === 'intervention_gratuite' || row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'intervention_gratuite' : 'facturation_annulee')
              : (isPaid ? 'paye' : (fallbackStatut || (isDebit ? 'profil_paye_client' : 'agence_payee_client'))),
          }
        },
        statut_paiement: isPaid ? 'integral' : 'partiel',
      });
    }

    addToast(isPaid ? 'Règlement enregistré avec succès' : 'Règlement réinitialisé', 'success');
    await loadFinanceData();
    emitFinanceSync({ source: 'VueGlobale', missionId: row.missionId, demandeId: row.demandeId });
  };

  const handleGenerateInvoicePreview = async () => {
    if (!selectedMission?.demandeId) {
      addToast('Aucune demande liée à cette mission', 'error');
      return;
    }

    const type: 'devis' | 'png' | 'facture' = 'facture';
    setIsGeneratingInvoice(true);
    try {
      const response = await generateDocument(selectedMission.demandeId, type);
      const doc = response.data;
      const { blobUrl } = await fetchSecureDocBlob(doc.download_url);

      if (invoicePreview?.url) {
        URL.revokeObjectURL(invoicePreview.url);
      }

      setInvoicePreview({
        url: blobUrl,
        type,
        name: doc.nom,
        demandeId: selectedMission.demandeId,
      });
      setShowInvoicePreviewPopup(true);

      addToast('Facture générée et prête en prévisualisation', 'success');
    } catch {
      addToast('Erreur lors de la génération de la facture', 'error');
    } finally {
      setIsGeneratingInvoice(false);
    }
  };

  const handleSendInvoice = async () => {
    if (!invoicePreview) {
      addToast('Générez la facture puis vérifiez la prévisualisation', 'info');
      return;
    }

    setIsSendingInvoice(true);
    try {
      const res = await sendWhatsApp(invoicePreview.demandeId, invoicePreview.type);
      addToast(res.data?.message || 'Facture envoyée au commercial responsable pour transfert', 'success');
    } catch (err: any) {
      const errMsg = err.response?.data?.error || 'Erreur lors de l’envoi de la facture';
      addToast(errMsg, 'error');
    } finally {
      setIsSendingInvoice(false);
    }
  };

  const handleSaveMissionEdit = async () => {
    if (!selectedMission?.missionId && !selectedMission?.demandeId) {
      closeMissionEditModal();
      return;
    }

    let isProfilPaid = false;
    let profilPaidDate: string | null = null;
    let isAgencePaid = false;
    let agencePaidDate: string | null = null;

    let targetPartsRepartition = missionEditForm.partsRepartition;

    let finalPartAgence = Number(missionEditForm.partAgence || 0);
    if (targetPartsRepartition && targetPartsRepartition.length > 0) {
      const delegatePart = targetPartsRepartition.find((p: any) => p.is_delegate) || targetPartsRepartition[0];
      if (delegatePart && delegatePart.part_agence_amount !== undefined) {
        finalPartAgence = Number(delegatePart.part_agence_amount);
      }
    }

    const isPaidStatus = ['Payé', 'Profil payé / Client', 'Agence payée / Client'].includes(missionEditForm.statutPaiement);

    if (isPaidStatus) {
      isProfilPaid = true;
      isAgencePaid = true;
      const sharedPaiementDate = missionEditForm.dateVersementProfil || missionEditForm.dateRemiseAgence || missionEditForm.datePaiement || getISODateLocal(new Date());
      profilPaidDate = sharedPaiementDate;
      agencePaidDate = sharedPaiementDate;

      if (targetPartsRepartition && targetPartsRepartition.length > 0) {
        targetPartsRepartition = targetPartsRepartition.map((p: any, idx: number) => {
          const isDel = p.is_delegate || (targetPartsRepartition!.every((x: any) => !x.is_delegate) && idx === 0);
          return {
            ...p,
            part_profil_versee: true,
            date_versement_profil: sharedPaiementDate,
            ...(isDel ? {
              part_agence_reversee: true,
              date_remise_agence: sharedPaiementDate,
              part_agence_amount: p.part_agence_amount || Number(missionEditForm.partAgence || selectedMission?.partAgence || 0),
            } : {}),
          };
        });
      }
    } else {
      if (targetPartsRepartition && targetPartsRepartition.length > 0) {
        // Multi-profiles
        isProfilPaid = targetPartsRepartition.every((p: any) => p.part_profil_versee);
        if (isProfilPaid) {
          const dates = targetPartsRepartition
            .map((p: any) => p.date_versement_profil)
            .filter(Boolean);
          profilPaidDate = dates.length > 0 ? dates[dates.length - 1] : getISODateLocal(new Date());
        }

        const delegatePart = targetPartsRepartition.find((p: any) => p.is_delegate) || targetPartsRepartition[0];
        isAgencePaid = Boolean(delegatePart?.part_agence_reversee);
        agencePaidDate = isAgencePaid ? (delegatePart?.date_remise_agence || getISODateLocal(new Date())) : null;
      } else {
        // Single profile
        if (missionEditForm.encaissePar === 'Profil' || missionEditForm.statutPaiement === 'Profil payé / Client') {
          // Profil payé / Client : le profil a déjà encaissé, reste à reverser la part agence
          isProfilPaid = true;
          profilPaidDate = missionEditForm.dateVersementProfil || missionEditForm.datePaiement || getISODateLocal(new Date());
          isAgencePaid = missionEditForm.partAgenceReversee === 'Oui';
          agencePaidDate = isAgencePaid ? (missionEditForm.dateRemiseAgence || getISODateLocal(new Date())) : null;
        } else if (missionEditForm.statutPaiement === 'Agence payée / Client') {
          // Agence payée / Client : l'agence a déjà encaissé, reste à verser la part profil
          isAgencePaid = true;
          agencePaidDate = missionEditForm.dateRemiseAgence || missionEditForm.datePaiement || getISODateLocal(new Date());
          isProfilPaid = missionEditForm.partProfilVersee === 'Oui';
          profilPaidDate = isProfilPaid ? (missionEditForm.dateVersementProfil || getISODateLocal(new Date())) : null;
        } else {
          // encaissePar === 'Agence' (standard)
          isProfilPaid = missionEditForm.partProfilVersee === 'Oui';
          profilPaidDate = isProfilPaid ? (missionEditForm.dateVersementProfil || getISODateLocal(new Date())) : null;
          isAgencePaid = true; // Agency gets its share automatically
          agencePaidDate = missionEditForm.datePaiement || getISODateLocal(new Date());
        }
      }
    }

    let paiementClientStatut = paiementStatusCodeFromLabel(missionEditForm.statutPaiement);

    // Automatically upgrade status to 'paye' if both parts are paid
    if (isProfilPaid && isAgencePaid) {
      paiementClientStatut = 'paye';
    }

    const payload: Record<string, unknown> = {
      statut: statutMissionCodeFromLabel(missionEditForm.statutMission),
      encaisse_par: missionEditForm.encaissePar === 'Profil' ? 'profil' : 'agence',
      montant_paye: Number(missionEditForm.montantPaye || 0),
      mode_paiement_reel: modeCodeFromLabel(missionEditForm.modePaiementReel),
      date_paiement: missionEditForm.datePaiement || null,
      paiement_client_statut: paiementClientStatut,
      part_profil_versee: isProfilPaid,
      date_versement_profil: profilPaidDate,
      montant_encaisse_profil: missionEditForm.encaissePar === 'Profil' ? Number(missionEditForm.montantEncaisseProfil || 0) : 0,
      part_agence_reversee: isAgencePaid,
      date_remise_agence: agencePaidDate,
      montant_profil_doit_agence: missionEditForm.encaissePar === 'Profil' ? finalPartAgence : 0,
    };

    // Forcer le statut à annulé si le paiement est marqué comme tel
    if (missionEditForm.statutPaiement === 'facturation_annulee') {
      payload.statut = 'annulee';
    }

    const newHt = Number(missionEditForm.montantHt) || 0;
    const newTvaRate = Number(missionEditForm.tvaRate) || 0;
    const newTtc = Number((newHt * (1 + newTvaRate / 100)).toFixed(2));
    payload.montant = newTtc;

    setIsSavingMissionEdit(true);
    try {
      if (selectedMission.missionId) {
        await updateMission(selectedMission.missionId, payload);
      }

      // Synchronisation avec la Demande liée
      if (selectedMission.demandeId && selectedMission.originalDemande) {
        const originalFormData = selectedMission.originalDemande.formulaire_data || {};
        const facturation = originalFormData.facturation || {};

        const mappedDemandeStatut = {
          'paye': 'integral',
          'agence_payee_client': 'integral',
          'profil_paye_client': 'integral',
          'paiement_partiel': 'partiel',
          'paiement_en_attente': 'en_attente',
        }[payload.paiement_client_statut as string] || 'non_paye';

        const demandePayload: any = {
          note_commercial: missionEditForm.commentaire,
          formulaire_data: {
            ...originalFormData,
            facturation: {
              ...facturation,
              montant_ht: newHt,
              tva_active: newTvaRate > 0,
              statut_paiement_ui: (payload.paiement_client_statut as string) || facturation.statut_paiement_ui,
              facturation_annulee: payload.paiement_client_statut === 'facturation_annulee',
              part_agence: finalPartAgence,
              montant_agence_doit_profil: Number(missionEditForm.montantAgenceDoitProfil || facturation.montant_agence_doit_profil || 0),
              montant_profil_doit_agence: missionEditForm.encaissePar === 'Profil' ? finalPartAgence : 0,
              part_profil_versee: payload.part_profil_versee,
              date_versement_profil: payload.date_versement_profil,
              part_agence_reversee: payload.part_agence_reversee,
              date_remise_agence: payload.date_remise_agence,
              parts_repartition: targetPartsRepartition?.length ? targetPartsRepartition : facturation.parts_repartition,
              montant_verse: Number(missionEditForm.montantPaye || 0),
              montant_encaisse_profil: missionEditForm.encaissePar === 'Profil' ? Number(missionEditForm.montantEncaisseProfil || 0) : 0,
              date_paiement: missionEditForm.datePaiement || null,
              commercial_name: missionEditForm.commercialName,
            }
          },
          prix: newTtc,
          statut_paiement: mappedDemandeStatut,
          part_agence: finalPartAgence || undefined,
          montant_profil_doit_agence: missionEditForm.encaissePar === 'Profil' ? finalPartAgence : undefined,
          parts_repartition: targetPartsRepartition?.length ? targetPartsRepartition : undefined,
        };

        const matchingCommercial = commerciaux.find(c => (c.full_name || `${c.first_name} ${c.last_name}`) === missionEditForm.commercialName);
        if (matchingCommercial) {
          demandePayload.assigned_to = matchingCommercial.id;
        }

        // Supprimer explicitement commercial_name s'il n'est pas supporté en backend
        await updateDemande(selectedMission.demandeId, demandePayload);

        // Synchroniser profils_envoyes avec parts_repartition
        const newParts = missionEditForm.partsRepartition || [];
        const newPartIds = newParts
          .map((p: any) => Number(p.profile_id))
          .filter((id: number) => !isNaN(id) && id > 0);

        try {
          const demandeRes = await getDemande(selectedMission.demandeId);
          const existingProfilIds: number[] = (demandeRes.data?.profils_envoyes || []).map((p: any) => p.id);

          // Ajouter les nouveaux profils
          const toAdd = newPartIds.filter((id: number) => !existingProfilIds.includes(id));
          for (const id of toAdd) {
            try { await sendProfilToDemande(selectedMission.demandeId, id); } catch { /* ignore */ }
          }

          // Retirer les profils supprimés
          const toRemove = existingProfilIds.filter((id: number) => !newPartIds.includes(id));
          for (const id of toRemove) {
            try { await removeProfilFromDemande(selectedMission.demandeId, id); } catch { /* ignore */ }
          }
        } catch (err) {
          console.error('Erreur lors de la synchronisation des profils envoyés', err);
        }
      }

      const refreshedRows = await loadFinanceData();

      // Update the currently selected mission if it exists to reflect changes in the details modal
      if (refreshedRows && selectedMission) {
        const updated = refreshedRows.find(m =>
          (m.missionId && m.missionId === selectedMission.missionId) ||
          (!m.missionId && m.demandeId && m.demandeId === selectedMission.demandeId)
        );
        if (updated) setSelectedMission(updated);
      }

      closeMissionEditModal();
      // On ne ferme plus les détails pour que l'utilisateur voie la mise à jour
    } finally {
      setIsSavingMissionEdit(false);
    }
  };

  const exportSuiviReportExcel = useCallback(() => {
    const headers = [
      'N° Mission',
      'Date',
      'Client',
      'Ville',
      'Profil',
      'Service',
      'Segment',
      'Montant TTC',
      'A payé',
      'Reste a payer',
      'Part agence',
      'Part profil',
      'Encaisse par',
      'Paiement',
      'Statut Paiem.',
      'Reglement interne',
    ];

    const rows = filteredSuiviRows.map((row) => {
      const isCancelledAndProfilSeraPaye = (row.statut === 'Facturation annulée' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'facturation_annulee' || row.statutPaiementUi === 'intervention_gratuite') && row.profilSeraPaye;
      const ttc = isCancelledAndProfilSeraPaye
        ? -Number(row.montantProfilAnnulation || 0)
        : row.montant;
      const paid = isCancelledAndProfilSeraPaye ? (row.reglementInterne === 'Réglé' || row.partProfilVersee ? ttc : 0) : (row.montantPaye ?? 0);
      const ecart = Number((ttc - paid).toFixed(2));
      const displayStatus = isCancelledAndProfilSeraPaye && (row.reglementInterne === 'Réglé' || row.partProfilVersee === true) ? 'Payé' : row.statut;

      return [
        row.missionNo,
        row.date,
        row.client,
        row.ville,
        row.profil,
        row.service,
        row.isSubscriptionSecondary
          ? `Abonnement ${row.subscriptionRank || 2}/${row.subscriptionDenominator || 4}`
          : (row.isSubscriptionPrimary && row.subscriptionRank === 1
            ? `${ttc} (Abonnement 1/${row.subscriptionDenominator || 4})`
            : ttc),
        row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 && paid === 0 ? '—' : paid),
        row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 ? '—' : ecart),
        row.partAgence,
        row.partProfil,
        row.encaissePar,
        paiementLabel(row.paiement),
        displayStatus,
        row.reglementInterne,
      ];
    });

    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => csvCell(cell as string | number)).join(';'))
      .join('\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suivi-facturation-${getISODateLocal(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [filteredSuiviRows]);

  const exportSuiviReportPdf = useCallback(() => {
    const escapeHtml = (value: unknown): string =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const lines = filteredSuiviRows.map((row) => {
      const isCancelledAndProfilSeraPaye = (row.statut === 'Facturation annulée' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'facturation_annulee' || row.statutPaiementUi === 'intervention_gratuite') && row.profilSeraPaye;
      const ttc = isCancelledAndProfilSeraPaye
        ? -Number(row.montantProfilAnnulation || 0)
        : row.montant;
      const paid = isCancelledAndProfilSeraPaye ? (row.reglementInterne === 'Réglé' || row.partProfilVersee ? ttc : 0) : (row.montantPaye ?? 0);
      const ecart = Number((ttc - paid).toFixed(2));
      const ttcLabel = row.isSubscriptionSecondary
        ? `Abonnement ${row.subscriptionRank || 2}/${row.subscriptionDenominator || 4}`
        : (row.isSubscriptionPrimary && row.subscriptionRank === 1
          ? `${money(ttc)} (Abonnement 1/${row.subscriptionDenominator || 4})`
          : money(ttc));
      const paidLabel = row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 && paid === 0 ? '—' : money(paid));
      const ecartLabel = row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 ? '—' : money(ecart));
      return `<tr>
        <td>${escapeHtml(row.missionNo)}</td>
        <td>${escapeHtml(row.date)}</td>
        <td>${escapeHtml(row.client)}</td>
        <td>${escapeHtml(row.profil)}</td>
        <td>${escapeHtml(row.service)}</td>
        <td>${escapeHtml(row.segment)}</td>
        <td>${escapeHtml(ttcLabel)}</td>
        <td>${escapeHtml(paidLabel)}</td>
        <td>${escapeHtml(ecartLabel)}</td>
      </tr>`;
    }).join('');

    const popup = window.open('', '_blank');
    if (!popup) return;
    popup.document.write(`
      <html>
        <head><title>Suivi Facturation</title></head>
        <body style="font-family: Arial, sans-serif; padding: 16px;">
          <h2>Rapport Suivi Facturation</h2>
          <table border="1" cellspacing="0" cellpadding="6" style="border-collapse: collapse; width: 100%; font-size: 12px;">
            <thead>
              <tr>
                <th>N° Mission</th><th>Date</th><th>Client</th><th>Profil</th><th>Service</th><th>Segment</th><th>Montant TTC</th><th>À payer</th><th>Reste a payer</th>
              </tr>
            </thead>
            <tbody>${lines}</tbody>
          </table>
        </body>
      </html>
    `);
    popup.document.close();
    popup.focus();
    popup.print();
  }, [filteredSuiviRows]);

  const modalIsCancelledAndProfilSeraPaye = selectedMission ? (selectedMission.statut === 'Facturation annulée' || selectedMission.statut === 'Intervention gratuite' || selectedMission.statutPaiementUi === 'facturation_annulee' || selectedMission.statutPaiementUi === 'intervention_gratuite') && selectedMission.profilSeraPaye : false;
  const modalIsGratuit = selectedMission ? (selectedMission.statut === 'Intervention gratuite' || selectedMission.statutPaiementUi === 'intervention_gratuite') : false;
  const modalTtc = selectedMission ? (modalIsCancelledAndProfilSeraPaye ? (modalIsGratuit ? -Number(selectedMission.partProfil || 0) : -Number(selectedMission.montantProfilAnnulation || 0)) : selectedMission.montant) : 0;
  const modalTva = selectedMission ? (selectedMission.tvaActive && !modalIsCancelledAndProfilSeraPaye ? Math.round((modalTtc - Math.round((modalTtc / 1.20) * 100) / 100) * 100) / 100 : 0) : 0;
  const modalHt = selectedMission ? (selectedMission.tvaActive && !modalIsCancelledAndProfilSeraPaye ? Math.round((modalTtc / 1.20) * 100) / 100 : modalTtc) : 0;
  const modalPaye = selectedMission ? (modalIsCancelledAndProfilSeraPaye ? (selectedMission.reglementInterne === 'Réglé' || selectedMission.partProfilVersee ? modalTtc : 0) : (selectedMission.montantPaye ?? 0)) : 0;
  const modalEcart = Number((modalTtc - modalPaye).toFixed(2));

  const isProfilPayeClient = selectedMission ? (selectedMission.statutPaiementUi === 'profil_paye_client' || selectedMission.statutPaiementUi === 'Profil payé / Client') : false;
  const isAgencePayeeClient = selectedMission ? (selectedMission.statutPaiementUi === 'agence_payee_client' || selectedMission.statutPaiementUi === 'Agence payée / Client') : false;

  const modalPartProfil = selectedMission ? (() => {
    const partsRep = selectedMission.parts_repartition;
    const partsSum = partsRep ? partsRep.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0) : 0;
    return partsSum > 0 ? partsSum : selectedMission.partProfil;
  })() : 0;

  let modalStatusContent: React.ReactNode = '';
  let modalStatusPillClass = 'fg-pill-pale-orange';

  if (selectedMission) {
    modalStatusContent = getPaymentUiLabel(selectedMission.statutPaiementUi);
    if (selectedMission.statut === 'Facturation annulée' || selectedMission.statutPaiementUi === 'facturation_annulee' || selectedMission.statut === 'Intervention gratuite' || selectedMission.statutPaiementUi === 'intervention_gratuite') {
      if (selectedMission.profilSeraPaye && (selectedMission.reglementInterne === 'Réglé' || selectedMission.partProfilVersee === true)) {
        modalStatusPillClass = 'fg-pill-pale-green';
        modalStatusContent = 'Payé';
      } else {
        modalStatusPillClass = selectedMission.statutPaiementUi === 'intervention_gratuite' || selectedMission.statut === 'Intervention gratuite' ? 'fg-pill-pale-green' : 'fg-pill-pale-red';
        modalStatusContent = selectedMission.statutPaiementUi === 'intervention_gratuite' || selectedMission.statut === 'Intervention gratuite' ? 'Intervention gratuite' : 'Facturation annulée';
      }
    } else if (selectedMission.statutPaiementUi === 'paye' || selectedMission.paiement === 'paye') {
      modalStatusPillClass = 'fg-pill-pale-green';
      modalStatusContent = 'Payé';
    } else if (selectedMission.statutPaiementUi === 'agence_payee_client') {
      modalStatusPillClass = 'fg-pill-pale-orange';
      modalStatusContent = 'Agence payée / Client';
    } else if (selectedMission.statutPaiementUi === 'profil_paye_client') {
      modalStatusPillClass = 'fg-pill-pale-orange';
      modalStatusContent = 'Profil payé / Client';
    } else if (selectedMission.paiement === 'non_paye') {
      modalStatusPillClass = 'fg-pill-outline';
      modalStatusContent = getPaymentUiLabel(selectedMission.statutPaiementUi);
    } else {
      modalStatusPillClass = 'fg-pill-pale-orange';
      modalStatusContent = getPaymentUiLabel(selectedMission.statutPaiementUi);
    }
  }

  const perm = checkPermission(user, 'financier');
  if (!perm.allowed) {
    return (
      <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#ef4444', fontWeight: 600, fontSize: 16 }}>
        <Slash size={48} style={{ marginBottom: 16, opacity: 0.5 }} />
        {perm.message || "Vous n'avez pas l'autorisation d'accéder à la gestion financière."}
      </div>
    );
  }

  return (
    <div className="page fg-page">

      <div className="fg-tabs" role="tablist" aria-label="Navigation gestion financière">
        <button
          type="button"
          className={`fg-tab ${activeTab === 'vue-globale' ? 'active' : ''}`}
          onClick={() => setActiveTab('vue-globale')}
        >
          <BarChart3 size={15} /> Vue globale
        </button>
        {hasPermission(user, 'consulter_debit') && (
          <button
            type="button"
            className={`fg-tab ${activeTab === 'debit-profil' ? 'active active-red' : ''}`}
            onClick={() => setActiveTab('debit-profil')}
          >
            <ArrowUpRight size={15} /> Débit (Profil doit à l'Agence)
          </button>
        )}
        {hasPermission(user, 'consulter_credit') && (
          <button
            type="button"
            className={`fg-tab ${activeTab === 'credit-profil' ? 'active active-blue' : ''}`}
            onClick={() => setActiveTab('credit-profil')}
          >
            <ArrowUpRight size={15} /> Crédit (L'Agence doit au Profil)
          </button>
        )}
        {hasPermission(user, 'consulter_factures') && (
          <button
            type="button"
            className={`fg-tab ${activeTab === 'suivi-facturation' ? 'active active-amber' : ''}`}
            onClick={() => setActiveTab('suivi-facturation')}
          >
            <FileText size={15} /> Suivi Facturation
          </button>
        )}
        {hasPermission(user, 'consulter_comptes_profil') && (
          <button
            type="button"
            className={`fg-tab ${activeTab === 'comptes-profils' ? 'active active-purple' : ''}`}
            onClick={() => setActiveTab('comptes-profils')}
          >
            <Users size={15} /> Comptes Profils
          </button>
        )}
      </div>

      {activeTab === 'vue-globale' && (
        <>
          <div className="fg-global-period-row">
            <span className="fg-global-period-label">Période :</span>
            <label className="fg-select-wrap fg-global-mode-select">
              <select value={globalPeriodMode} onChange={(e) => setGlobalPeriodMode(e.target.value as 'jour' | 'semaine' | 'mois' | 'periode')}>
                <option value="jour">Par jour</option>
                <option value="semaine">Par semaine</option>
                <option value="mois">Par mois</option>
                <option value="periode">Période X → Y</option>
              </select>
              <ChevronDown size={14} />
            </label>
            {globalPeriodMode === 'jour' && (
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="date" aria-label="Jour" value={globalDay} onChange={(e) => setGlobalDay(e.target.value)} /></label>
              </div>
            )}
            {globalPeriodMode === 'semaine' && (
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="week" aria-label="Semaine" value={globalWeek} onChange={(e) => setGlobalWeek(e.target.value)} /></label>
              </div>
            )}
            {globalPeriodMode === 'mois' && (
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="month" aria-label="Mois" value={globalMonth} onChange={(e) => setGlobalMonth(e.target.value)} /></label>
              </div>
            )}
            {globalPeriodMode === 'periode' && (
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="date" aria-label="Date début" value={globalDateFrom} onChange={(e) => setGlobalDateFrom(e.target.value)} /></label>
                <span className="fg-period-arrow">→</span>
                <label><Calendar size={14} /><input type="date" aria-label="Date fin" value={globalDateTo} onChange={(e) => setGlobalDateTo(e.target.value)} /></label>
              </div>
            )}
          </div>

          <div className="fg-global-kpis">
            <article className="fg-global-kpi blue">
              <p className="fg-global-kpi-title">NOMBRE DE MISSIONS</p>
              <p className="fg-global-kpi-value">{globalKpis.missions}</p>
              <p className="fg-global-kpi-subtitle">missions en cours (temps réel)</p>
            </article>
            <article className="fg-global-kpi green">
              <p className="fg-global-kpi-title">CHIFFRE D'AFFAIRES</p>
              <p className="fg-global-kpi-value">
                {money(globalKpis.chiffreAffaires)}
                <span className="fg-global-kpi-value-total">CA total : {money(globalKpis.chiffreAffairesTotal)}</span>
              </p>
              <p className="fg-global-kpi-subtitle">paiements reçus des clients</p>
            </article>
            <article className="fg-global-kpi green">
              <p className="fg-global-kpi-title">COMMISSION AGENCE</p>
              <p className="fg-global-kpi-value">{money(globalKpis.commissionAgence)}</p>
              <p className="fg-global-kpi-subtitle">net (après déduction pertes)</p>
            </article>
            <article className="fg-global-kpi red">
              <p className="fg-global-kpi-title">FACTURATION ANNULÉE / PERTE</p>
              <p className="fg-global-kpi-value">{money(globalKpis.facturationAnnulee)}</p>
              <p className="fg-global-kpi-subtitle">montant payé aux profils</p>
            </article>
          </div>

          <section className="fg-global-repartition-card">
            <h3>Répartition des missions</h3>
            <div className="fg-global-repartition-content">
              <div className="fg-repartition-label left">Particuliers: {globalSegmentStats.particulier}</div>
              <div
                className="fg-global-pie"
                style={{
                  background: `conic-gradient(#3f7fe6 0% ${globalSegmentStats.particulierRatio}%, #8b5cf6 ${globalSegmentStats.particulierRatio}% 100%)`,
                }}
              />
              <div className="fg-repartition-label right">Entreprises: {globalSegmentStats.entreprise}</div>
            </div>
            <div className="fg-repartition-legend">
              <span><i className="dot blue" />Particuliers</span>
              <span><i className="dot purple" />Entreprises</span>
            </div>
          </section>

          <div className="fg-global-balance-grid">
            <article className="fg-global-balance-card red">
              <header>
                <p>Agence non payée</p>
                <span>{money(agenceNonPayeAmount)}</span>
              </header>
              <small>Ce que les profils doivent à l'agence</small>
              <div className="fg-global-bars">
                {agenceNonPayeByProfile.map((item) => (
                  <div key={`debit-${item.name}`} className="fg-global-bar-row">
                    <div className="fg-global-bar-top">
                      <span>{item.name}</span>
                      <strong>{money(item.amount)}</strong>
                    </div>
                    <div className="fg-global-balance-track">
                      <div
                        className="fg-global-balance-fill red"
                        style={{ width: `${Math.min(100, (item.amount / Math.max(agenceNonPayeByProfile[0]?.amount || 1, 1)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>

            <article className="fg-global-balance-card blue">
              <header>
                <p>Profil non payé</p>
                <span>{money(profilNonPayeAmount)}</span>
              </header>
              <small>Ce que l'agence doit aux profils</small>
              <div className="fg-global-bars">
                {profilNonPayeByProfile.map((item) => (
                  <div key={`credit-${item.name}`} className="fg-global-bar-row">
                    <div className="fg-global-bar-top">
                      <span>{item.name}</span>
                      <strong>{money(item.amount)}</strong>
                    </div>
                    <div className="fg-global-balance-track">
                      <div
                        className="fg-global-balance-fill blue"
                        style={{ width: `${Math.min(100, (item.amount / Math.max(profilNonPayeByProfile[0]?.amount || 1, 1)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <div className="fg-facturation-filters">
            <label className="fg-search-wrap">
              <Search size={15} />
              <input
                type="text"
                placeholder="Rechercher par nom client ou profil..."
                value={globalTableSearch}
                onChange={(e) => setGlobalTableSearch(e.target.value)}
              />
            </label>
            <div className="fg-period-wrap">
              <label><Calendar size={14} /><input type="date" aria-label="Filtre date début" value={globalTableDateFrom} onChange={(e) => setGlobalTableDateFrom(e.target.value)} /></label>
              <span className="fg-period-arrow">→</span>
              <label><Calendar size={14} /><input type="date" aria-label="Filtre date fin" value={globalTableDateTo} onChange={(e) => setGlobalTableDateTo(e.target.value)} /></label>
            </div>
          </div>

          <section className="fg-table-section">
            <div className="fg-section-head">
              <h3>Tableau Débit / Crédit</h3>
              <span>{expandedGlobalTableRows.length} ligne{expandedGlobalTableRows.length > 1 ? 's' : ''}</span>
            </div>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Profil</th>
                    <th>Débit</th>
                    <th>Crédit</th>
                    <th>Commission agence encaissée</th>
                  </tr>
                </thead>
                <tbody>
                  {expandedGlobalTableRows.map((row) => (
                    <tr key={row._uniqueKey}>
                      <td>{row.date || '—'}</td>
                      <td className="fw-bold">
                        {row.clientId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToClientDetails(row.clientId)}>{row.client}</button>
                        ) : row.client}
                      </td>
                      <td>
                        {row.profilId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToProfilDetails(row.profilId)}>{row.profil || '—'}</button>
                        ) : (row.profil || '—')}
                      </td>
                      <td className="fg-text-red fw-semibold">
                        {row._isDebit && row._partAgenceDue !== null ? (
                          <>
                            {money(row._partAgenceDue)}
                            {(row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce' || row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel') && (
                              <small style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500 }}>
                                Espèces FDM
                              </small>
                            )}
                          </>
                        ) : '—'}
                      </td>
                      <td className="fg-text-orange fw-semibold">
                        {row._isCredit && row._partProfilDue !== null ? money(row._partProfilDue) : '—'}
                      </td>
                      <td className="fg-text-green fw-semibold">
                        {row._commission !== null ? money(row._commission) : '—'}
                      </td>
                    </tr>
                  ))}
                  {expandedGlobalTableRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty-row">Aucune ligne trouvée pour ce filtre.</td>
                    </tr>
                  )}
                  <tr>
                    <td className="fw-bold">TOTAL</td>
                    <td>—</td>
                    <td>—</td>
                    <td className="fg-text-red fw-bold">{money(globalTableTotals.debit)}</td>
                    <td className="fg-text-orange fw-bold">{money(globalTableTotals.credit)}</td>
                    <td className="fg-text-green fw-bold">{money(globalTableTotals.commission)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === 'debit-profil' && hasPermission(user, 'consulter_debit') && (
        <>
          <div className="fg-global-kpis fg-duo-kpis">
            <article className="fg-global-kpi red">
              <p className="fg-global-kpi-title">Profils débiteurs</p>
              <p className="fg-global-kpi-value">{debitProfilesCount}</p>
            </article>
            <article className="fg-global-kpi red">
              <p className="fg-global-kpi-title">Total dû à l'agence</p>
              <p className="fg-global-kpi-value">{money(debitTotal)}</p>
            </article>
          </div>

          {hasPermission(user, 'filtrer_debit') && (
            <div className="fg-facturation-filters">
              <label className="fg-search-wrap">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Rechercher par nom client/profil..."
                  value={debitSearch}
                  onChange={(e) => setDebitSearch(e.target.value)}
                />
              </label>
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="date" aria-label="Date début débit" value={debitDateFrom} onChange={(e) => setDebitDateFrom(e.target.value)} /></label>
                <span className="fg-period-arrow">→</span>
                <label><Calendar size={14} /><input type="date" aria-label="Date fin débit" value={debitDateTo} onChange={(e) => setDebitDateTo(e.target.value)} /></label>
              </div>
              <div className="fg-select-group">
                <label className="fg-select-wrap">
                  <select value={debitSegmentFilter} onChange={(e) => setDebitSegmentFilter(e.target.value as 'Tous les segments' | 'Particulier' | 'Entreprise')}>
                    <option>Tous les segments</option>
                    <option>Particulier</option>
                    <option>Entreprise</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <label className="fg-select-wrap">
                  <select value={debitPaymentFilter} onChange={(e) => setDebitPaymentFilter(e.target.value as 'Non payé' | 'Payé' | 'Tous')}>
                    <option value="Non payé">Non payé</option>
                    <option value="Payé">Payé</option>
                    <option value="Tous">Tous</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
            </div>
          )}

          <section className="fg-table-section">
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date mission</th>
                    <th>Client - Ville</th>
                    <th>Nom du profil</th>
                    <th>Service</th>
                    <th>Segment</th>
                    <th>Doit à l'agence (réel)</th>
                    <th>part du(des) profil(s)</th>
                    <th>Statut du paiement</th>
                  </tr>
                </thead>
                <tbody>
                  {expandedDebitRows.map((row) => (
                    <tr key={row._uniqueKey} style={debitPaymentLabel(row) === 'Payé' ? { opacity: 0.45 } : undefined}>
                      <td>{row.date || '—'}</td>
                      <td>
                        {row.clientId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToClientDetails(row.clientId)}>{row.client}</button>
                        ) : <span className="fw-bold">{row.client}</span>}
                        <br />{row.ville}
                      </td>
                      <td>
                        {row.profilId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToProfilDetails(row.profilId)}>{row.profil || '—'}</button>
                        ) : (row.profil || '—')}
                      </td>
                      <td>{row.service}</td>
                      <td><span className="fg-pill fg-pill-blue">{row.segment}</span></td>
                      <td className="fg-text-red fw-bold">
                        {money(row._partAgenceDue)}
                        {(row.modePaiement === 'virement_especes' || (row as any).modePaiementReel === 'Virement / Espèce' || row.statutPaiementUi === 'paiement_partiel' || row.statutPaiementUi === 'Paiement partiel') && (
                          <small style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>
                            Espèces perçues FDM
                          </small>
                        )}
                      </td>
                      <td>{money(row.partProfil)}</td>
                      <td>
                        <label className="fg-select-wrap fg-compact-select">
                          <select
                            className={`fg-status-select ${debitPaymentLabel(row) === 'Payé' ? 'paid' : 'unpaid'}`}
                            value={debitPaymentLabel(row)}
                            onChange={(e) => void updateDebitPaymentStatus(row, e.target.value as 'Payé' | 'Non payé')}
                            disabled={!hasPermission(user, 'valider_paiement_debit')}
                          >
                            <option value="Non payé">Non payé</option>
                            <option value="Payé">Payé</option>
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </td>
                    </tr>
                  ))}
                  {expandedDebitRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="empty-row">Aucune ligne pour ce filtre.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === 'credit-profil' && hasPermission(user, 'consulter_credit') && (
        <>
          <div className="fg-global-kpis fg-duo-kpis">
            <article className="fg-global-kpi blue">
              <p className="fg-global-kpi-title">Profils créditeurs</p>
              <p className="fg-global-kpi-value">{expandedCreditRows.length}</p>
            </article>
            <article className="fg-global-kpi blue">
              <p className="fg-global-kpi-title">Total dû au profil</p>
              <p className="fg-global-kpi-value">{money(creditTotal)}</p>
            </article>
          </div>

          {hasPermission(user, 'filtrer_credit') && (
            <div className="fg-facturation-filters">
              <label className="fg-search-wrap">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Rechercher par nom client/profil..."
                  value={creditSearch}
                  onChange={(e) => setCreditSearch(e.target.value)}
                />
              </label>
              <div className="fg-period-wrap">
                <label><Calendar size={14} /><input type="date" aria-label="Date début crédit" value={creditDateFrom} onChange={(e) => setCreditDateFrom(e.target.value)} /></label>
                <span className="fg-period-arrow">→</span>
                <label><Calendar size={14} /><input type="date" aria-label="Date fin crédit" value={creditDateTo} onChange={(e) => setCreditDateTo(e.target.value)} /></label>
              </div>
              <div className="fg-select-group">
                <label className="fg-select-wrap">
                  <select value={creditSegmentFilter} onChange={(e) => setCreditSegmentFilter(e.target.value as 'Tous les segments' | 'Particulier' | 'Entreprise')}>
                    <option>Tous les segments</option>
                    <option>Particulier</option>
                    <option>Entreprise</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <label className="fg-select-wrap">
                  <select value={creditPaymentFilter} onChange={(e) => setCreditPaymentFilter(e.target.value as 'Non payé' | 'Payé' | 'Tous')}>
                    <option value="Non payé">Non payé</option>
                    <option value="Payé">Payé</option>
                    <option value="Tous">Tous</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
            </div>
          )}

          <section className="fg-table-section">
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date mission</th>
                    <th>Client - Ville</th>
                    <th>Nom du profil</th>
                    <th>Service</th>
                    <th>Mission</th>
                    <th>Segment</th>
                    <th>Montant TTC</th>
                    <th>Part de l'agence</th>
                    <th>Doit au profil (réel)</th>
                    <th>Statut paiement</th>
                  </tr>
                </thead>
                <tbody>
                  {expandedCreditRows.map((row) => (
                    <tr key={row._uniqueKey} style={creditPaymentLabel(row) === 'Payé' ? { opacity: 0.45 } : undefined}>
                      <td>{row.date || '—'}</td>
                      <td>
                        {row.clientId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToClientDetails(row.clientId)}>{row.client}</button>
                        ) : row.client}
                        <small>{row.ville}</small>
                      </td>
                      <td>
                        {row.profilId ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToProfilDetails(row.profilId)}>{row.profil || '—'}</button>
                        ) : (row.profil || '—')}
                      </td>
                      <td>{row.service}</td>
                      <td>
                        <span className={`fg-pill ${
                          missionFinanceLabel(row) === 'Intervention gratuite'
                            ? 'fg-pill-light-green'
                            : missionFinanceLabel(row) === 'Facturation annulée'
                              ? 'fg-pill-pink'
                              : 'fg-pill-light-green'
                        }`}>
                          {missionFinanceLabel(row)}
                        </span>
                      </td>
                      <td><span className="fg-pill fg-pill-blue">{row.segment}</span></td>
                      <td className="fw-semibold">
                        {row.statut === 'Facturation annulée' || row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite'
                          ? money(-Number(row._partProfilDue || 0))
                          : money(row.montant)
                        }
                      </td>
                      <td>{money(row.partAgence)}</td>
                      <td className="fg-text-blue fw-bold">{money(row._partProfilDue)}</td>
                      <td>
                        <label className="fg-select-wrap fg-compact-select">
                          <select
                            className={`fg-status-select ${creditPaymentLabel(row) === 'Payé' ? 'paid' : 'unpaid'}`}
                            value={creditPaymentLabel(row)}
                            onChange={(e) => void updateCreditPaymentStatus(row, e.target.value as 'Payé' | 'Non payé')}
                            disabled={!hasPermission(user, 'valider_paiement_credit')}
                          >
                            <option value="Non payé">Non payé</option>
                            <option value="Payé">Payé</option>
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </td>
                    </tr>
                  ))}
                  {filteredCreditRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="empty-row">Aucune ligne pour ce filtre.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === 'suivi-facturation' && hasPermission(user, 'consulter_factures') && (
        <>
          <section className="fg-hero">
            <div>
              <h2>Suivi Facturation</h2>
              <p>Suivi complet de toutes les factures</p>
            </div>
            {hasPermission(user, 'exporter_pdf_excel_facture') && (
              <div className="fg-export-actions">
                <button className="btn btn-secondary" onClick={exportSuiviReportPdf}>Exporter PDF</button>
                <button className="btn btn-primary" onClick={exportSuiviReportExcel}>Exporter Excel</button>
              </div>
            )}
          </section>

          <div className="fg-hero-stats">
            <article><FileText size={20} /><div><strong>{suiviRecap.totalFacture}</strong><span>Total factures</span></div></article>
            <article><BarChart3 size={20} /><div><strong>{money(suiviRecap.chiffreAffaires)}</strong><span>CHIFFRE D'AFFAIRES</span></div></article>
            <article><Clock3 size={20} /><div><strong>{money(suiviRecap.commissionAgence)}</strong><span>COMMISSION AGENCE</span></div></article>

          </div>

          <div className="fg-facturation-filters">
            <label className="fg-search-wrap">
              <Search size={15} />
              <input
                type="text"
                placeholder="Rechercher client, mission, ville..."
                value={suiviSearch}
                onChange={(e) => setSuiviSearch(e.target.value)}
              />
            </label>
            <div className="fg-period-wrap">
              <label><Calendar size={14} /><input type="date" aria-label="Date début" value={suiviDateFrom} onChange={(e) => setSuiviDateFrom(e.target.value)} /></label>
              <label><Calendar size={14} /><input type="date" aria-label="Date fin" value={suiviDateTo} onChange={(e) => setSuiviDateTo(e.target.value)} /></label>
            </div>
            <div className="fg-select-group">
              <label className="fg-select-wrap">
                <select value={suiviPaiementFilter} onChange={(e) => setSuiviPaiementFilter(e.target.value)}>
                  <option>Tous les paiements</option>
                  <option>Non payé</option>
                  <option>Paiement en attente</option>
                  <option>Agence payée / Client</option>
                  <option>Profil payé / Client</option>
                  <option>Paiement partiel</option>
                  <option>Payé</option>
                  <option>Confirmé</option>
                  <option>Facturation annulée</option>
                </select>
                <ChevronDown size={14} />
              </label>
              <label className="fg-select-wrap">
                <select value={suiviSegmentFilter} onChange={(e) => setSuiviSegmentFilter(e.target.value)}>
                  <option>Tous les segments</option>
                  <option>Particulier</option>
                  <option>Entreprise</option>
                </select>
                <ChevronDown size={14} />
              </label>
            </div>
          </div>

          <div className="table-wrapper fg-facturation-table-wrap sticky-table-wrap" ref={suiviTableWrapRef}>
            <table className="data-table fg-facturation-table">
              <thead>
                <tr>
                  <th>Commercial</th>
                  <th>N°<br />Facture</th>
                  <th>Date<br />prestation</th>
                  <th>Client -<br />Ville</th>
                  <th>Service</th>
                  <th>Segment</th>
                  <th>Montant<br />HT</th>
                  <th>TVA</th>
                  <th>Montant<br />TTC</th>
                  <th>Mode<br />paiement</th>
                  <th>A payé</th>
                  <th>Reste à<br />payer</th>
                  <th style={{ textAlign: 'center' }}>Statut Paiem.</th>
                  <th>Date<br />paiement</th>
                  <th style={{ textAlign: 'center' }}>Règlement<br />FDM</th>
                  <th>Commentaire</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredSuiviRows.map((row) => {
                  const isCancelledAndProfilSeraPaye = (row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'facturation_annulee' || row.statutPaiementUi === 'intervention_gratuite') && row.profilSeraPaye;
                  const ttc = isCancelledAndProfilSeraPaye
                    ? -Number(row.montantProfilAnnulation || 0)
                    : row.isSubscriptionSecondary
                      ? 0
                      : row.montant;
                  const tva = row.tvaActive && !isCancelledAndProfilSeraPaye && !row.isSubscriptionSecondary ? Math.round((ttc - Math.round((ttc / 1.20) * 100) / 100) * 100) / 100 : 0;
                  const ht = row.tvaActive && !isCancelledAndProfilSeraPaye && !row.isSubscriptionSecondary ? Math.round((ttc / 1.20) * 100) / 100 : ttc;
                  const paye = isCancelledAndProfilSeraPaye ? (row.reglementInterne === 'Réglé' || row.partProfilVersee ? ttc : 0) : row.isSubscriptionSecondary ? 0 : (row.montantPaye ?? 0);
                  const ecart = row.isSubscriptionSecondary ? 0 : Number((ttc - paye).toFixed(2));

                  const renderMoney = (val: number) => {
                    const formatted = money(val);
                    const match = formatted.match(/^(.*?)\s+([^\d\s]+)$/);
                    if (match) {
                      return <>{match[1]}<br />{match[2]}</>;
                    }
                    return formatted;
                  };

                  let statusContent: React.ReactNode = getPaymentUiLabel(row.statutPaiementUi);
                  let statusPillClass = 'fg-pill-pale-orange';

                  if (row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'facturation_annulee' || row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite') {
                    if (row.profilSeraPaye && (row.reglementInterne === 'Réglé' || row.partProfilVersee === true)) {
                      statusPillClass = 'fg-pill-pale-green';
                      statusContent = 'Payé';
                    } else {
                      statusPillClass = row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'fg-pill-pale-green' : 'fg-pill-pale-red';
                      statusContent = row.statutPaiementUi === 'intervention_gratuite' || row.statut === 'Intervention gratuite' ? 'Intervention gratuite' : (row.statut === 'Intervention annulée' ? 'Intervention annulée' : 'Facturation annulée');
                    }
                  } else if (row.statutPaiementUi === 'paye' || row.paiement === 'paye') {
                    statusPillClass = 'fg-pill-pale-green';
                    statusContent = 'Payé';
                  } else if (row.statutPaiementUi === 'agence_payee_client') {
                    statusPillClass = 'fg-pill-pale-orange';
                    statusContent = <>Agence<br />payé /<br />Client</>;
                  } else if (row.statutPaiementUi === 'profil_paye_client') {
                    statusPillClass = 'fg-pill-pale-orange';
                    statusContent = <>Profil<br />payé /<br />Client</>;
                  } else if (row.paiement === 'non_paye') {
                    statusPillClass = 'fg-pill-outline';
                    statusContent = getPaymentUiLabel(row.statutPaiementUi);
                  } else {
                    statusPillClass = 'fg-pill-pale-orange';
                    statusContent = getPaymentUiLabel(row.statutPaiementUi);
                  }

                  const isGratuit = row.statut === 'Intervention gratuite' || row.statutPaiementUi === 'intervention_gratuite';
                  const isCancelled = row.statut === 'Facturation annulée' || row.statut === 'Intervention annulée' || row.statutPaiementUi === 'facturation_annulee';
                  const rowBgColor = isGratuit ? '#f0fdf4' : (isCancelled ? '#fef2f2' : undefined);
                  return (
                    <tr key={row.missionNo} style={{ backgroundColor: rowBgColor }}>
                      <td className="fw-bold" style={{ color: '#334155' }}>{row.commercialName || '—'}</td>
                      <td className="fw-bold fg-mission-no">{row.missionNo}</td>
                      <td>{row.date || '—'}</td>
                      <td style={{ lineHeight: '1.3' }}>
                        {row.clientId ? (
                          <button type="button" style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontWeight: 800, color: '#0f5f5b', textAlign: 'left', fontSize: '1rem' }} onClick={() => goToClientDetails(row.clientId)}>{row.client}</button>
                        ) : <strong style={{ fontWeight: 800, color: '#0f5f5b' }}>{row.client}</strong>}
                        <small style={{ color: '#94a3b8', fontSize: '0.85rem', display: 'block' }}>{row.ville}</small>
                      </td>
                      <td style={{ color: '#64748b', lineHeight: '1.3' }}>
                        {row.service}
                      </td>
                      <td><span className={`fg-pill ${row.segment === 'Particulier' ? 'fg-pill-outline-sky' : 'fg-pill-violet'}`}>{row.segment}</span></td>
                      <td className="fw-bold" style={{ color: ht < 0 ? '#dc2626' : '#0f5f5b' }}>
                        {row.isSubscriptionSecondary ? '—' : renderMoney(ht)}
                      </td>
                      <td style={{ color: '#0f5f5b' }}>
                        {row.isSubscriptionSecondary ? renderMoney(0) : renderMoney(tva)}
                      </td>
                      <td className="fw-bold" style={{ color: ttc < 0 ? '#dc2626' : '#0f5f5b' }}>
                        {(() => {
                          const isSub = row.frequency === 'abonnement' || row.isSubscriptionPrimary || row.isSubscriptionSecondary || Boolean(row.parentDemandeId);
                          if (isSub) {
                            if (row.isSubscriptionPrimary) {
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: '1.2' }}>
                                  <span>{renderMoney(ttc)}</span>
                                  <span style={{ fontSize: '0.8rem', color: '#0f5f5b', fontWeight: 600 }}>Abonnement</span>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{row.subscriptionRank || 1}/{row.subscriptionDenominator || 4}</span>
                                </div>
                              );
                            } else {
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: '1.2' }}>
                                  <span style={{ fontSize: '0.85rem', color: '#0f5f5b', fontWeight: 600 }}>Abonnement</span>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{row.subscriptionRank || 2}/{row.subscriptionDenominator || 4}</span>
                                </div>
                              );
                            }
                          }
                          return renderMoney(ttc);
                        })()}
                      </td>
                      <td style={{ color: '#64748b' }}>{row.modePaiementReel || row.modePaiement || '—'}</td>
                      <td className="fw-bold" style={{ color: '#059669' }}>
                        {row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 && paye === 0 ? '—' : renderMoney(paye))}
                      </td>
                      <td className="fw-bold" style={{ color: '#d97706' }}>
                        {row.isSubscriptionSecondary ? '—' : (Math.abs(ecart) < 0.01 ? '—' : renderMoney(ecart))}
                      </td>
                      <td>
                        <span className={`fg-pill ${statusPillClass}`} style={{ textAlign: 'left', display: 'inline-block', lineHeight: '1.3', border: 'none', padding: '0.35rem 0.55rem' }}>
                          {statusContent}
                        </span>
                      </td>
                      <td style={{ color: '#64748b' }}>{row.datePaiement || '—'}</td>
                      <td style={{ textAlign: 'center' }}>
                        <label className="fg-select-wrap fg-compact-select">
                          <select
                            className={`fg-status-select ${isMissionRegle(row) ? 'paid' : 'unpaid'}`}
                            value={isMissionRegle(row) ? 'Payé' : 'Non payé'}
                            onChange={(e) => void updateMissionReglementStatus(row, e.target.value as 'Payé' | 'Non payé')}
                          >
                            <option value="Non payé">Non réglé</option>
                            <option value="Payé">Réglé</option>
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </td>
                      <td style={{ color: '#64748b' }}>—</td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <button className="icon-btn" title="Voir" onClick={() => openMissionDetails(row)}><Eye size={16} color="#64748b" /></button>
                          <button className="icon-btn" title="Archiver"><Archive size={16} color="#64748b" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSuiviRows.length === 0 && (
                  <tr>
                    <td colSpan={18} className="empty-row">Aucune mission trouvée.</td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>
          <StickyHorizontalScrollbar targetRef={suiviTableWrapRef} dependencies={[filteredSuiviRows]} />
        </>
      )}

      {activeTab === 'comptes-profils' && hasPermission(user, 'consulter_comptes_profil') && (
        <>
          <section className="fg-hero">
            <div>
              <h2>Comptes Financiers des Profils</h2>
              <p>Suivi des soldes et répartitions par femme de ménage</p>
            </div>
          </section>

          <div className="fg-profile-toolbar">
            <label className="fg-search-wrap compact">
              <Search size={15} />
              <input
                type="text"
                placeholder="Rechercher un profil..."
                value={searchProfiles}
                onChange={(e) => setSearchProfiles(e.target.value)}
              />
            </label>

            <div className="fg-mode-toggle">
              <button
                type="button"
                className={displayMode === 'cards' ? 'active' : ''}
                onClick={() => setDisplayMode('cards')}
                title="Vue cartes"
              >
                <Grid3X3 size={15} />
              </button>
              <button
                type="button"
                className={displayMode === 'table' ? 'active' : ''}
                onClick={() => setDisplayMode('table')}
                title="Vue tableau"
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {displayMode === 'cards' ? (
            <div className="fg-profile-cards">
              {profileBalances.map((profile: any) => (
                <article key={profile.id} className="fg-profile-card" style={{ border: 'none', overflow: 'hidden', borderRadius: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.08), 0 0 1px rgba(0,0,0,0.1)', background: 'white' }}>
                  <header style={{ background: '#1e293b', padding: '1.25rem', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h4 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, textTransform: 'capitalize' }}>{profile.name.toLowerCase()}</h4>
                      <p style={{ margin: '4px 0 0', opacity: 0.8, fontSize: '0.95rem' }}>{profile.city}</p>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.1)', padding: '8px 16px', borderRadius: '8px', textAlign: 'center' }}>
                      <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, opacity: 0.6, marginBottom: '2px' }}>MISSIONS</span>
                      <strong style={{ fontSize: '1.25rem' }}>{profile.missions}</strong>
                    </div>
                  </header>

                  <div className="fg-modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div style={{ background: '#fff7ed', border: '1px solid #ffedd5', padding: '1rem', borderRadius: '12px' }}>
                        <span style={{ display: 'block', color: '#9a3412', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase' }}>PROFIL DOIT À L'AGENCE</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {profile.profilDoitAgence > 0 && <AlertCircle size={18} color="#ea580c" />}
                          <strong style={{ fontSize: '1.35rem', color: '#c2410c' }}>{profile.profilDoitAgence > 0 ? money(profile.profilDoitAgence) : '—'}</strong>
                        </div>
                      </div>
                      <div style={{ background: '#fff7ed', border: '1px solid #ffedd5', padding: '1rem', borderRadius: '12px' }}>
                        <span style={{ display: 'block', color: '#9a3412', fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase' }}>AGENCE DOIT AU PROFIL</span>
                        <strong style={{ fontSize: '1.35rem', color: '#c2410c' }}>{profile.agenceDoitProfil > 0 ? money(profile.agenceDoitProfil) : '—'}</strong>
                      </div>
                    </div>

                    <div className="fg-metric-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                      <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <TrendingUp size={18} color="#64748b" />
                        <div>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>CA total généré</span>
                          <strong style={{ fontSize: '1rem', color: '#1e293b' }}>{money(profile.caTotal)}</strong>
                        </div>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Building2 size={18} color="#64748b" />
                        <div>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>Part agence cumulée</span>
                          <strong style={{ fontSize: '1rem', color: '#1e293b' }}>{money(profile.partAgence)}</strong>
                        </div>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <User size={18} color="#64748b" />
                        <div>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>Part profil cumulée</span>
                          <strong style={{ fontSize: '1rem', color: '#1e293b' }}>{money(profile.partProfil)}</strong>
                        </div>
                      </div>
                      <div style={{ background: '#fff1f2', border: '1px solid #ffe4e6', padding: '0.85rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <AlertTriangle size={18} color="#e11d48" />
                        <div>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#9f1239', fontWeight: 700 }}>TOTAL FACT. ANNULÉE</span>
                          <strong style={{ fontSize: '1rem', color: '#be123c' }}>{money(profile.factAnnulee)}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Profil</th>
                    <th>Missions</th>
                    <th>CA généré</th>
                    <th>Part agence</th>
                    <th>Part profil</th>
                    <th>Versé au profil</th>
                    <th>Reçu du profil</th>
                    <th>Solde</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {profileBalances.map((profile) => (
                    <tr key={profile.id}>
                      <td>
                        {profile.key.startsWith('agent-') ? (
                          <button type="button" className="fg-link-btn" onClick={() => goToProfilDetails(profile.id)}>{profile.name}</button>
                        ) : <strong>{profile.name}</strong>}
                        <small>{profile.city} - {profile.phone}</small>
                      </td>
                      <td>{profile.missions}</td>
                      <td className="fw-semibold">{money(profile.caTotal)}</td>
                      <td className="fg-text-green fw-semibold">{money(profile.partAgence)}</td>
                      <td className="fg-text-blue fw-semibold">{money(profile.partProfil)}</td>
                      <td>{money(profile.verseAuProfil)}</td>
                      <td>{money(profile.recuDuProfil)}</td>
                      <td><span className="fg-pill fg-pill-soft-blue">À verser {money(profile.solde)}</span></td>
                      <td>
                        <button
                          className="icon-btn"
                          title="Voir"
                          onClick={() => openProfileAccountDetails(profile)}
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {selectedProfileAccount && (
        <div className="fg-profile-modal-overlay" onClick={closeProfileAccountDetails}>
          <div className="fg-profile-modal" onClick={(e) => e.stopPropagation()}>
            <header className="fg-profile-modal-header">
              <h3>Compte financier — {selectedProfileAccount.name}</h3>
              <button type="button" className="fg-profile-modal-close" onClick={closeProfileAccountDetails}>
                <X size={16} />
              </button>
            </header>

            <div className="fg-profile-modal-body">
              <div className="fg-profile-kpis-grid">
                <article className="fg-profile-kpi-card">
                  <p>Missions</p>
                  <strong>{selectedProfileAccount.missions}</strong>
                </article>
                <article className="fg-profile-kpi-card">
                  <p>CA généré</p>
                  <strong>{money(selectedProfileAccount.caTotal)}</strong>
                </article>
                <article className="fg-profile-kpi-card">
                  <p>Part agence</p>
                  <strong className="fg-text-green">{money(selectedProfileAccount.partAgence)}</strong>
                </article>
                <article className="fg-profile-kpi-card">
                  <p>Part profil</p>
                  <strong className="fg-text-blue">{money(selectedProfileAccount.partProfil)}</strong>
                </article>
              </div>

              <section className="fg-profile-current-balance">
                <div>
                  <h4>Solde actuel</h4>
                  <p>
                    {selectedProfileAccount.solde >= 0
                      ? "L'agence doit de l'argent au profil"
                      : 'Le profil doit de l\'argent a l\'agence'}
                  </p>
                </div>
                <strong>{money(Math.abs(selectedProfileAccount.solde))}</strong>
              </section>

              <div className="table-wrapper fg-profile-detail-table-wrap">
                <table className="data-table fg-profile-detail-table">
                  <thead>
                    <tr>
                      <th>N°</th>
                      <th>Date</th>
                      <th>Client</th>
                      <th>Montant</th>
                      <th>Encaissé par</th>
                      <th>Paiement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedProfileMissions.map((mission) => (
                      <tr key={mission.missionNo}>
                        <td>{shortMissionNo(mission.missionNo)}</td>
                        <td>{mission.date}</td>
                        <td>
                          {mission.clientId ? (
                            <button type="button" className="fg-link-btn" onClick={() => goToClientDetails(mission.clientId)}>{mission.client}</button>
                          ) : mission.client}
                        </td>
                        <td className="fw-semibold">{money(mission.montant)}</td>
                        <td>
                          <span className="fg-pill fg-pill-outline">{mission.encaissePar}</span>
                        </td>
                        <td>
                          <span className={paiementClass(mission.paiement)}>{paiementLabel(mission.paiement)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNewMissionModal && (
        <div className="fg-modal-overlay" onClick={closeMissionModal}>
          <div className="fg-modal" onClick={(e) => e.stopPropagation()}>
            <header className="fg-modal-header">
              <div>
                <h3>Nouvelle mission</h3>
                <p>Remplissez les informations de la mission</p>
              </div>
              <button type="button" className="fg-modal-close" onClick={closeMissionModal}>
                <X size={16} />
              </button>
            </header>

            <div className="fg-modal-body">
              <div className="fg-entry-mode">
                <button
                  type="button"
                  className={entryMode === 'demande' ? 'active' : ''}
                  onClick={() => {
                    setEntryMode('demande');
                    setIsSourceOpen(false);
                    setIsEncaissementOpen(false);
                  }}
                >
                  Depuis une demande
                </button>
                <button
                  type="button"
                  className={entryMode === 'manuel' ? 'active' : ''}
                  onClick={() => {
                    setEntryMode('manuel');
                    setIsSourceOpen(false);
                    setIsEncaissementOpen(false);
                  }}
                >
                  Saisie manuelle
                </button>
              </div>

              {entryMode === 'demande' ? (
                <>
                  <div className="fg-modal-field">
                    <label>Demande source</label>
                    <div className="fg-custom-select">
                      <button
                        type="button"
                        className="fg-custom-select-trigger"
                        onClick={() => {
                          setIsSourceOpen((prev) => !prev);
                          setIsEncaissementOpen(false);
                        }}
                      >
                        <span>{selectedSource}</span>
                        <ChevronDown size={15} />
                      </button>
                      {isSourceOpen && (
                        <div className="fg-custom-select-menu">
                          {missionSourceOptions.map((option) => (
                            <button
                              key={option}
                              type="button"
                              className={`fg-custom-select-item ${selectedSource === option ? 'selected' : ''}`}
                              onClick={() => {
                                setSelectedSource(option);
                                setIsSourceOpen(false);
                              }}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="fg-modal-field">
                    <label>Profil assigné</label>
                    <label className="fg-select-wrap">
                      <select value={selectedProfile} onChange={(e) => setSelectedProfile(e.target.value)}>
                        <option>Choisir un profil (optionnel)</option>
                        {missionProfileOptions.map((profile) => (
                          <option key={profile} value={profile}>{profile}</option>
                        ))}
                      </select>
                      <ChevronDown size={14} />
                    </label>
                  </div>

                  <div className="fg-modal-field fg-short-field">
                    <label>Commission agence (%)</label>
                    <input value={commission} onChange={(e) => setCommission(e.target.value)} />
                  </div>

                  <div className="fg-two-col-fields">
                    <div className="fg-modal-field">
                      <label>Mode de paiement prévu</label>
                      <label className="fg-select-wrap">
                        <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                          {missionPaymentModes.map((mode) => (
                            <option key={mode} value={mode}>{mode}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>

                    <div className="fg-modal-field">
                      <label>Statut mission</label>
                      <label className="fg-select-wrap">
                        <select value={missionStatus} onChange={(e) => setMissionStatus(e.target.value)}>
                          {missionStatusOptions.map((status) => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="fg-two-col-fields">
                    <div className="fg-modal-field">
                      <label>Date intervention</label>
                      <div className="fg-input-with-icon">
                        <input
                          placeholder="jj/mm/aaaa"
                          value={manualDateIntervention}
                          onChange={(e) => setManualDateIntervention(e.target.value)}
                        />
                        <Calendar size={14} />
                      </div>
                    </div>
                    <div className="fg-modal-field">
                      <label>Profil</label>
                      <label className="fg-select-wrap">
                        <select value={manualProfileType} onChange={(e) => setManualProfileType(e.target.value)}>
                          {profileTypeOptions.map((type) => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                  </div>

                  <div className="fg-modal-field">
                    <label>Nom du client</label>
                    <input
                      placeholder="Nom complet du client"
                      value={manualClientName}
                      onChange={(e) => setManualClientName(e.target.value)}
                    />
                  </div>

                  <div className="fg-modal-field">
                    <label>Ville</label>
                    <input value={manualCity} onChange={(e) => setManualCity(e.target.value)} />
                  </div>

                  <div className="fg-two-col-fields">
                    <div className="fg-modal-field">
                      <label>Type de service</label>
                      <label className="fg-select-wrap">
                        <select
                          value={manualServiceType}
                          onChange={(e) => setManualServiceType(e.target.value)}
                        >
                          {availableManualServices.map((service) => (
                            <option key={service} value={service}>{service}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                    <div className="fg-modal-field">
                      <label>Segment</label>
                      <label className="fg-select-wrap">
                        <select
                          value={manualSegment}
                          onChange={(e) => {
                            const nextSegment = e.target.value as 'Particulier' | 'Entreprise';
                            setManualSegment(nextSegment);
                            setManualServiceType(servicesBySegment[nextSegment][0]);
                          }}
                        >
                          {segmentOptions.map((segment) => (
                            <option key={segment} value={segment}>{segment}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                  </div>

                  <div className="fg-modal-field">
                    <label>Profil assigné</label>
                    <label className="fg-select-wrap">
                      <select value={selectedProfile} onChange={(e) => setSelectedProfile(e.target.value)}>
                        <option>Choisir un profil (optionnel)</option>
                        {missionProfileOptions.map((profile) => (
                          <option key={profile} value={profile}>{profile}</option>
                        ))}
                      </select>
                      <ChevronDown size={14} />
                    </label>
                  </div>

                  <div className="fg-two-col-fields">
                    <div className="fg-modal-field">
                      <label>Montant total (MAD)</label>
                      <input value={manualAmount} onChange={(e) => setManualAmount(e.target.value)} />
                    </div>
                    <div className="fg-modal-field">
                      <label>Commission agence (%)</label>
                      <input value={commission} onChange={(e) => setCommission(e.target.value)} />
                    </div>
                  </div>

                  <div className="fg-two-col-fields">
                    <div className="fg-modal-field">
                      <label>Mode de paiement prévu</label>
                      <label className="fg-select-wrap">
                        <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                          {missionPaymentModes.map((mode) => (
                            <option key={mode} value={mode}>{mode}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                    <div className="fg-modal-field">
                      <label>Statut mission</label>
                      <label className="fg-select-wrap">
                        <select value={missionStatus} onChange={(e) => setMissionStatus(e.target.value)}>
                          {missionStatusOptions.map((status) => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                        <ChevronDown size={14} />
                      </label>
                    </div>
                  </div>
                </>
              )}

              <div className="fg-modal-field">
                <label>Encaissement par</label>
                <div className="fg-custom-select">
                  <button
                    type="button"
                    className="fg-custom-select-trigger"
                    onClick={() => {
                      setIsEncaissementOpen((prev) => !prev);
                      setIsSourceOpen(false);
                    }}
                  >
                    <span>{encaissementPar}</span>
                    <ChevronDown size={15} />
                  </button>
                  {isEncaissementOpen && (
                    <div className="fg-custom-select-menu compact">
                      {encaissementOptions.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className={`fg-custom-select-item ${encaissementPar === option ? 'selected' : ''}`}
                          onClick={() => {
                            setEncaissementPar(option);
                            setIsEncaissementOpen(false);
                          }}
                        >
                          {encaissementPar === option ? <Check size={15} /> : <span className="fg-check-placeholder" />}
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="fg-modal-footer">
              <button type="button" className="btn btn-secondary" onClick={closeMissionModal}>Annuler</button>
              <button type="button" className="btn btn-primary">Créer la mission</button>
            </footer>
          </div>
        </div>
      )}

      {selectedMission && (
        <div className="fg-mission-modal-overlay" onClick={closeMissionDetails}>
          <div className="fg-mission-modal" onClick={(e) => e.stopPropagation()}>
            <header className="fg-mission-header">
              <div>
                <div className="fg-mission-top-row">
                  <span className="fg-mission-ref">{selectedMission.missionNo}</span>
                  <span className={statutClass(selectedMission.statut)}>{selectedMission.statut}</span>
                </div>
                <h3>{selectedMission.client}</h3>
                <div className="fg-mission-meta">
                  <span><Calendar size={13} /> {selectedMission.date}</span>
                  <span><MapPin size={13} /> {selectedMission.ville}</span>
                  <span><User size={13} /> {selectedMission.profil}</span>
                </div>
              </div>
              <button type="button" className="fg-modal-close" onClick={closeMissionDetails}>
                <X size={16} />
              </button>
            </header>

            <div className="fg-mission-kpis">
              <div>
                <p>Montant HT</p>
                <strong style={{ color: modalHt < 0 ? '#dc2626' : undefined }}>{money(modalHt)}</strong>
              </div>
              <div>
                <p>TVA</p>
                <strong className="fg-text-orange">{money(modalTva)}</strong>
              </div>
              <div>
                <p>Montant TTC</p>
                <strong className={modalTtc < 0 ? undefined : 'fg-text-blue'} style={{ color: modalTtc < 0 ? '#dc2626' : undefined }}>{money(modalTtc)}</strong>
              </div>
              <div>
                <p>Commission</p>
                <strong>{selectedMission.statut === 'Facturation annulée' || selectedMission.statut === 'Intervention gratuite' || selectedMission.montant === 0 ? '0%' : Math.round((selectedMission.partAgence / selectedMission.montant) * 100) + '%'}</strong>
              </div>
            </div>

            <div className="fg-mission-tabs">
              <button className={missionDetailTab === 'infos' ? 'active' : ''} onClick={() => setMissionDetailTab('infos')}>Informations</button>
              <button className={missionDetailTab === 'paiement' ? 'active' : ''} onClick={() => setMissionDetailTab('paiement')}>Paiement</button>
              <button className={missionDetailTab === 'repartition' ? 'active' : ''} onClick={() => setMissionDetailTab('repartition')}>Répartition interne</button>
            </div>

            <div className="fg-mission-content">
              {missionDetailTab === 'infos' && (
                <>
                  <div className="fg-mission-info-grid">
                    <div className="fg-mission-info-card">
                      <span>Commercial</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <strong>{selectedMission.commercialName || '—'}</strong>
                        <button
                          className="fg-btn-mini"
                          onClick={() => {
                            // On ouvre la modale de modification directement
                            openMissionEditModal(selectedMission);
                          }}
                          title="Modifier le commercial"
                          style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center' }}
                        >
                          <Pencil size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="fg-mission-info-card"><span>Type de service</span><strong>{selectedMission.service}</strong></div>
                    <div className="fg-mission-info-card"><span>Segment</span><strong>{selectedMission.segment}</strong></div>
                    <div className="fg-mission-info-card"><span>Mode de paiement</span><strong>{selectedMission.modePaiement}</strong></div>
                    <div className="fg-mission-info-card"><span>Encaissement par</span><strong>{selectedMission.encaissePar === 'Agence' ? "L'agence" : 'Le profil'}</strong></div>
                    <div className="fg-mission-info-card"><span>Profil assigné</span><strong>{selectedMission.profil}</strong></div>
                  </div>
                  <div className="fg-mission-status-box">
                    <p>Statut paiement</p>
                    <div>
                      <span className={`fg-pill ${modalStatusPillClass}`} style={{ border: 'none', padding: '0.35rem 0.55rem' }}>
                        {modalStatusContent}
                      </span>
                      <span>Encaissé : {money(modalPaye)} / {money(modalTtc)}</span>
                    </div>
                  </div>
                </>
              )}

              {missionDetailTab === 'paiement' && (
                <div className="fg-mission-info-grid two-col">
                  <div className="fg-mission-info-card"><span>Montant payé</span><strong style={{ color: modalPaye < 0 ? '#dc2626' : undefined }}>{money(modalPaye)}</strong></div>
                  <div className="fg-mission-info-card"><span>Reste à payer</span><strong className="fg-text-orange">{money(Math.abs(modalEcart) > 0.009 ? modalEcart : 0)}</strong></div>
                  <div className="fg-mission-info-card"><span>Statut du paiement</span><strong>{modalStatusContent}</strong></div>
                  <div className="fg-mission-info-card"><span>Mode de paiement</span><strong>{selectedMission.modePaiementReel ?? '—'}</strong></div>
                  <div className="fg-mission-info-card"><span>Date de paiement</span><strong>{selectedMission.datePaiement ?? '—'}</strong></div>
                  {isProfilPayeClient && (
                    <div className="fg-mission-info-card" style={{ gridColumn: 'span 2', borderLeft: '3px solid #e11d48', background: 'rgba(225, 29, 72, 0.05)' }}>
                      <span>Reste à reverser par le délégué à l'agence</span>
                      <strong style={{ color: selectedMission.partAgenceReversee ? '#10b981' : '#f43f5e' }}>
                        {selectedMission.partAgenceReversee ? '0,00 DH (Déjà reversé)' : `${money(selectedMission.partAgence)} (Non reversé)`}
                      </strong>
                    </div>
                  )}
                  {isAgencePayeeClient && (
                    <div className="fg-mission-info-card" style={{ gridColumn: 'span 2', borderLeft: '3px solid #6366f1', background: 'rgba(99, 102, 241, 0.05)' }}>
                      <span>Reste à verser au profil par l'agence</span>
                      <strong style={{ color: selectedMission.partProfilVersee ? '#10b981' : '#f43f5e' }}>
                        {selectedMission.partProfilVersee ? `${money(modalPartProfil)} (Déjà versé)` : `${money(modalPartProfil)} (Non versé)`}
                      </strong>
                    </div>
                  )}
                  <div className="fg-mission-info-card" style={{ gridColumn: 'span 2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(15, 95, 91, 0.05)', border: '1px solid rgba(15, 95, 91, 0.2)' }}>
                    <div>
                      <span>Règlement FDM (Interne)</span>
                      <strong style={{ color: isMissionRegle(selectedMission) ? '#10b981' : '#f43f5e', marginTop: '4px', display: 'block' }}>
                        {isMissionRegle(selectedMission) ? 'Réglé' : 'Non réglé'}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className={`btn ${isMissionRegle(selectedMission) ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ fontSize: '0.85rem', padding: '6px 14px' }}
                      onClick={async () => {
                        const next = isMissionRegle(selectedMission) ? 'Non payé' : 'Payé';
                        await updateMissionReglementStatus(selectedMission, next);
                        setSelectedMission((prev) => prev ? {
                          ...prev,
                          partProfilVersee: next === 'Payé',
                          partAgenceReversee: next === 'Payé',
                          reglementInterne: next === 'Payé' ? 'Réglé' : 'Non réglé'
                        } : null);
                      }}
                    >
                      {isMissionRegle(selectedMission) ? 'Marquer non réglé' : 'Marquer comme réglé'}
                    </button>
                  </div>
                </div>
              )}

              {missionDetailTab === 'repartition' && (
                <>
                  <div className="fg-mission-share-grid">
                    <div className="fg-mission-share-card agency"><span>Part agence</span><strong>{money(selectedMission.partAgence)}</strong></div>
                    <div className="fg-mission-share-card profile"><span>Part profil {selectedMission.parts_repartition && selectedMission.parts_repartition.length > 1 ? '(Total)' : ''}</span><strong>{money(modalPartProfil)}</strong></div>
                  </div>
                  <div className="fg-mission-internal-box" style={{ padding: '1rem', border: '1px solid #1E293B', borderRadius: '4px', marginTop: '1rem' }}>
                    <h4>Répartition et encaissement</h4>
                    {selectedMission.parts_repartition && selectedMission.parts_repartition.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                        {selectedMission.parts_repartition.map((p, idx) => {
                          const agentName = p.profile_name || agents.find(a => a.id === Number(p.profile_id))?.full_name || agents.find(a => a.id === Number(p.profile_id)) ? `${agents.find(a => a.id === Number(p.profile_id))?.first_name} ${agents.find(a => a.id === Number(p.profile_id))?.last_name}` : `Profil ${p.profile_id}`;
                          const isDelegate = p.is_delegate || idx === 0;
                          const isPartProfilPaid = isProfilPayeClient ? true : p.part_profil_versee;
                          const partProfilStatusText = isProfilPayeClient ? 'Déjà encaissée' : (isPartProfilPaid ? 'Versée' : 'Non versée');
                          const partProfilStatusColor = isPartProfilPaid ? '#10b981' : '#f43f5e';
                          const isPartAgencePaid = p.part_agence_reversee ?? selectedMission.partAgenceReversee;

                          const totalPartsAmount = selectedMission.parts_repartition ? selectedMission.parts_repartition.reduce((s: number, partItem: any) => s + Number(partItem.amount || 0), 0) : 0;
                          const partAmount = totalPartsAmount > 0 ? Number(p.amount || 0) : (modalPartProfil / (selectedMission.parts_repartition?.length || 1));

                          return (
                            <div key={idx} style={{ padding: '0.75rem', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                  <p style={{ margin: 0, fontWeight: 'bold' }}>{agentName}</p>
                                  <p style={{ margin: 0, fontSize: '0.85em', color: '#94a3b8' }}>Montant: {money(partAmount)}</p>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <p style={{ margin: 0, fontSize: '0.85em', color: partProfilStatusColor }}>
                                    {partProfilStatusText}
                                  </p>
                                  <p style={{ margin: 0, fontSize: '0.85em', color: '#94a3b8' }}>
                                    {p.date_versement_profil ? p.date_versement_profil : '—'}
                                  </p>
                                </div>
                              </div>
                              {isProfilPayeClient && isDelegate && (
                                <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontSize: '0.85em', color: '#94a3b8' }}>Part agence à reverser : <strong>{money(selectedMission.partAgence)}</strong></span>
                                  <span style={{ fontSize: '0.85em', color: isPartAgencePaid ? '#10b981' : '#f43f5e', fontWeight: 'bold' }}>
                                    {isPartAgencePaid ? 'Reversée' : 'Non reversée'}
                                  </span>
                                </div>
                              )}
                              {isAgencePayeeClient && (
                                <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontSize: '0.85em', color: '#94a3b8' }}>Part profil à verser par l'agence : <strong>{money(partAmount)}</strong></span>
                                  <span style={{ fontSize: '0.85em', color: isPartProfilPaid ? '#10b981' : '#f43f5e', fontWeight: 'bold' }}>
                                    {isPartProfilPaid ? 'Versée' : 'Non versée'}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: (isProfilPayeClient || isAgencePayeeClient) ? '1fr 1fr 1.2fr' : '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                        <div><p style={{ margin: 0, color: '#94a3b8' }}>Paiement encaissé par</p><strong style={{ color: '#fff' }}>{isProfilPayeClient ? 'Le profil (Délégué)' : isAgencePayeeClient ? "L'agence" : (selectedMission.encaissePar === 'Agence' ? "L'agence" : 'Le profil')}</strong></div>
                        <div>
                          <p style={{ margin: 0, color: '#94a3b8' }}>Part profil versée</p>
                          <strong style={{ color: isProfilPayeClient || selectedMission.partProfilVersee ? '#10b981' : '#fff' }}>
                            {isProfilPayeClient ? 'Déjà encaissée' : (selectedMission.partProfilVersee ? 'Oui' : 'Non')}
                          </strong>
                        </div>
                        {isProfilPayeClient ? (
                          <div>
                            <p style={{ margin: 0, color: '#94a3b8' }}>Part agence reversée ({money(selectedMission.partAgence)})</p>
                            <strong style={{ color: selectedMission.partAgenceReversee ? '#10b981' : '#f43f5e' }}>
                              {selectedMission.partAgenceReversee ? 'Reversée' : 'Non reversée'}
                            </strong>
                          </div>
                        ) : isAgencePayeeClient ? (
                          <div>
                            <p style={{ margin: 0, color: '#94a3b8' }}>Part profil versée ({money(modalPartProfil)})</p>
                            <strong style={{ color: selectedMission.partProfilVersee ? '#10b981' : '#f43f5e' }}>
                              {selectedMission.partProfilVersee ? 'Versée' : 'Non versée'}
                            </strong>
                          </div>
                        ) : (
                          <div><p style={{ margin: 0, color: '#94a3b8' }}>Date versement profil</p><strong style={{ color: '#fff' }}>{selectedMission.dateVersementProfil ?? '—'}</strong></div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

            </div>

            <footer className="fg-mission-footer">
              {hasPermissionWithContext(user, 'modifier_facture', selectedMission?.originalDemande) && (
                <button type="button" className="btn btn-secondary" onClick={() => openMissionEditModal()}>Modifier</button>
              )}
              {selectedMission?.demandeId && (
                hasPermissionWithContext(user, 'editer_besoin_facture', selectedMission?.originalDemande) ||
                hasPermissionWithContext(user, 'editer_besoin', selectedMission?.originalDemande) ||
                hasPermissionWithContext(user, 'editer_besoin_agence', selectedMission?.originalDemande) ||
                hasPermissionWithContext(user, 'modifier_facture', selectedMission?.originalDemande) ||
                hasPermission(user, 'modifier_demande')
              ) && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => {
                    closeMissionDetails();
                    navigate(`/?edit=${selectedMission.demandeId}`);
                  }}
                >
                  <Pencil size={14} /> Éditer le besoin
                </button>
              )}
              {hasPermissionWithContext(user, 'generer_facture', selectedMission?.originalDemande) && (
                <button type="button" className="btn btn-secondary" onClick={handleGenerateInvoicePreview} disabled={isGeneratingInvoice}>
                  {isGeneratingInvoice ? 'Génération...' : 'Générer la facture'}
                </button>
              )}
              {hasPermissionWithContext(user, 'envoi_facture_client', selectedMission?.originalDemande) && (
                <button type="button" className="btn btn-primary" onClick={handleSendInvoice} disabled={!invoicePreview || isSendingInvoice}>
                  {isSendingInvoice ? 'Envoi...' : 'Envoyer au client'}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={closeMissionDetails}>Fermer</button>
            </footer>
          </div>
        </div>
      )}

      {showInvoicePreviewPopup && invoicePreview && (
        <div className="modal-overlay z-[100]" onClick={() => setShowInvoicePreviewPopup(false)}>
          <div
            className="modal-content max-w-[1200px]"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '95%', height: '90vh', display: 'flex', flexDirection: 'column', backgroundColor: 'white', borderRadius: '8px', padding: '24px' }}
          >
            <div className="modal-header border-b-0 pb-2 mb-4 flex justify-between items-center">
              <h2 className="text-xl font-bold flex items-center gap-2 text-teal-900">
                <Eye size={24} className="text-teal-700" /> Aperçu — {invoicePreview.type === 'devis' ? 'Devis' : (invoicePreview.type === 'facture' ? 'Facture' : 'Récapitulatif')}
              </h2>
              <button className="text-slate-400 hover:text-slate-600 transition-colors" onClick={() => setShowInvoicePreviewPopup(false)}>
                <XCircle size={20} />
              </button>
            </div>

            <div className="modal-body bg-slate-800 rounded-md border border-slate-700 shadow-inner" style={{ flex: '1 1 0', minHeight: 0, overflow: 'hidden' }}>
              {invoicePreview.type === 'devis' || invoicePreview.type === 'facture' ? (
                <iframe src={invoicePreview.url} style={{ width: '100%', height: '100%', border: 'none', display: 'block' }} title="Apercu" />
              ) : (
                <div style={{ width: '100%', height: '100%', overflowY: 'auto', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px', backgroundColor: '#ffffff' }}>
                  <img src={invoicePreview.url} alt="Recapitulatif" style={{ maxWidth: '100%', width: 'auto', height: 'auto', objectFit: 'contain', boxShadow: '0 4px 24px rgba(0,0,0,0.15)', borderRadius: '8px', display: 'block' }} />
                </div>
              )}
            </div>

            <div className="modal-footer border-t-0 pt-0 mt-6 bg-white flex justify-center sm:justify-end gap-3 flex-wrap">
              <button className="btn transition-all" style={{ border: '1px solid #e2e8f0', backgroundColor: 'transparent', color: '#475569', fontWeight: 500, padding: '10px 24px', borderRadius: '6px' }} onClick={() => setShowInvoicePreviewPopup(false)}>
                Fermer
              </button>
              <a href={invoicePreview.url} download={invoicePreview.name} target="_blank" rel="noreferrer" className="btn transition-all flex items-center gap-2" style={{ backgroundColor: '#f1f5f9', color: '#0f766e', fontWeight: 500, padding: '10px 24px', borderRadius: '6px', border: 'none' }}>
                <Download size={18} /> Télécharger
              </a>
              {hasPermissionWithContext(user, 'envoi_facture_client', selectedMission?.originalDemande) && (
                <button
                  className="btn transition-all flex items-center gap-2"
                  style={{ backgroundColor: '#0f766e', color: 'white', fontWeight: 500, padding: '10px 24px', borderRadius: '6px', border: 'none', opacity: isSendingInvoice ? 0.7 : 1 }}
                  onClick={handleSendInvoice}
                  disabled={isSendingInvoice}
                >
                  {isSendingInvoice ? <RefreshCw size={18} className="animate-spin" /> : <Send size={18} />}
                  {isSendingInvoice ? 'Envoi...' : 'Envoyer au client'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showMissionEditModal && selectedMission && (
        <div className="fg-mission-modal-overlay" onClick={closeMissionEditModal}>
          <div className="fg-edit-modal" onClick={(e) => e.stopPropagation()}>
            <header className="fg-edit-header">
              <div>
                <h3>Modifier - {selectedMission.missionNo}</h3>
                <p>{selectedMission.client}</p>
              </div>
              <button type="button" className="fg-modal-close" onClick={closeMissionEditModal}>
                <X size={16} />
              </button>
            </header>

            <div className="fg-edit-body">
              {(() => {
                const ht = Number(missionEditForm.montantHt) || 0;
                const tvaRateNum = Number(missionEditForm.tvaRate) || 0;
                const tvaValue = ht * (tvaRateNum / 100);
                const ttc = ht + tvaValue;
                const montantPaye = Number(missionEditForm.montantPaye) || 0;
                const reste = Math.max(ttc - montantPaye, 0);

                return (
                  <>
                    <div className="fg-edit-summary">
                      <p>Montant HT : <strong>{money(ht)}</strong></p>
                      <p>TVA ({missionEditForm.tvaRate}%) : <strong>{money(tvaValue)}</strong></p>
                      <p>Montant TTC : <strong>{money(ttc)}</strong></p>
                      <p>Commission : <strong>{missionEditForm.commission}%</strong></p>
                    </div>

                    <div className="fg-two-col-fields">
                      <div className="fg-modal-field">
                        <label>Commercial</label>
                        <label className="fg-select-wrap">
                          <select
                            value={missionEditForm.commercialName}
                            onChange={(e) => setMissionEditForm((prev) => ({ ...prev, commercialName: e.target.value }))}
                          >
                            <option value="">Choisir un commercial</option>
                            {commerciaux.map((c) => (
                              <option key={c.id} value={c.full_name || `${c.first_name} ${c.last_name}`}>
                                {c.full_name || `${c.first_name} ${c.last_name}`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </div>
                      <div className="fg-modal-field">
                        <label>TVA %</label>
                        <input
                          type="number"
                          value={missionEditForm.tvaRate}
                          onChange={(e) => setMissionEditForm((prev) => ({ ...prev, tvaRate: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div className="fg-modal-field">
                      <label>Commentaire</label>
                      <textarea
                        className="fg-edit-textarea"
                        style={{ width: '100%', minHeight: '80px', padding: '0.6rem', borderRadius: '8px', border: '1px solid #d4e2e0' }}
                        value={missionEditForm.commentaire}
                        onChange={(e) => setMissionEditForm((prev) => ({ ...prev, commentaire: e.target.value }))}
                        placeholder="Commentaire sur la facture..."
                      />
                    </div>

                    <div className="fg-edit-section-title">💳 Paiement</div>
                    <div className="fg-two-col-fields">
                      <div className="fg-modal-field">
                        <label>Montant payé</label>
                        <input
                          type="number"
                          value={missionEditForm.montantPaye}
                          onChange={(e) => setMissionEditForm((prev) => ({ ...prev, montantPaye: e.target.value }))}
                        />
                        <div style={{ color: '#c27803', fontSize: '0.85rem', fontWeight: '600', marginTop: '4px' }}>
                          Reste : {money(reste)}
                        </div>
                      </div>
                      <div className="fg-modal-field">
                        <label>Mode de paiement</label>
                        <label className="fg-select-wrap">
                          <select
                            value={missionEditForm.modePaiementReel}
                            onChange={(e) => setMissionEditForm((prev) => ({ ...prev, modePaiementReel: e.target.value }))}
                          >
                            {missionPaymentModes.map((mode) => (
                              <option key={mode} value={mode}>{mode}</option>
                            ))}
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="fg-two-col-fields">
                <div className="fg-modal-field">
                  <label>Date de paiement</label>
                  <div className="fg-input-with-icon">
                    <input
                      type="date"
                      value={missionEditForm.datePaiement}
                      onChange={(e) => setMissionEditForm((prev) => ({ ...prev, datePaiement: e.target.value }))}
                    />
                    <Calendar size={14} />
                  </div>
                </div>
                <div className="fg-modal-field">
                  <label>Statut de paiement</label>
                  <label className="fg-select-wrap">
                    <select
                      value={missionEditForm.statutPaiement}
                      onChange={(e) => {
                        const newStatus = e.target.value;
                        setMissionEditForm((prev) => {
                          const updated = { ...prev, statutPaiement: newStatus };
                          if (newStatus === 'Profil payé / Client') {
                            updated.encaissePar = 'Profil';
                            updated.partProfilVersee = 'Oui';
                            updated.partAgenceReversee = 'Oui';
                            const sharedDate = prev.datePaiement || getISODateLocal(new Date());
                            updated.dateVersementProfil = sharedDate;
                            updated.dateRemiseAgence = sharedDate;
                            if (updated.partsRepartition) {
                              updated.partsRepartition = updated.partsRepartition.map((p, idx) => {
                                const isDel = p.is_delegate || (updated.partsRepartition!.every((x: any) => !x.is_delegate) && idx === 0);
                                return {
                                  ...p,
                                  part_profil_versee: true,
                                  date_versement_profil: sharedDate,
                                  ...(isDel ? {
                                    part_agence_reversee: true,
                                    date_remise_agence: sharedDate,
                                    part_agence_amount: p.part_agence_amount || Number(prev.partAgence || selectedMission?.partAgence || 0),
                                  } : {}),
                                };
                              });
                            }
                          } else if (newStatus === 'Agence payée / Client') {
                            updated.encaissePar = 'Agence';
                            updated.partProfilVersee = 'Oui';
                            updated.partAgenceReversee = 'Oui';
                            const sharedDate = prev.datePaiement || getISODateLocal(new Date());
                            updated.dateVersementProfil = sharedDate;
                            updated.dateRemiseAgence = sharedDate;
                            if (updated.partsRepartition) {
                              updated.partsRepartition = updated.partsRepartition.map((p, idx) => {
                                const isDel = p.is_delegate || (updated.partsRepartition!.every((x: any) => !x.is_delegate) && idx === 0);
                                return {
                                  ...p,
                                  part_profil_versee: true,
                                  date_versement_profil: sharedDate,
                                  ...(isDel ? {
                                    part_agence_reversee: true,
                                    date_remise_agence: sharedDate,
                                    part_agence_amount: p.part_agence_amount || Number(prev.partAgence || selectedMission?.partAgence || 0),
                                  } : {}),
                                };
                              });
                            }
                          } else if (newStatus === 'Payé') {
                            updated.partProfilVersee = 'Oui';
                            updated.partAgenceReversee = 'Oui';
                            const sharedDate = prev.datePaiement || getISODateLocal(new Date());
                            updated.dateVersementProfil = sharedDate;
                            updated.dateRemiseAgence = sharedDate;
                            if (updated.partsRepartition) {
                              updated.partsRepartition = updated.partsRepartition.map((p, idx) => {
                                const isDel = p.is_delegate || (updated.partsRepartition!.every((x: any) => !x.is_delegate) && idx === 0);
                                return {
                                  ...p,
                                  part_profil_versee: true,
                                  date_versement_profil: sharedDate,
                                  ...(isDel ? {
                                    part_agence_reversee: true,
                                    date_remise_agence: sharedDate,
                                    part_agence_amount: p.part_agence_amount || Number(prev.partAgence || selectedMission?.partAgence || 0),
                                  } : {}),
                                };
                              });
                            }
                          }
                          return updated;
                        });
                      }}
                    >
                      {paymentStatusOptions.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </label>
                </div>
              </div>

              <div className="fg-modal-field">
                <label>Justificatif</label>
                <label className="fg-file-input">
                  <input
                    type="file"
                    onChange={(e) => {
                      const name = e.target.files?.[0]?.name ?? 'Aucun fichier choisi';
                      setMissionEditForm((prev) => ({ ...prev, justificatifName: name }));
                    }}
                  />
                  <span className="fg-file-input-btn">Choisir un fichier</span>
                  <span className="fg-file-input-name">{missionEditForm.justificatifName}</span>
                </label>
              </div>

              <div className="fg-edit-section-title">🔁 Répartition interne</div>
              {missionEditForm.partsRepartition && missionEditForm.partsRepartition.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '1rem' }}>
                  {missionEditForm.partsRepartition.map((part, index) => {
                    const isDelegate = part.is_delegate || (missionEditForm.partsRepartition!.every((p: any) => !p.is_delegate) && index === 0);

                    return (
                      <div key={index} style={{ border: '1px solid #e2e8f0', padding: '1rem', borderRadius: '4px' }}>
                        <div className="fg-two-col-fields">
                          <div className="fg-modal-field">
                            <label>Profil</label>
                            <input value={part.profile_name || `Profil ${part.profile_id}`} disabled />
                          </div>
                          <div className="fg-modal-field">
                            <label>Montant</label>
                            <input
                              type="number"
                              value={part.amount || 0}
                              disabled
                              onChange={(e) => {
                                const newParts = [...missionEditForm.partsRepartition!];
                                newParts[index].amount = Number(e.target.value);
                                setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                              }}
                            />
                          </div>
                        </div>
                        <div className="fg-two-col-fields">
                          <div className="fg-modal-field">
                            <label>Part profil versée ?</label>
                            <label className="fg-select-wrap">
                              <select
                                value={part.part_profil_versee ? 'Oui' : 'Non'}
                                disabled={true}
                                onChange={(e) => {
                                  const newParts = [...missionEditForm.partsRepartition!];
                                  newParts[index].part_profil_versee = e.target.value === 'Oui';
                                  if (e.target.value === 'Oui' && !newParts[index].date_versement_profil) {
                                    newParts[index].date_versement_profil = getISODateLocal(new Date());
                                  }
                                  setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                                }}
                              >
                                <option value="Oui">Oui</option>
                                <option value="Non">Non</option>
                              </select>
                              <ChevronDown size={14} />
                            </label>
                          </div>
                          <div className="fg-modal-field">
                            <label>Date versement</label>
                            <div className="fg-input-with-icon">
                              <input
                                type="date"
                                value={part.date_versement_profil || ''}
                                disabled={true}
                                onChange={(e) => {
                                  const newParts = [...missionEditForm.partsRepartition!];
                                  newParts[index].date_versement_profil = e.target.value;
                                  setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                                }}
                              />
                              <Calendar size={14} />
                            </div>
                          </div>
                        </div>

                        {isDelegate && (
                          <div style={{ marginTop: '0.5rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.5rem' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
                              <div className="fg-modal-field">
                                <label>Part agence reversée ?</label>
                                <label className="fg-select-wrap">
                                  <select
                                    value={part.part_agence_reversee ? 'Oui' : 'Non'}
                                    disabled={true}
                                    onChange={(e) => {
                                      const newParts = [...missionEditForm.partsRepartition!];
                                      const isYes = e.target.value === 'Oui';
                                      newParts[index].part_agence_reversee = isYes;
                                      if (isYes) {
                                        if (!newParts[index].date_remise_agence) {
                                          newParts[index].date_remise_agence = getISODateLocal(new Date());
                                        }
                                        if (!newParts[index].part_agence_amount) {
                                          newParts[index].part_agence_amount = Number(missionEditForm.partAgence || selectedMission?.partAgence || 0);
                                        }
                                      }
                                      setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                                    }}
                                  >
                                    <option value="Oui">Oui</option>
                                    <option value="Non">Non</option>
                                  </select>
                                  <ChevronDown size={14} />
                                </label>
                              </div>
                              <div className="fg-modal-field">
                                <label>Montant part agence</label>
                                <input
                                  type="number"
                                  value={part.part_agence_amount || 0}
                                  disabled
                                  onChange={(e) => {
                                    const newParts = [...missionEditForm.partsRepartition!];
                                    newParts[index].part_agence_amount = Number(e.target.value);
                                    setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                                  }}
                                />
                              </div>
                              <div className="fg-modal-field">
                                <label>Date remise à l'agence</label>
                                <div className="fg-input-with-icon">
                                  <input
                                    type="date"
                                    value={part.date_remise_agence || ''}
                                    disabled={true}
                                    onChange={(e) => {
                                      const newParts = [...missionEditForm.partsRepartition!];
                                      newParts[index].date_remise_agence = e.target.value;
                                      setMissionEditForm(prev => ({ ...prev, partsRepartition: newParts }));
                                    }}
                                  />
                                  <Calendar size={14} />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (() => {
                return (
                  <>
                    <div className="fg-two-col-fields">
                      <div className="fg-modal-field">
                        <label>Encaissé par</label>
                        <label className="fg-select-wrap">
                          <select
                            value={missionEditForm.encaissePar}
                            disabled={true}
                            onChange={(e) => {
                              const newEnc = e.target.value as 'Agence' | 'Profil';
                              setMissionEditForm((prev) => {
                                const updated = { ...prev, encaissePar: newEnc };
                                if (newEnc === 'Profil') {
                                  updated.partProfilVersee = 'Oui';
                                  if (!updated.dateVersementProfil) {
                                    updated.dateVersementProfil = prev.datePaiement || getISODateLocal(new Date());
                                  }
                                }
                                return updated;
                              });
                            }}
                          >
                            <option value="Agence">Agence</option>
                            <option value="Profil">Profil</option>
                          </select>
                          <ChevronDown size={14} />
                        </label>
                      </div>

                      {missionEditForm.encaissePar === 'Profil' && (
                        <div className="fg-modal-field">
                          <label>Montant encaissé par le profil</label>
                          <input
                            value={missionEditForm.montantEncaisseProfil}
                            disabled={true}
                            onChange={(e) => setMissionEditForm((prev) => ({ ...prev, montantEncaisseProfil: e.target.value }))}
                          />
                        </div>
                      )}
                    </div>

                    {(missionEditForm.encaissePar === 'Profil' || missionEditForm.statutPaiement === 'Profil payé / Client') ? (
                      <>
                        {/* Profil payé / Client : profil gelé (déjà encaissé), agence éditable */}
                        <div className="fg-two-col-fields" style={{ opacity: 0.7 }}>
                          <div className="fg-modal-field">
                            <label>Part profil versée ?</label>
                            <label className="fg-select-wrap">
                              <select value="Oui" disabled>
                                <option>Oui</option>
                              </select>
                              <ChevronDown size={14} />
                            </label>
                          </div>
                          <div className="fg-modal-field">
                            <label>Date versement au profil</label>
                            <div className="fg-input-with-icon">
                              <input
                                type="date"
                                value={missionEditForm.dateVersementProfil || missionEditForm.datePaiement}
                                disabled
                              />
                              <Calendar size={14} />
                            </div>
                          </div>
                        </div>

                        <div className="fg-two-col-fields">
                          <div className="fg-modal-field">
                            <label>Part agence reversée ?</label>
                            <label className="fg-select-wrap">
                              <select
                                value={missionEditForm.partAgenceReversee}
                                disabled={true}
                                onChange={(e) => {
                                  const val = e.target.value as 'Oui' | 'Non';
                                  setMissionEditForm((prev) => ({
                                    ...prev,
                                    partAgenceReversee: val,
                                    dateRemiseAgence: val === 'Oui' ? (prev.dateRemiseAgence || getISODateLocal(new Date())) : '',
                                  }));
                                }}
                              >
                                <option value="Oui">Oui</option>
                                <option value="Non">Non</option>
                              </select>
                              <ChevronDown size={14} />
                            </label>
                          </div>
                          <div className="fg-modal-field">
                            <label>Date remise à l'agence</label>
                            <div className="fg-input-with-icon">
                              <input
                                type="date"
                                value={missionEditForm.dateRemiseAgence}
                                disabled={true}
                                onChange={(e) => setMissionEditForm((prev) => ({ ...prev, dateRemiseAgence: e.target.value }))}
                              />
                              <Calendar size={14} />
                            </div>
                          </div>
                        </div>
                      </>
                    ) : missionEditForm.statutPaiement === 'Agence payée / Client' ? (
                      <>
                        {/* Agence payée / Client : agence gelée (déjà encaissé), profil éditable */}
                        <div className="fg-two-col-fields" style={{ opacity: 0.7 }}>
                          <div className="fg-modal-field">
                            <label>Part agence reversée ?</label>
                            <label className="fg-select-wrap">
                              <select value="Oui" disabled>
                                <option>Oui</option>
                              </select>
                              <ChevronDown size={14} />
                            </label>
                          </div>
                          <div className="fg-modal-field">
                            <label>Date remise à l'agence</label>
                            <div className="fg-input-with-icon">
                              <input
                                type="date"
                                value={missionEditForm.dateRemiseAgence || missionEditForm.datePaiement}
                                disabled
                              />
                              <Calendar size={14} />
                            </div>
                          </div>
                        </div>

                        <div className="fg-two-col-fields">
                          <div className="fg-modal-field">
                            <label>Part profil versée ?</label>
                            <label className="fg-select-wrap">
                              <select
                                value={missionEditForm.partProfilVersee}
                                disabled={true}
                                onChange={(e) => {
                                  const val = e.target.value as 'Oui' | 'Non';
                                  setMissionEditForm((prev) => ({
                                    ...prev,
                                    partProfilVersee: val,
                                    dateVersementProfil: val === 'Oui' ? (prev.dateVersementProfil || getISODateLocal(new Date())) : '',
                                  }));
                                }}
                              >
                                <option value="Oui">Oui</option>
                                <option value="Non">Non</option>
                              </select>
                              <ChevronDown size={14} />
                            </label>
                          </div>
                          <div className="fg-modal-field">
                            <label>Date versement au profil</label>
                            <div className="fg-input-with-icon">
                              <input
                                type="date"
                                value={missionEditForm.dateVersementProfil}
                                disabled={true}
                                onChange={(e) => setMissionEditForm((prev) => ({ ...prev, dateVersementProfil: e.target.value }))}
                              />
                              <Calendar size={14} />
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="fg-two-col-fields">
                        <div className="fg-modal-field">
                          <label>Part profil versée ?</label>
                          <label className="fg-select-wrap">
                            <select
                              value={missionEditForm.partProfilVersee}
                              disabled={true}
                              onChange={(e) => {
                                const val = e.target.value as 'Oui' | 'Non';
                                setMissionEditForm((prev) => ({
                                  ...prev,
                                  partProfilVersee: val,
                                  dateVersementProfil: val === 'Oui' ? (prev.dateVersementProfil || getISODateLocal(new Date())) : '',
                                }));
                              }}
                            >
                              <option value="Oui">Oui</option>
                              <option value="Non">Non</option>
                            </select>
                            <ChevronDown size={14} />
                          </label>
                        </div>
                        <div className="fg-modal-field">
                          <label>Date versement au profil</label>
                          <div className="fg-input-with-icon">
                            <input
                              type="date"
                              value={missionEditForm.dateVersementProfil}
                              disabled={true}
                              onChange={(e) => setMissionEditForm((prev) => ({ ...prev, dateVersementProfil: e.target.value }))}
                            />
                            <Calendar size={14} />
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <footer className="fg-edit-footer">
              <button type="button" className="btn btn-secondary" onClick={closeMissionEditModal} disabled={isSavingMissionEdit}>Annuler</button>
              <button type="button" className="btn btn-primary" onClick={handleSaveMissionEdit} disabled={isSavingMissionEdit}>Enregistrer</button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
