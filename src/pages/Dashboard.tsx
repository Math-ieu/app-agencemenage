import { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import StickyHorizontalScrollbar from '../components/common/StickyHorizontalScrollbar';
import {
  RefreshCw, ClipboardCheck, Building2, Clock, Search, List, Grid, MoreVertical, Edit2, Settings,
  CheckCircle, UserCheck, MessageSquare, AlertTriangle, Gift, Lock,
  Check, ChevronLeft, ChevronUp, ChevronDown, FileText, ClipboardList, UserPlus, UserMinus, User as UserIcon, Eye, Download, Send, Save, XCircle, Calendar, Trash2, Plus, Pencil, Coins
} from 'lucide-react';

import { Demande, User } from '../types';
import { getDemandes, updateDemande, annulerDemande, confirmerCAO, getUsers, affecterDemande, affecterOperations, generateDocument, fetchSecureDocBlob, deleteDemande, sendWhatsApp, getAuditLogs, getAgents, sendProfilToDemande, removeProfilFromDemande, getDemande, syncPrestationWorkflow, confirmerFinPrestation, ajouterHeuresSupplementaires } from '../api/client';
import { useToastStore } from '../store/toast';
import { useAuthStore } from '../store/auth';
import { encodeId } from '../utils/obfuscation';
import { getVilleOptions } from '../utils/pricing';
import { V6_SERVICES_BY_SEGMENT, V6_SERVICES_FILTER_LIST, matchesV6ServiceFilter } from '../utils/servicesV6';
import { checkPermission, hasPermission, hasPermissionWithContext, AIRBNB_PERMISSIONS } from '../utils/permissions';
import { CommandeAirbnb, TdbInterventionsResponse, SuggestionIntervenante } from '../types/airbnb';
import {
  getTdbInterventions,
  getCommandeAirbnb,
  getSuggestionsIntervenantes,
  assignerCommandeAirbnb,
  downloadFicheMissionPdf,
} from '../api/airbnb';

const formatLocalDateISO = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const AIRBNB_LINGE_LABELS: Record<string, string> = {
  depot_ramassage: 'Linge Dépôt + Ramassage',
  depot_seul: 'Linge Dépôt seul',
  ramassage_seul: 'Linge Ramassage seul',
  sans_linge: 'Sans linge',
};

const AIRBNB_STATUT_BADGES: Record<string, { label: string; bg: string; color: string }> = {
  remontee_tdb: { label: 'À assigner (18h)', bg: '#fef3c7', color: '#b45309' },
  confirmee: { label: 'Confirmée (à assigner)', bg: '#fef3c7', color: '#b45309' },
  saisie: { label: 'Saisie (à assigner)', bg: '#ffedd5', color: '#c2410c' },
  assignee: { label: 'Assignée', bg: '#dbeafe', color: '#1d4ed8' },
  en_cours: { label: 'En cours', bg: '#e0e7ff', color: '#4338ca' },
  cloturee: { label: 'Clôturée', bg: '#dcfce7', color: '#15803d' },
  ecart_linge: { label: 'Écart linge', bg: '#fee2e2', color: '#b91c1c' },
  facturable: { label: 'Facturable', bg: '#d1fae5', color: '#047857' },
  facturee: { label: 'Facturée', bg: '#f1f5f9', color: '#334155' },
  suspendue: { label: 'Suspendue', bg: '#f1f5f9', color: '#64748b' },
};
import { getDynamicMonthPassagesCount, getDemandeStartDate, getDemandeStartTime, calculateTotalPrice, PricingInput } from '../utils/pricing';
import { normalizeFrequence, normalizeStructure, normalizeTimePref, normalizeMobilite, normalizeSexe, normalizeQuartier } from '../utils/formNormalizers';
import { renderStatusBadge, getStatusInfo, formatUserRole } from '../utils/statusUtils';
import { getStatutPaiementFromMode, getModePaiementFromStatut, computeVirementEspecesDues } from '../utils/paymentRules';
import { emitFinanceSync, useFinanceSync } from '../utils/paymentSync';
import { generateDevisPdf } from '../lib/devis/generate-devis';
import { DynamicServiceForm } from '../components/demandes/forms/DynamicServiceForm';
// Services qui nécessitent un devis PDF (les autres ont un récapitulatif PNG)
const isDevisRequired = (d: Demande | null): boolean => {
  if (!d) return false;
  if (d.segment === 'entreprise') return true;
  const devisParticuliers = ['Ménage Air BnB', 'Ménage post-sinistre', 'Auxiliaire de vie', 'Ménage fin chantier', 'Nettoyage fin de chantier'];
  return devisParticuliers.includes(d.service);
};

interface DashboardStats {
  en_cours: number;
  en_cours_particulier: number;
  en_cours_entreprise: number;
  en_cours_nouveau: number;
  en_attente: number;
}

interface AuditLogItem {
  id: number;
  action: string;
  model_name: string;
  object_id: number;
  extra_data?: Record<string, any>;
  timestamp: string;
  user_name?: string;
}

interface PartRepartitionItem {
  profile_id: number | '';
  amount: number;
  is_delegate?: boolean;
  rate_type?: 'taux_horaire_standard' | 'taux_horaire_exceptionnel' | 'taux_forfaitaire';
  hours?: number;
  days?: number;
  rate_value?: number;
  created_at?: string;
  created_by_name?: string;
}


const PAYMENT_STATUS_OPTIONS = [
  { value: 'non_confirme', apiValue: 'non_paye', label: 'Non confirmé' },
  { value: 'paiement_en_attente', apiValue: 'acompte', label: 'Paiement en attente' },
  { value: 'agence_payee_client', apiValue: 'partiel', label: 'Agence payée / Client' },
  { value: 'profil_paye_client', apiValue: 'partiel', label: 'Profil payé / Client' },
  { value: 'commercial_paye_client', apiValue: 'partiel', label: 'Commercial payé / client' },
  { value: 'paiement_partiel', apiValue: 'partiel', label: 'Paiement partiel' },
  { value: 'paye', apiValue: 'integral', label: 'Payé' },
  { value: 'facturation_annulee', apiValue: 'facturation_annulee', label: 'Facturation annulée' },
  { value: 'intervention_gratuite', apiValue: 'intervention_gratuite', label: 'Intervention gratuite' },
  { value: 'intervention_annulee', apiValue: 'intervention_annulee', label: 'Intervention annulée' },
  { value: 'reporte', apiValue: 'reporte', label: 'Reportée' },
];

const getPaymentUiValue = (statutPaiement: string, facturationAnnulee: boolean, fallback?: string): string => {
  if (fallback && PAYMENT_STATUS_OPTIONS.some((option) => option.value === fallback)) return fallback;
  if (statutPaiement === 'intervention_gratuite') return 'intervention_gratuite';
  if (statutPaiement === 'facturation_annulee') return 'facturation_annulee';
  if (facturationAnnulee) return 'facturation_annulee';
  if (statutPaiement === 'integral') return 'paye';
  if (statutPaiement === 'acompte') return 'paiement_en_attente';
  if (statutPaiement === 'partiel') return 'paiement_partiel';
  return 'non_confirme';
};

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

const asArray = <T,>(value: unknown, fallback: T[]): T[] =>
  Array.isArray(value) ? (value as T[]) : fallback;

const getServiceDefaultRate = (service: string, rateType: string, hours?: number): { rate: number; type: 'hourly' | 'forfait' } => {
  const norm = (service || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  
  if (rateType === 'taux_forfaitaire') {
    if (norm.includes('auxiliaire')) {
      return { rate: 150, type: 'forfait' };
    }
    if (norm.includes('placement')) {
      return { rate: 200, type: 'forfait' };
    }
    return { rate: 150, type: 'forfait' }; // Default flat rate
  }
  
  // hourly rates:
  if (norm.includes('menage standard') || norm.includes('standard')) {
    return { rate: 30, type: 'hourly' };
  }
  if (norm.includes('grand menage') || norm.includes('grand')) {
    return { rate: 40, type: 'hourly' };
  }
  if (norm.includes('fin de chantier') || norm.includes('fin chantier') || norm.includes('nettoyage fin')) {
    return { rate: 40, type: 'hourly' };
  }
  if (norm.includes('post-sinistre') || norm.includes('post sinistre')) {
    return { rate: 40, type: 'hourly' };
  }
  if (norm.includes('airbnb') || norm.includes('air bnb')) {
    const h = hours || 0;
    return { rate: (h > 0 && h <= 2) ? 40 : 30, type: 'hourly' };
  }
  if (norm.includes('bureaux') || norm.includes('bureau')) {
    return { rate: 30, type: 'hourly' };
  }
  
  return { rate: 30, type: 'hourly' }; // Default hourly rate
};

const getDefaultRateTypeForService = (service: string): 'taux_horaire_standard' | 'taux_forfaitaire' => {
  const norm = (service || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (norm.includes('auxiliaire') || norm.includes('placement')) {
    return 'taux_forfaitaire';
  }
  return 'taux_horaire_standard';
};

const getServiceBaseHourlyRate = (serviceName?: string, demande?: any): number => {
  if (demande?.formulaire_data?.planning?.hourly_rate && Number(demande.formulaire_data.planning.hourly_rate) > 0) {
    return Number(demande.formulaire_data.planning.hourly_rate);
  }
  if (demande?.formulaire_data?.tarif_horaire && Number(demande.formulaire_data.tarif_horaire) > 0) {
    return Number(demande.formulaire_data.tarif_horaire);
  }
  if (demande?.formulaire_data?.tarification?.taux_horaire && Number(demande.formulaire_data.tarification.taux_horaire) > 0) {
    return Number(demande.formulaire_data.tarification.taux_horaire);
  }
  const norm = (serviceName || demande?.service || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (norm.includes('grand menage') || norm.includes('grand')) {
    return 70;
  }
  return 60;
};


const AUDIT_FIELD_LABELS: Record<string, string> = {
  service: 'Service',
  segment: 'Segment',
  statut: 'Statut de la demande',
  prix: 'Montant TTC',
  nb_heures: 'Duree (heures)',
  frequency: 'Type de frequence',
  frequency_label: 'Frequence',
  mode_paiement: 'Mode de paiement',
  statut_paiement: 'Statut de paiement',
  avance_paiement: 'Montant verse',
  date_intervention: 'Date d intervention',
  heure_intervention: 'Heure d intervention',
  note_commercial: 'Note commerciale',
  note_operationnel: 'Note operationnelle',
  preference_horaire: 'Preference horaire',
  avec_produit: 'Produits fournis',
  formulaire_data: 'Formulaire detaille',
  assigned_to: 'Commercial assigne',
};

const toStartCase = (value: string): string =>
  value
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());

const formatAuditFieldName = (fieldName: string): string => AUDIT_FIELD_LABELS[fieldName] || toStartCase(fieldName);

const getAuditChangedFieldsSummary = (log: AuditLogItem): string | null => {
  const rawChanges = log.extra_data?.changes;
  if (!rawChanges || typeof rawChanges !== 'object') return null;

  const fields = Object.keys(rawChanges as Record<string, unknown>);
  if (fields.length === 0) return null;

  const labels = fields.map(formatAuditFieldName);
  const visible = labels.slice(0, 4);
  const remaining = labels.length - visible.length;
  return remaining > 0
    ? `${visible.join(', ')} +${remaining}`
    : visible.join(', ');
};

const auditActionLabel = (action: string): string => {
  const map: Record<string, string> = {
    update: 'Modification du besoin',
    valider: 'Validation du besoin',
    annuler: 'Annulation du besoin',
    affecter: 'Affectation commerciale',
    envoyer_profil: 'Envoi de profil',
    generate_devis: 'Generation du devis',
    generate_png: 'Generation du recapitulatif',
    send_wa_devis: 'Envoi WhatsApp devis',
    send_wa_png: 'Envoi WhatsApp recapitulatif',
  };
  return map[action] || action.replace(/_/g, ' ');
};

const getClientKey = (demande: Demande): string => {
  if (demande.client) return `client:${demande.client}`;

  const phone = (
    demande.client_phone ||
    demande.client_whatsapp ||
    demande.formulaire_data?.whatsapp_phone ||
    ''
  ).replace(/\s+/g, '');

  if (phone) return `phone:${phone}`;

  const normalizedName = (demande.client_name || demande.formulaire_data?.nom || '').trim().toLowerCase();
  if (normalizedName) return `name:${normalizedName}`;

  return `demande:${demande.id}`;
};



const getGesteMessage = (geste: any) => {
  if (!geste) return null;
  if (geste.gesture_type === 'intervention_gratuite') {
    return `« -100% appliqué sur cette demande. » source geste commercial`;
  }
  if (geste.gesture_type === 'facturation_annulee') {
    return `« Facturation annulée sur cette demande. » source geste commercial`;
  }
  if (geste.gesture_type === 'reduction_tarif') {
    if (geste.reduction_type === 'pourcentage') {
      return `« -${geste.reduction_value}% appliqué sur cette demande. » source geste commercial`;
    } else {
      return `« -${geste.reduction_value} dh appliqué sur cette demande. » source geste commercial`;
    }
  }
  return null;
};

export default function Dashboard() {

  const [demandes, setDemandes] = useState<Demande[]>([]);
  const [allDemandes, setAllDemandes] = useState<Demande[]>([]);
  const [stats, setStats] = useState<DashboardStats>({ en_cours: 0, en_cours_particulier: 0, en_cours_entreprise: 0, en_cours_nouveau: 0, en_attente: 0 });
  const [clientDemandeCounts, setClientDemandeCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showNoteModal, setShowNoteModal] = useState<{ demandeId: number; type: 'commercial' | 'operationnel'; note: string } | null>(null);
  const [showCAOModal, setShowCAOModal] = useState<Demande | null>(null);
  const [showAnnulationModal, setShowAnnulationModal] = useState<{ demandeId: number; isSubscription?: boolean } | null>(null);
  const [annulationReason, setAnnulationReason] = useState('');
  const [showFacturationAnnuleeModal, setShowFacturationAnnuleeModal] = useState<{ demandeId: number; type: 'facturation_annulee' | 'intervention_gratuite' } | null>(null);
  const [facturationAnnuleeReason, setFacturationAnnuleeReason] = useState('');
  const [facturationAnnuleeProfilPaye, setFacturationAnnuleeProfilPaye] = useState(false);
  const [caoDecision, setCaoDecision] = useState<'confirmed' | 'postponed' | 'cancelled' | null>(null);
  const [caoCancelReason, setCaoCancelReason] = useState('');
  const [caoPostponedDate, setCaoPostponedDate] = useState('');
  const [caoPostponedTime, setCaoPostponedTime] = useState('');
  const [caoNote, setCaoNote] = useState('');
  const [caoContactConfirmed, setCaoContactConfirmed] = useState<'oui' | 'non' | null>(null);
  const [caoMenuOpen, setCaoMenuOpen] = useState(false);
  const [sendingCaoWhatsApp, setSendingCaoWhatsApp] = useState(false);
  const [caoPreviewIndex, setCaoPreviewIndex] = useState(0);
  const [allProfils, setAllProfils] = useState<any[]>([]);
  const [selectedAgentToAddInCAO, setSelectedAgentToAddInCAO] = useState<string>('');
  const [isAddingAgentInCAO, setIsAddingAgentInCAO] = useState<boolean>(false);
  const [confirmTermineeModal, setConfirmTermineeModal] = useState<Demande | null>(null);
  const [confirmingFin, setConfirmingFin] = useState<boolean>(false);
  const [overtimeModal, setOvertimeModal] = useState<Demande | null>(null);
  const [overtimeHours, setOvertimeHours] = useState<number>(1);
  const [overtimeMotif, setOvertimeMotif] = useState<string>('');
  const [savingOvertime, setSavingOvertime] = useState<boolean>(false);

  const getParentDemande = (parentId: number | string, fallback: Demande): Demande => {
    const list = allDemandes.length > 0 ? allDemandes : demandes;
    const pId = Number(parentId);
    return list.find(d => Number(d.id) === pId) || fallback;
  };

  const getSubInfo = (d: Demande) => {
    const isSub = d.frequency === 'abonnement' || !!d.parent_demande;
    if (!isSub) return null;
    const parentId = d.parent_demande || d.id;
    if (!parentId) return null;

    const list: Demande[] = allDemandes.length > 0 ? allDemandes : demandes;
    const parentDemande = getParentDemande(parentId, d);

    const parseFrenchDate = (value?: string): Date | null => {
      if (!value) return null;
      if (value.includes('-')) {
        const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }
      const [day, month, year] = value.split('/');
      if (!year || !month || !day) return null;
      const parsed = new Date(`${year}-${month}-${day}T00:00:00`);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };

    const targetDate = parseFrenchDate(d.date_intervention || d.formulaire_data?.date_intervention || d.created_at);
    const targetMonth = targetDate ? targetDate.getMonth() : null;
    const targetYear = targetDate ? targetDate.getFullYear() : null;
    const subMonthIndex = d.formulaire_data?.subscription_month || 1;

    const allSubDemands = list.filter(x => {
      const isXSub = x.frequency === 'abonnement' || !!x.parent_demande;
      if (!isXSub) return false;
      const xParentId = x.parent_demande || x.id;
      return Number(xParentId) === Number(parentId);
    });

    const hasChildDemands = allSubDemands.some(x => !!x.parent_demande);

    const monthSubDemands = allSubDemands
      .filter(x => {
        // If child demands exist, the actual intervention sessions are the child demands
        if (hasChildDemands && !x.parent_demande) {
          return false;
        }
        if (x.formulaire_data?.subscription_month && x.formulaire_data.subscription_month === subMonthIndex) {
          return true;
        }
        if (targetMonth !== null && targetYear !== null) {
          const xDate = parseFrenchDate(x.date_intervention || x.formulaire_data?.date_intervention || x.created_at);
          if (xDate) {
            return xDate.getMonth() === targetMonth && xDate.getFullYear() === targetYear;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = parseFrenchDate(a.date_intervention || a.formulaire_data?.date_intervention || a.created_at)?.getTime() || 0;
        const dateB = parseFrenchDate(b.date_intervention || b.formulaire_data?.date_intervention || b.created_at)?.getTime() || 0;
        return dateA - dateB;
      });

    // Real dynamic number of planned passages on the month calendar (denominator for child intervention demands)
    let monthTotal = parentDemande ? getDynamicMonthPassagesCount(parentDemande, list) : 0;
    if (!monthTotal || monthTotal === 0) {
      monthTotal = monthSubDemands.length || 4;
    }

    const indexInMonth = monthSubDemands.findIndex(x => Number(x.id) === Number(d.id));
    const rank = indexInMonth !== -1 ? indexInMonth + 1 : 1;
    const parentMontant = Number(parentDemande?.prix) || Number((parentDemande as any)?.montant) || Number(parentDemande?.formulaire_data?.facturation?.montant_ht) || Number(d.prix) || 0;

    return {
      rank,
      total: monthTotal,
      isFirst: rank === 1,
      parentMontant,
    };
  };

  // Ref for sticky horizontal scrollbar
  const dashboardTableWrapRef = useRef<HTMLDivElement>(null);

  // Filtres
  const [typeFilter, setTypeFilter] = useState<'tout' | 'oneshot' | 'abonnement' | 'airbnb' | 'a_confirmer'>('tout');
  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState('tous');
  const [prestationFilter, setPrestationFilter] = useState('toutes');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [selectedDemande, setSelectedDemande] = useState<Demande | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isFormExpanded, setIsFormExpanded] = useState(false);
  const [editFormData, setEditFormData] = useState<any>({});
  const lastRecalculatedDurationRef = useRef<number | null>(null);
  const lastRecalculatedPeopleRef = useRef<number | null>(null);

  // Nouveaux flags pour le formulaire complet
  const exactEditService = (editFormData.service || selectedDemande?.service || '').toString();
  const exactEditServiceNormalized = exactEditService.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const isCleaningService = exactEditServiceNormalized.includes('menage') || exactEditServiceNormalized.includes('nettoyage') || exactEditServiceNormalized.includes('chantier') || exactEditServiceNormalized.includes('sinistre') || exactEditServiceNormalized.includes('demenagement');
  // @ts-ignore
  const isMenageStandardService = exactEditServiceNormalized.includes('menage standard');
  const isMenageAirBnBService = exactEditServiceNormalized.includes('air bnb') || exactEditServiceNormalized.includes('airbnb');
  const isGrandMenageService = exactEditServiceNormalized.includes('grand menage') || exactEditServiceNormalized.includes('grand');
  const isFinChantierService = exactEditServiceNormalized.includes('fin de chantier') || exactEditServiceNormalized.includes('fin chantier');
  const isMenageBureauxService = exactEditServiceNormalized.includes('menage bureaux') || exactEditServiceNormalized.includes('bureaux');
  const isPostDemenagementService = exactEditServiceNormalized.includes('post-demenagement') || exactEditServiceNormalized.includes('post demenagement') || exactEditServiceNormalized.includes('demenagement');
  // @ts-ignore
  const isPostSinistreService = exactEditServiceNormalized.includes('post-sinistre') || exactEditServiceNormalized.includes('post sinistre') || exactEditServiceNormalized.includes('sinistre');
  const isAuxiliaireService = exactEditServiceNormalized.includes('auxiliaire de vie') || exactEditServiceNormalized.includes('auxiliaire');
  // @ts-ignore
  const isPlacementGestionService =
    exactEditServiceNormalized.includes('placement & gestion') ||
    exactEditServiceNormalized.includes('placement et gestion') ||
    exactEditServiceNormalized.includes('placement') ||
    exactEditServiceNormalized.includes('gestion rh') ||
    exactEditServiceNormalized.includes('gestion 360') ||
    exactEditServiceNormalized.includes('personnel de menage dedie') ||
    exactEditServiceNormalized.includes('nettoyage cle en main');
  const minDuree = isGrandMenageService ? 4 : (isPostDemenagementService || isFinChantierService) ? 4 : isMenageBureauxService ? (editFormData.frequence === 'une fois' ? 4 : 2) : isMenageAirBnBService ? 2 : 3;

  const [showPreviewModal, setShowPreviewModal] = useState<{ url: string, type: 'devis' | 'png' | 'facture', name: string, demandeId: number, isReadOnlyDraft?: boolean } | null>(null);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [blinkNouveau, setBlinkNouveau] = useState(false);

  const { addToast } = useToastStore();
  const { user } = useAuthStore();
  const [commerciaux, setCommerciaux] = useState<User[]>([]);
  const [showAssignmentModal, setShowAssignmentModal] = useState<number | null>(null);
  const [showOpsAssignmentModal, setShowOpsAssignmentModal] = useState<number | null>(null);
  const [operationsOfficers, setOperationsOfficers] = useState<User[]>([]);
  const [readNotesVersion, setReadNotesVersion] = useState(0);

  const hashNoteFingerprint = (content: string): string => {
    const normalized = content.trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (ch ^ (i & 0xff));
      h2 = Math.imul(h2, 0x01000193);
    }
    return `fnv1a:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}:${normalized.length}`;
  };

  const markNoteAsRead = (demandeId: number, type: 'commercial' | 'operationnel', noteContent?: string) => {
    if (!noteContent || !noteContent.trim()) return;
    try {
      const key = `note_read_${user?.id || 'default'}_${demandeId}_${type}`;
      localStorage.setItem(key, hashNoteFingerprint(noteContent));
      setReadNotesVersion(v => v + 1);
    } catch (e) {
      console.error('Error saving read note state:', e);
    }
  };

  const isNoteUnread = (demandeId: number, type: 'commercial' | 'operationnel', noteContent?: string) => {
    void readNotesVersion;
    if (!noteContent || !noteContent.trim()) return false;
    try {
      const key = `note_read_${user?.id || 'default'}_${demandeId}_${type}`;
      const stored = localStorage.getItem(key);
      return stored !== hashNoteFingerprint(noteContent);
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if (checkPermission(user, 'affecter_commercial').allowed) {
      getUsers({ role: 'commercial,responsable_commercial,admin', is_active: 'true' }).then(res => setCommerciaux(res.data?.results || res.data)).catch(console.error);
    }
  }, [user]);

  useEffect(() => {
    if (hasPermission(user, 'assigner_charge_operation')) {
      getUsers({ role: 'charge_operations' }).then(res => setOperationsOfficers(res.data?.results || res.data)).catch(console.error);
    }
  }, [user]);

  // Airbnb Conciergerie TDB J-1 18h & Jour J (Decision A4)
  const canViewAirbnbTdb = AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user);
  const canAssignAirbnb = AIRBNB_PERMISSIONS.canAssignerAirbnb(user);
  const [airbnbDateScope, setAirbnbDateScope] = useState<'today_and_j1' | 'today' | 'tomorrow' | 'custom'>('today_and_j1');
  const [airbnbCustomDate, setAirbnbCustomDate] = useState<string>(() => formatLocalDateISO(new Date()));
  const [airbnbBucketFilter, setAirbnbBucketFilter] = useState<
    'tous' | 'a_assigner' | 'sans_demarrage_2h' | 'assignees' | 'en_cours' | 'cloturees' | 'ecarts_linge'
  >('tous');
  const [airbnbTdbToday, setAirbnbTdbToday] = useState<TdbInterventionsResponse | null>(null);
  const [airbnbTdbTomorrow, setAirbnbTdbTomorrow] = useState<TdbInterventionsResponse | null>(null);
  const [airbnbTdbCustom, setAirbnbTdbCustom] = useState<TdbInterventionsResponse | null>(null);
  const [airbnbLoading, setAirbnbLoading] = useState(false);
  const [airbnbRunners, setAirbnbRunners] = useState<User[]>([]);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  // Modal Assigner (IA Suggestions)
  const [assignModalCmd, setAssignModalCmd] = useState<CommandeAirbnb | null>(null);
  const [assignModalLoading, setAssignModalLoading] = useState(false);
  const [assignModalSuggestions, setAssignModalSuggestions] = useState<SuggestionIntervenante[]>([]);
  const [assignIntervenante1, setAssignIntervenante1] = useState<number | null>(null);
  const [assignIntervenante2, setAssignIntervenante2] = useState<number | null>(null);
  const [assignRunnerId, setAssignRunnerId] = useState<number | null>(null);
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  const fetchAirbnbTdb = async (showErrorToast = false) => {
    if (!canViewAirbnbTdb) return;
    setAirbnbLoading(true);
    try {
      const todayDate = new Date();
      const tomorrowDate = new Date(todayDate);
      tomorrowDate.setDate(todayDate.getDate() + 1);
      const todayStr = formatLocalDateISO(todayDate);
      const tomorrowStr = formatLocalDateISO(tomorrowDate);

      if (airbnbDateScope === 'custom') {
        const res = await getTdbInterventions({ date: airbnbCustomDate || todayStr });
        setAirbnbTdbCustom(res.data);
      } else {
        const [todayRes, tomorrowRes] = await Promise.all([
          getTdbInterventions({ date: todayStr }),
          getTdbInterventions({ date: tomorrowStr }),
        ]);
        setAirbnbTdbToday(todayRes.data);
        setAirbnbTdbTomorrow(tomorrowRes.data);
      }
    } catch (err) {
      console.error('Failed to fetch Airbnb TDB interventions:', err);
      if (showErrorToast) {
        addToast('Impossible de charger le tableau de bord Airbnb', 'error');
      }
    } finally {
      setAirbnbLoading(false);
    }
  };

  useEffect(() => {
    const typeParam = searchParams.get('type');
    const airbnbDateParam = searchParams.get('airbnb_date');
    if (typeParam === 'airbnb' && canViewAirbnbTdb) {
      setTypeFilter('airbnb');
    }
    if (airbnbDateParam && /^\d{4}-\d{2}-\d{2}$/.test(airbnbDateParam)) {
      setAirbnbCustomDate(airbnbDateParam);
      setAirbnbDateScope('custom');
    }
  }, [searchParams, canViewAirbnbTdb]);

  useEffect(() => {
    if (!canViewAirbnbTdb) return;
    fetchAirbnbTdb(false);
  }, [canViewAirbnbTdb, airbnbDateScope, airbnbCustomDate]);

  useEffect(() => {
    if (!canAssignAirbnb) return;
    getUsers({ role: 'runner', is_active: 'true' })
      .then((res) => {
        const raw = res.data;
        const list: User[] = Array.isArray(raw) ? raw : (raw?.results || []);
        setAirbnbRunners(list);
      })
      .catch(() => {
        setAirbnbRunners([]);
      });
  }, [canAssignAirbnb]);

  const airbnbTdbSummary = useMemo(() => {
    const responses: TdbInterventionsResponse[] = [];
    if (airbnbDateScope === 'custom') {
      if (airbnbTdbCustom) responses.push(airbnbTdbCustom);
    } else if (airbnbDateScope === 'today') {
      if (airbnbTdbToday) responses.push(airbnbTdbToday);
    } else if (airbnbDateScope === 'tomorrow') {
      if (airbnbTdbTomorrow) responses.push(airbnbTdbTomorrow);
    } else {
      if (airbnbTdbToday) responses.push(airbnbTdbToday);
      if (airbnbTdbTomorrow) responses.push(airbnbTdbTomorrow);
    }

    const dedupe = (list: CommandeAirbnb[]) => {
      const map = new Map<string, CommandeAirbnb>();
      list.forEach((item) => map.set(item.id, item));
      return Array.from(map.values());
    };

    const a_assigner = dedupe(responses.flatMap((r) => r.a_assigner || []));
    const sans_demarrage_2h = dedupe(responses.flatMap((r) => r.sans_demarrage_2h || []));
    const assignees = dedupe(responses.flatMap((r) => r.assignees || []));
    const en_cours = dedupe(responses.flatMap((r) => r.en_cours || []));
    const cloturees = dedupe(responses.flatMap((r) => r.cloturees || []));
    const ecarts_linge = dedupe(responses.flatMap((r) => r.ecarts_linge || []));
    const all = dedupe([
      ...a_assigner,
      ...sans_demarrage_2h,
      ...assignees,
      ...en_cours,
      ...cloturees,
      ...ecarts_linge,
    ]);

    return {
      a_assigner,
      sans_demarrage_2h,
      assignees,
      en_cours,
      cloturees,
      ecarts_linge,
      all,
    };
  }, [airbnbDateScope, airbnbTdbToday, airbnbTdbTomorrow, airbnbTdbCustom]);

  const airbnbDisplayedItems = useMemo(() => {
    const source =
      airbnbBucketFilter === 'tous'
        ? airbnbTdbSummary.all
        : airbnbTdbSummary[airbnbBucketFilter] || [];
    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter((c) =>
      [
        c.numero,
        c.bien_code,
        c.bien_nom,
        c.bien_quartier,
        c.bien_ville,
        c.client_name,
        c.intervenante_name,
        c.intervenante_2_name,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [airbnbTdbSummary, airbnbBucketFilter, search]);

  const handleDownloadFichePdf = async (cmd: CommandeAirbnb) => {
    setDownloadingPdfId(cmd.id);
    try {
      const res = await downloadFicheMissionPdf(cmd.id);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fiche_mission_${cmd.numero || cmd.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download fiche PDF:', err);
      addToast('Erreur lors du téléchargement de la fiche mission PDF', 'error');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const openAssignAirbnbModal = async (cmd: CommandeAirbnb) => {
    setAssignModalCmd(cmd);
    setAssignIntervenante1(cmd.intervenante ?? null);
    setAssignIntervenante2(cmd.intervenante_2 ?? null);
    setAssignRunnerId(cmd.runner ?? null);
    setAssignModalSuggestions([]);
    setAssignModalLoading(true);
    try {
      const [detailRes, suggRes] = await Promise.all([
        getCommandeAirbnb(cmd.id),
        getSuggestionsIntervenantes({ commande_id: cmd.id }),
      ]);
      setAssignModalCmd(detailRes.data);
      setAssignIntervenante1(detailRes.data.intervenante ?? null);
      setAssignIntervenante2(detailRes.data.intervenante_2 ?? null);
      setAssignRunnerId(detailRes.data.runner ?? null);
      setAssignModalSuggestions(suggRes.data?.suggestions || []);
    } catch (err) {
      console.error('Failed to load Airbnb IA suggestions:', err);
      addToast('Impossible de charger les suggestions IA pour cette intervention', 'error');
    } finally {
      setAssignModalLoading(false);
    }
  };

  const handleSubmitAssignAirbnb = async () => {
    if (!assignModalCmd || !assignIntervenante1) {
      addToast('Veuillez sélectionner une intervenante principale', 'error');
      return;
    }
    const isVillaRiad = assignModalCmd.bien_details?.typologie === 'villa_riad';
    if (isVillaRiad) {
      if (!assignIntervenante2) {
        addToast('Villa / Riad : veuillez sélectionner une 2ème intervenante obligatoire', 'error');
        return;
      }
      if (assignIntervenante2 === assignIntervenante1) {
        addToast('Villa / Riad : les deux intervenantes doivent être distinctes', 'error');
        return;
      }
    }
    const needsRunner = assignModalCmd.nature_linge !== 'sans_linge';
    setAssignSubmitting(true);
    try {
      const res = await assignerCommandeAirbnb(assignModalCmd.id, {
        intervenante_id: assignIntervenante1,
        intervenante_2_id: isVillaRiad ? assignIntervenante2 : null,
        runner_id: needsRunner ? assignRunnerId : null,
      });
      addToast(res.data?.message || 'Intervention assignée avec succès', 'success');
      setAssignModalCmd(null);
      await fetchAirbnbTdb(false);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        "Erreur lors de l'assignation de l'intervention";
      addToast(msg, 'error');
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleAffecter = async (demandeId: number, commercialId: number) => {
    try {
      await affecterDemande(demandeId, commercialId);
      addToast('Demande affectée avec succès', 'success');
      fetchData();
      setShowAssignmentModal(null);
    } catch (err) {
      addToast('Erreur lors de l\'affectation', 'error');
    }
  };

  const handleAffecterOperations = async (demandeId: number, opsId: number) => {
    try {
      await affecterOperations(demandeId, opsId);
      addToast('Demande affectée au chargé d\'opération avec succès', 'success');
      fetchData();
      setShowOpsAssignmentModal(null);
    } catch (err) {
      addToast('Erreur lors de l\'affectation', 'error');
    }
  };

  const handlePreviewDocument = async (type: 'devis' | 'png' | 'facture') => {
    if (!selectedDemande) return;
    try {
      const typeLabel = type === 'devis' ? 'du devis' : (type === 'facture' ? 'de la facture' : 'du récapitulatif');
      if (type === 'devis') {
        // CRM-PREV : aperçu devis 100 % en mémoire, sans enregistrement ni upload serveur
        addToast('Génération de l\'aperçu du devis (sans enregistrement)...', 'info');
        const { blob, name } = await generateDevisPdf(selectedDemande);
        const blobUrl = URL.createObjectURL(blob);
        setShowPreviewModal({
          url: blobUrl,
          type,
          name,
          demandeId: selectedDemande.id,
          isReadOnlyDraft: true,
        });
        addToast('Aperçu prêt (aucune modification enregistrée)', 'success');
        return;
      } else {
        addToast(`Génération ${typeLabel} sur le serveur...`, 'info');
        const response = await generateDocument(selectedDemande.id, type);
        const doc = response.data;
        const { blobUrl } = await fetchSecureDocBlob(doc.download_url);
        setShowPreviewModal({ url: blobUrl, type, name: doc.nom, demandeId: selectedDemande.id });
      }

      const refreshed = await getDemandes();
      const allResults: Demande[] = Array.isArray(refreshed.data?.results)
        ? refreshed.data.results
        : (Array.isArray(refreshed.data) ? refreshed.data : []);
      const updatedDemande = allResults.find(d => d.id === selectedDemande.id);
      if (updatedDemande) setSelectedDemande(updatedDemande);
      fetchData();

      addToast('Aperçu prêt', 'success');
    } catch (error) {
      console.error(error);
      addToast('Erreur lors de la génération', 'error');
    }
  };

  const handleSendWhatsApp = async () => {
    if (!showPreviewModal) return;
    setSendingWhatsApp(true);
    try {
      const res = await sendWhatsApp(showPreviewModal.demandeId, showPreviewModal.type);
      addToast(res.data?.message || 'Message envoyé au commercial responsable pour transfert au client !', 'success');
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.error || "Erreur lors de l'envoi WhatsApp.";
      addToast(errMsg, 'error');
    } finally {
      setSendingWhatsApp(false);
    }
  };

  const [showDetail, setShowDetail] = useState(false);
  const [activeMenu, setActiveMenu] = useState<number | null>(null);
  const [activeMoreMenu, setActiveMoreMenu] = useState<number | null>(null);
  const [menuDirection, setMenuDirection] = useState<'up' | 'down'>('down');
  const [moreMenuCoords, setMoreMenuCoords] = useState<{ openUp: boolean; top?: number; bottom?: number; right?: number; maxHeight?: number } | null>(null);
  const [cogMenuCoords, setCogMenuCoords] = useState<{ openUp: boolean; top?: number; bottom?: number; left?: number; maxHeight?: number } | null>(null);
  const [isAgencyExpanded, setIsAgencyExpanded] = useState(false);
  const [showPartsSection, setShowPartsSection] = useState(false);
  const [showHistorySection, setShowHistorySection] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  const fetchAuditHistory = async (demandeId: number) => {
    setLoadingAuditLogs(true);
    try {
      const response = await getAuditLogs({ model_name: 'Demande', object_id: demandeId });
      const data = response.data;
      const results: AuditLogItem[] = Array.isArray(data?.results)
        ? data.results
        : (Array.isArray(data) ? data : []);
      setAuditLogs(results);
    } catch (error) {
      console.error(error);
      setAuditLogs([]);
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resDemandes, resAgents] = await Promise.all([
        getDemandes({ no_page: 'true' }),
        getAgents({ no_page: 'true', page_size: 1000 }).catch(err => {
          console.warn('Failed to fetch agents:', err);
          return { data: [] };
        })
      ]);
      const data = resDemandes.data;
      const allResults: Demande[] = Array.isArray(data?.results) ? data.results : (Array.isArray(data) ? data : []);

      if (resAgents?.data) {
        const rawAgents = Array.isArray(resAgents.data)
          ? resAgents.data
          : (Array.isArray(resAgents.data.results) ? resAgents.data.results : []);
        const agents = [...rawAgents];
        agents.sort((a: any, b: any) => {
          const nameA = (a.full_name || `${a.first_name || ''} ${a.last_name || ''}`).trim().toLowerCase();
          const nameB = (b.full_name || `${b.first_name || ''} ${b.last_name || ''}`).trim().toLowerCase();
          return nameA.localeCompare(nameB);
        });
        setAllProfils(agents);
      }

      const enAttenteList = allResults.filter(d => d.statut === 'en_attente');
      const results = allResults.filter(d => {
        if (d.statut === 'en_attente') return false;

        // Exclure les contrats mères d'abonnement : le tableau de bord opérationnel ne traite QUE des interventions réelles (One-shots ou séances d'abonnement filles)
        const isRootSubscriptionContract = (d.frequency === 'abonnement' || (d as any).frequence === 'abonnement') && !d.parent_demande;
        if (isRootSubscriptionContract) {
          return false;
        }

        // Exclure les prestations terminées du tableau de bord
        if (d.statut === 'pres_terminee' || d.statut === 'termine') {
          return false;
        }
        
        const facturation = d.formulaire_data?.facturation || {};
        const statutUi = facturation.statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
        
        const isAnnule = d.statut === 'annule' || statutUi === 'facturation_annulee' || facturation.facturation_annulee;
        if (isAnnule) {
          const profilSeraPaye = (d as any).profil_sera_paye !== undefined ? Boolean((d as any).profil_sera_paye) : Boolean(facturation.profil_sera_paye);
          if (profilSeraPaye) {
            let allProfilesPaid = false;
            const parts = (d as any).parts_repartition || facturation.parts_repartition || d.formulaire_data?.parts_repartition || [];
            if (Array.isArray(parts) && parts.length > 0) {
              allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
            } else {
              allProfilesPaid = Boolean(facturation.part_profil_versee);
            }
            if (!allProfilesPaid) return true; // Keep it on the dashboard
          }
          return false;
        }

        // Exclure les missions payées UNIQUEMENT si elles ne sont plus en cours d'opération
        // (Les demandes en pres_confirmee, pres_en_cours, pres_a_confirmer ou les séances d'abonnement filles restent visibles pour les opérations)
        if (statutUi === 'paye' && !['pres_confirmee', 'pres_en_cours', 'pres_a_confirmer'].includes(d.statut) && !d.parent_demande) {
          return false;
        }
        
        return true;
      });
      setDemandes(results);
      setAllDemandes(allResults);

      const enCours = results.filter(d => !!d);
      const enCoursParticulier = enCours.filter(d => d.segment === 'particulier').length;
      const enCoursEntreprise = enCours.filter(d => d.segment === 'entreprise').length;
      const enCoursNouveau = enCours.filter(d => d.cao !== true).length;

      const parentIdsWithChildren = new Set(
        allResults.filter(d => !!d.parent_demande).map(d => Number(d.parent_demande))
      );

      const counts = allResults
        .filter(d => d.statut !== 'annule')
        .filter(d => {
          if (!d.parent_demande && d.frequency === 'abonnement' && parentIdsWithChildren.has(Number(d.id))) {
            return false;
          }
          return true;
        })
        .reduce<Record<string, number>>((acc, d) => {
          const key = getClientKey(d);
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {});
      setClientDemandeCounts(counts);

      setStats({
        en_cours: enCours.length,
        en_cours_particulier: enCoursParticulier,
        en_cours_entreprise: enCoursEntreprise,
        en_cours_nouveau: enCoursNouveau,
        en_attente: enAttenteList.length,
      });
    } catch (err) {
      console.error(err);
      addToast('Erreur lors du chargement des données', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getRowClass = (d: Demande) => {
    const classes = [];
    if (d.cao !== true && d.date_intervention && new Date(d.date_intervention).getTime() - new Date().getTime() < 86400000) {
      classes.push('row-alert');
    }

    // Color according to demand status (statut)
    if (d.statut === 'en_cours') {
      if (blinkNouveau && d.cao !== true) classes.push('blink-animation');
      else classes.push('row-status-nouveau');
    }
    else if (d.statut === 'en_attente') classes.push('row-status-attente');
    else if (d.statut === 'pres_confirmee') classes.push('row-status-pres-confirmee');
    else if (d.statut === 'pres_en_cours') classes.push('row-status-pres-en-cours');
    else if (d.statut === 'pres_a_confirmer') classes.push('row-status-pres-a-confirmer');
    else if (d.statut === 'pres_terminee') classes.push('row-status-pres-terminee');
    else if (d.statut === 'termine') classes.push('row-status-termine');
    else if (d.statut === 'annule') classes.push('row-status-annulee');

    return classes.join(' ');
  };

  const renderPaymentStatus = (d: Demande) => {
    const facturation = d.formulaire_data?.facturation || {};
    const statutUi = facturation.statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
    
    const option = PAYMENT_STATUS_OPTIONS.find(o => o.value === statutUi);
    const label = option ? option.label : (d.statut_paiement_label || d.statut_paiement || 'Non payé');
    
    let badgeClass = 'badge-red';
    if (statutUi === 'paye' || statutUi === 'integral' || statutUi === 'intervention_gratuite') badgeClass = 'badge-green';
    else if (['agence_payee_client', 'profil_paye_client', 'commercial_paye_client', 'paiement_partiel', 'paiement_en_attente'].includes(statutUi)) badgeClass = 'badge-orange';
    else if (statutUi === 'facturation_annulee') badgeClass = 'badge-red';
    
    return <span className={`badge ${badgeClass}`}>{label}</span>;
  };

  const isPartProfilDefined = (d: Demande): boolean => {
    const facturation = d.formulaire_data?.facturation || {};
    const statutUi = facturation.statut_paiement_ui || (d as any).statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
    if (statutUi === 'facturation_annulee') {
      return true;
    }

    let parts = (d.parts_repartition || facturation.parts_repartition || d.formulaire_data?.parts_repartition || []) as any[];
    if ((!Array.isArray(parts) || parts.length === 0) && d.parent_demande) {
      const parentD = getParentDemande(d.parent_demande, d);
      if (parentD && parentD.id !== d.id) {
        const parentFact = parentD.formulaire_data?.facturation || {};
        const parentParts = (parentD.parts_repartition || parentFact.parts_repartition || parentD.formulaire_data?.parts_repartition || []) as any[];
        if (Array.isArray(parentParts) && parentParts.length > 0) {
          parts = parentParts;
        }
      }
    }

    if (!Array.isArray(parts) || parts.length === 0) {
      const singlePart = Number(facturation.part_profil ?? facturation.montant_agence_doit_profil ?? (d as any).part_profil ?? 0);
      return singlePart > 0;
    }

    // Chaque ligne de part doit avoir un profil sélectionné
    const hasUnassignedProfile = parts.some(p => !p.profile_id || Number(p.profile_id) <= 0);
    if (hasUnassignedProfile) return false;

    // Si toutes les intervenantes sont internes (amount = 0 légitime), la répartition est valide
    const allInternes = parts.every(p => {
      const pId = Number(p.profile_id);
      const ag = allProfils.find((a: any) => a.id === pId) || d.profils_envoyes?.find((a: any) => a.id === pId);
      return ag?.categorie === 'interne';
    });
    if (allInternes) return true;

    const totalParts = parts.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const singlePart = Number(facturation.part_profil ?? facturation.montant_agence_doit_profil ?? (d as any).part_profil ?? 0);

    return totalParts > 0 || singlePart > 0;
  };

  const isPaymentNonConfirme = (d: Demande): boolean => {
    const facturation = d.formulaire_data?.facturation || {};
    let statutUi = facturation.statut_paiement_ui || (d as any).statut_paiement_ui;

    // Si séance d'abonnement sans statut propre, vérifier le parent
    if ((!statutUi || statutUi === 'non_confirme') && d.parent_demande) {
      const parentD = getParentDemande(d.parent_demande, d);
      if (parentD && parentD.id !== d.id) {
        const parentFact = parentD.formulaire_data?.facturation || {};
        const parentStatutUi = parentFact.statut_paiement_ui || (parentD as any).statut_paiement_ui;
        if (parentStatutUi && parentStatutUi !== 'non_confirme') {
          statutUi = parentStatutUi;
        }
      }
    }

    if (!statutUi) {
      statutUi = getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
    }

    return statutUi === 'non_confirme' || statutUi === 'Non confirmé';
  };

  const handleConfirmFinPrestation = async (d: Demande) => {
    const partsValid = isPartProfilDefined(d);
    const paymentNonConfirme = isPaymentNonConfirme(d);

    if (!partsValid || paymentNonConfirme) {
      if (!partsValid && paymentNonConfirme) {
        addToast("Impossible de terminer la prestation : les parts des intervenantes ne sont pas validées et le statut de paiement est « Non confirmé ».", 'warning');
      } else if (!partsValid) {
        addToast("Impossible de terminer la prestation : veuillez d'abord valider les parts des intervenantes dans le détail du besoin.", 'warning');
      } else {
        addToast("Impossible de terminer la prestation : le statut de paiement est « Non confirmé ». Veuillez confirmer le statut de paiement dans le détail du besoin.", 'warning');
      }
      setConfirmTermineeModal(null);
      openDetail(d);
      if (!partsValid) {
        setShowPartsSection(true);
        setTimeout(() => {
          document.getElementById('gestion-des-parts-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      } else {
        setTimeout(() => {
          document.getElementById('statut-paiement-field')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      }
      return;
    }

    setConfirmingFin(true);
    try {
      await confirmerFinPrestation(d.id);
      addToast('Prestation validée comme terminée avec succès', 'success');
      addToast('Lien de satisfaction envoyé au client via WhatsApp', 'info');
      setConfirmTermineeModal(null);
      await fetchData();
    } catch (err: any) {
      console.error("Erreur confirmation fin prestation:", err);
      addToast(err.response?.data?.error || "Erreur lors de la confirmation de fin de prestation", 'error');
    } finally {
      setConfirmingFin(false);
    }
  };

  const handleAddOvertime = async (d: Demande, hours: number, motif?: string) => {
    if (!d || hours <= 0) return;
    setSavingOvertime(true);
    try {
      const res = await ajouterHeuresSupplementaires(d.id, { heures: hours, motif });
      const heureFin = res.data?.nouvelle_heure_fin_display || res.data?.nouvelle_heure_fin;
      addToast(`${hours}h supplémentaire(s) enregistrée(s). Alerte initiale désactivée, reprise prévue à ${heureFin}.`, 'success');
      setOvertimeModal(null);
      setConfirmTermineeModal(null);
      setOvertimeHours(1);
      setOvertimeMotif('');
      await fetchData();
    } catch (err: any) {
      console.error("Erreur ajout heures supplémentaires:", err);
      addToast(err.response?.data?.error || "Erreur lors de l'enregistrement des heures supplémentaires", 'error');
    } finally {
      setSavingOvertime(false);
    }
  };

  const handleAddAgentInCAO = async () => {
    if (!selectedAgentToAddInCAO || !showCAOModal) return;
    const agentId = parseInt(selectedAgentToAddInCAO, 10);
    if (isNaN(agentId)) return;

    setIsAddingAgentInCAO(true);
    try {
      const sendRes = await sendProfilToDemande(showCAOModal.id, agentId);
      const addedAgent = allProfils.find((p: any) => p.id === agentId);
      const agentName = addedAgent?.full_name || [addedAgent?.first_name, addedAgent?.last_name].filter(Boolean).join(' ') || `Profil #${agentId}`;
      addToast(`Femme de ménage (${agentName}) ajoutée avec succès`, 'success');

      const returnedShareId = sendRes.data?.share_id;
      const returnedShareLink = sendRes.data?.share_link || (returnedShareId ? `https://profil.agencemenage.ma/view/${returnedShareId}` : '');

      let freshDemande: Demande | null = null;
      try {
        const freshRes = await getDemande(showCAOModal.id);
        if (freshRes.data) {
          freshDemande = freshRes.data as Demande;
        }
      } catch (e) {
        console.warn('Erreur rechargement demande CAO:', e);
      }

      setShowCAOModal(prev => {
        const base = freshDemande || prev;
        if (!base) return null;

        const currentList = base.profils_envoyes || [];
        const updatedList = addedAgent && !currentList.some((p: any) => p.id === agentId)
          ? [...currentList, addedAgent]
          : currentList;

        const currentLinks = Array.isArray(base.profil_share_links) ? [...base.profil_share_links] : [];
        if (returnedShareLink && !currentLinks.some(l => l.agent_id === agentId)) {
          currentLinks.push({
            agent_id: agentId,
            agent_name: agentName,
            link: returnedShareLink
          });
        }

        return {
          ...base,
          profils_envoyes: updatedList,
          profil_share_links: currentLinks,
          profil_share_link: returnedShareLink || base.profil_share_link || currentLinks[currentLinks.length - 1]?.link
        };
      });

      setSelectedAgentToAddInCAO('');
      await fetchData();
    } catch (err: any) {
      console.error("Erreur lors de l'ajout du profil en CAO:", err);
      addToast(err.response?.data?.error || "Erreur lors de l'ajout de la femme de ménage", 'error');
    } finally {
      setIsAddingAgentInCAO(false);
    }
  };

  const handleCAOUpdate = async (demande: Demande, status: 'confirmed' | 'postponed' | 'cancelled') => {
    try {
      if (status === 'confirmed') {
        // Mark CAO as confirmed (cao = true)
        await confirmerCAO(demande.id);
        // Le statut devient "pres_confirmee" (Prestation confirmée)
        const formattedDate = new Date().toLocaleDateString('fr-FR', {
          day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const noteHeader = `[${formattedDate}] CAO Confirmé (Contact client : Oui) : ${caoNote.trim()}`;
        const updatedNotes = demande.note_operationnel ? `${demande.note_operationnel}\n\n${noteHeader}` : noteHeader;

        const updateData: any = {
          statut: 'pres_confirmee',
          cao: true,
          note_operationnel: updatedNotes,
          formulaire_data: {
            ...(demande.formulaire_data || {}),
            cao: {
              decision: 'confirmed',
              contact_confirme: true,
              note_convenue: caoNote.trim(),
              date_confirmation: new Date().toISOString(),
            }
          }
        };
        await updateDemande(demande.id, updateData);
        markNoteAsRead(demande.id, 'operationnel', updatedNotes);

        addToast('Prestation confirmée avec succès', 'success');
      } else if (status === 'postponed') {
        if (!caoPostponedDate) {
          addToast('Veuillez renseigner une nouvelle date proposée', 'warning');
          return;
        }

        // Reste dans le dashboard (statut en_cours) et CAO devient "reporte"
        await updateDemande(demande.id, {
          statut: 'en_cours',
          cao: 'reporte',
          date_intervention: caoPostponedDate,
          heure_intervention: caoPostponedTime,
          note_operationnel: caoNote || '',
        });
        addToast('CAO reporté : La demande reste dans le dashboard', 'info');
      } else if (status === 'cancelled') {
        if (!caoCancelReason.trim()) {
          addToast('Le motif d\'annulation est requis', 'warning');
          return;
        }

        // Statut devient "demande annulée" (annule - no accent for backend)
        await annulerDemande(demande.id, caoCancelReason.trim());
        if (caoNote.trim()) {
          await updateDemande(demande.id, { note_operationnel: caoNote });
        }
        addToast('Demande annulée', 'warning');
      }
      setShowCAOModal(null);
      setCaoDecision(null);
      setCaoCancelReason('');
      setCaoPostponedDate('');
      setCaoPostponedTime('');
      setCaoNote('');
      setCaoContactConfirmed(null);
      setSelectedAgentToAddInCAO('');
      setCaoMenuOpen(false);
      fetchData();
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de la mise à jour CAO', 'error');
    }
  };

  const openCAOModal = (demande: Demande) => {
    setShowCAOModal(demande);
    setSelectedAgentToAddInCAO('');

    // Recharger la demande complète pour s'assurer que profil_share_links est immédiatement à jour
    getDemande(demande.id).then(res => {
      if (res.data) {
        setShowCAOModal(res.data as Demande);
      }
    }).catch(err => console.warn('Erreur chargement détails CAO:', err));

    if (allProfils.length === 0) {
      getAgents({ no_page: 'true', page_size: 1000 }).then(res => {
        const rawAgents = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.results) ? res.data.results : []);
        const sorted = [...rawAgents].sort((a: any, b: any) => {
          const nameA = (a.full_name || `${a.first_name || ''} ${a.last_name || ''}`).trim().toLowerCase();
          const nameB = (b.full_name || `${b.first_name || ''} ${b.last_name || ''}`).trim().toLowerCase();
          return nameA.localeCompare(nameB);
        });
        setAllProfils(sorted);
      }).catch(err => console.warn('Failed to fetch agents for CAO:', err));
    }
    
    // Initialiser la décision selon l'état actuel de la demande
    let initialDecision: 'confirmed' | 'postponed' | 'cancelled' | null = null;
    if (demande.cao || ['pres_confirmee', 'pres_en_cours', 'pres_a_confirmer', 'pres_terminee', 'termine'].includes(demande.statut)) {
      initialDecision = 'confirmed';
    } else if (demande.statut === 'annule') {
      initialDecision = 'cancelled';
    }

    setCaoDecision(initialDecision);
    setCaoCancelReason('');
    setCaoPostponedDate((demande.date_intervention || '').slice(0, 10));
    setCaoPostponedTime(demande.heure_intervention || '');
    setCaoNote(demande.formulaire_data?.cao?.note_convenue || '');
    setCaoContactConfirmed(demande.formulaire_data?.cao?.contact_confirme ? 'oui' : (demande.cao ? 'oui' : null));
    setCaoMenuOpen(false);
    setCaoPreviewIndex(0);
  };

  const closeCAOModal = () => {
    setShowCAOModal(null);
    setCaoDecision(null);
    setCaoCancelReason('');
    setCaoPostponedDate('');
    setCaoPostponedTime('');
    setCaoNote('');
    setCaoContactConfirmed(null);
    setCaoMenuOpen(false);
    setCaoPreviewIndex(0);
  };

  const copyText = async (value: string, successMessage: string) => {
    if (!value) {
      addToast('Valeur introuvable', 'warning');
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      addToast(successMessage, 'success');
    } catch (error) {
      window.prompt('Copiez la valeur :', value);
    }
  };

  const getCaoProfileLinks = (demande: Demande) => {
    const links = Array.isArray(demande.profil_share_links) ? demande.profil_share_links : [];
    if (links.length > 0) return links;

    if (demande.profil_share_link) {
      return [{
        agent_id: demande.profils_envoyes?.[demande.profils_envoyes.length - 1]?.id || 0,
        agent_name:
          demande.profils_envoyes?.[demande.profils_envoyes.length - 1]?.full_name ||
          [
            demande.profils_envoyes?.[demande.profils_envoyes.length - 1]?.first_name,
            demande.profils_envoyes?.[demande.profils_envoyes.length - 1]?.last_name,
          ].filter(Boolean).join(' ') ||
          'Candidat',
        link: demande.profil_share_link,
      }];
    }

    if (demande.profils_envoyes?.length) {
      return demande.profils_envoyes.map((p: any) => {
        const shareRef = p.share_link || p.share_id || p.uuid;
        const link = shareRef
          ? (String(shareRef).startsWith('http') ? String(shareRef) : `https://profil.agencemenage.ma/view/${shareRef}`)
          : '';
        return {
          agent_id: p.id,
          agent_name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(' ') || `Profil #${p.id}`,
          link: link,
        };
      }).filter(item => Boolean(item.link));
    }

    return [];
  };

  const handleSendCaoWhatsApp = async (demande: Demande) => {
    if (!demande.profils_envoyes?.length) {
      addToast('Aucun candidat assigné pour cet envoi', 'warning');
      return;
    }

    setSendingCaoWhatsApp(true);
    try {
      const response = await sendWhatsApp(demande.id, 'cao_profil');
      addToast(response.data?.message || 'Fiches profil envoyées au commercial pour transfert au client !', 'success');
      fetchData();
    } catch (err: any) {
      console.error(err);
      const errMsg = err.response?.data?.error || 'Erreur lors de l\'envoi WhatsApp de la candidature';
      addToast(errMsg, 'error');
    } finally {
      setSendingCaoWhatsApp(false);
    }
  };

  const getSubscriptionDemandes = (parentId: number | string) => {
    const list = allDemandes.length > 0 ? allDemandes : demandes;
    const pId = Number(parentId);
    const filtered = list.filter(d => Number(d.id) === pId || (d.parent_demande && Number(d.parent_demande) === pId));
    console.log(`[getSubscriptionDemandes] parentId: ${parentId}, pId: ${pId}`);
    console.log(`[getSubscriptionDemandes] list length: ${list.length}, filtered length: ${filtered.length}`);
    console.log(`[getSubscriptionDemandes] list is allDemandes: ${allDemandes.length > 0}`);
    console.log(`[getSubscriptionDemandes] filtered items:`, filtered.map(x => ({ id: x.id, parent_demande: x.parent_demande, parts: x.parts_repartition })));
    return filtered;
  };

  const computeDuesForPaymentAndSupplement = (
    statutPaiementUi: string,
    partAgence: number,
    totalParts: number,
    hasSupplement: boolean,
    suppMontant: number,
    encaissePar: 'femme_de_menage' | 'agence' | string,
    isFreeOrCancelled: boolean,
    profilSeraPaye?: boolean,
    montantProfilAnnulation?: number,
    modePaiement?: string,
    montantEspeces?: number
  ) => {
    if (isFreeOrCancelled) {
      return {
        montant_profil_doit_agence: 0,
        montant_agence_doit_profil: profilSeraPaye ? (montantProfilAnnulation || 0) : 0,
      };
    }

    if (statutPaiementUi === 'paiement_partiel' || statutPaiementUi === 'Paiement partiel' || modePaiement === 'virement_especes') {
      const virEspDues = computeVirementEspecesDues(
        montantEspeces !== undefined ? Number(montantEspeces) : 0,
        totalParts,
        hasSupplement,
        suppMontant,
        encaissePar
      );
      return {
        montant_profil_doit_agence: virEspDues.montant_profil_doit_agence,
        montant_agence_doit_profil: virEspDues.montant_agence_doit_profil,
      };
    }

    const isProfilPaye = statutPaiementUi === 'profil_paye_client' || statutPaiementUi === 'Profil payé / Client';
    const isAgencePayee = statutPaiementUi === 'agence_payee_client' || statutPaiementUi === 'Agence payée / Client';

    if (isProfilPaye) {
      const dueAgence = (hasSupplement && encaissePar === 'agence')
        ? Math.max(0, roundMoney(partAgence - suppMontant))
        : partAgence;
      return {
        montant_profil_doit_agence: dueAgence,
        montant_agence_doit_profil: 0,
      };
    }

    if (isAgencePayee) {
      const dueAgence = (hasSupplement && encaissePar === 'femme_de_menage' && suppMontant > 0)
        ? suppMontant
        : 0;
      return {
        montant_profil_doit_agence: dueAgence,
        montant_agence_doit_profil: totalParts,
      };
    }

    // Other statuses (e.g. paye, commercial_paye_client, paiement_en_attente)
    const dueAgence = (hasSupplement && encaissePar === 'femme_de_menage' && suppMontant > 0)
      ? suppMontant
      : 0;
    return {
      montant_profil_doit_agence: dueAgence,
      montant_agence_doit_profil: (statutPaiementUi === 'paye' || statutPaiementUi === 'integral') ? totalParts : 0,
    };
  };

  const updatePartsAndAgency = (newParts: PartRepartitionItem[], overrideTvaActive?: boolean) => {
    setEditFormData((prev: any) => {
      const isFreeOrCancelled = prev.statut_paiement_ui === 'intervention_gratuite' || prev.statut_paiement_ui === 'facturation_annulee' || Boolean(prev.facturation_annulee);
      const montantHT = isFreeOrCancelled ? 0 : toNumber(prev.montant_ht ?? prev.prix);
      const tvaActive = overrideTvaActive !== undefined ? overrideTvaActive : (isFreeOrCancelled ? false : Boolean(prev.tva_active));
      const currentMontantTTC = isFreeOrCancelled ? 0 : roundMoney(tvaActive ? montantHT * 1.2 : montantHT);

      let adjustedParts = [...newParts];
      if (adjustedParts.length === 1) {
        adjustedParts[0] = { ...adjustedParts[0], is_delegate: true };
      } else if (adjustedParts.length > 1) {
        let foundDelegate = false;
        adjustedParts = adjustedParts.map(p => {
          if (p.is_delegate) {
            if (!foundDelegate) {
              foundDelegate = true;
              return { ...p, is_delegate: true };
            }
            return { ...p, is_delegate: false };
          }
          return p;
        });
      }

      adjustedParts = adjustedParts.map(p => {
        const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
        if (ag?.categorie === 'interne') {
          return {
            ...p,
            rate_value: 0,
            amount: 0,
          };
        }
        return p;
      });
      let nextMontantProfilAnnulation = prev.montant_profil_annulation;
      let nextProfilSeraPaye = prev.profil_sera_paye;

      if (isFreeOrCancelled) {
        // Do not redistribute the amountToDistribute. The parts amounts are calculated from hours/rates.
        // We sum them up to update the montant_profil_annulation automatically.
        const totalParts = adjustedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
        nextMontantProfilAnnulation = totalParts;
        nextProfilSeraPaye = totalParts > 0;
      }

      const totalParts = adjustedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
      
      let nextPartAgence = 0;
      const isAbonnement = prev.frequency === 'abonnement' || !!prev.parent_demande || !!selectedDemande?.parent_demande;

      if (isAbonnement) {
        const parentId = prev.parent_demande || selectedDemande?.parent_demande || selectedDemande?.id;
        const parentDemande = getParentDemande(parentId, selectedDemande!);
        const parentPrice = (selectedDemande?.id && Number(selectedDemande.id) === Number(parentId))
          ? currentMontantTTC
          : (parentDemande ? toNumber(parentDemande.prix) : 0);
          
        const subscriptionDemandes = getSubscriptionDemandes(parentId);
        const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande?.id)).reduce((sum, d) => {
          const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
          return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
        }, 0);
        
        const remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
        nextPartAgence = isFreeOrCancelled ? 0 : remainingAgencyShare;
      } else {
        nextPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(currentMontantTTC - totalParts));
      }

      const dues = computeDuesForPaymentAndSupplement(
        prev.statut_paiement_ui,
        nextPartAgence,
        totalParts,
        Boolean(prev.has_supplement_heures),
        toNumber(prev.supplement_heures_montant),
        prev.supplement_encaisse_par || (prev.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
        isFreeOrCancelled,
        nextProfilSeraPaye,
        nextMontantProfilAnnulation
      );

      const updates: any = {
        ...prev,
        parts_repartition: adjustedParts,
        part_agence: nextPartAgence,
        montant_profil_annulation: nextMontantProfilAnnulation,
        profil_sera_paye: nextProfilSeraPaye,
        montant_profil_doit_agence: dues.montant_profil_doit_agence,
        montant_agence_doit_profil: dues.montant_agence_doit_profil,
      };

      if (overrideTvaActive !== undefined) {
        updates.tva_active = overrideTvaActive;
      }

      return updates;
    });
  };

  const recalculatePriceAndSharesForDuration = (
    newHours: number,
    baseFormData?: any,
    overrideParts?: PartRepartitionItem[]
  ) => {
    setEditFormData((prev: any) => {
      const current = baseFormData || prev;
      if (newHours <= 0) return current;
      const oldHours = Number(current.duree || current.nb_heures || 4);

      const isFreeOrCancelled = current.statut_paiement_ui === 'intervention_gratuite' || current.statut_paiement_ui === 'facturation_annulee' || Boolean(current.facturation_annulee);
      const tvaActive = Boolean(current.tva_active);
      const currentHT = toNumber(current.montant_ht ?? current.prix);

      // 1. Recalculate Tarif HT and TTC
      let newMontantHT = currentHT;
      if (!isFreeOrCancelled) {
        const pricingInput: PricingInput = {
          service: current.service || selectedDemande?.service || '',
          duree: newHours,
          nb_intervenants: Number(current.nb_intervenants || current.nb_personnel || 1),
          frequence: current.frequence || '',
          produits: Boolean(current.produits || current.avec_produit),
          torchons: Boolean(current.torchons || current.avec_torchons),
          ville: current.ville || 'Casablanca',
          date: current.date || current.date_demarrage || current.date_intervention || '',
          scheduling_type: current.scheduling_type || 'flexible',
          heure: current.heure || current.heure_intervention || '',
          preference_horaire: current.preference_horaire || '',
          surface: toNumber(current.surface),
          rooms: current.rooms || {},
          formula: current.formula,
          size_tier: current.size_tier,
          conso: current.conso,
          linen_sets: current.linen_sets,
        };

        const calc = calculateTotalPrice(pricingInput);
        if (typeof calc === 'number' && calc > 0) {
          newMontantHT = calc;
        } else if (oldHours > 0 && currentHT > 0) {
          // Proportional fallback for custom pricing or devis
          newMontantHT = roundMoney((currentHT / oldHours) * newHours);
        }
      } else {
        newMontantHT = 0;
      }

      const newMontantTTC = isFreeOrCancelled ? 0 : roundMoney(tvaActive ? newMontantHT * 1.2 : newMontantHT);
      const newCaInitial = isFreeOrCancelled ? 0 : newMontantHT;

      // 2. Recalculate parts_repartition for profiles
      const rawParts = overrideParts || asArray<PartRepartitionItem>(current.parts_repartition, []);
      const updatedParts = rawParts.map(p => {
        const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
        const isInterne = ag?.categorie === 'interne';
        if (isInterne) {
          return {
            ...p,
            hours: newHours,
            rate_value: 0,
            amount: 0,
          };
        }

        const rateType = p.rate_type || 'taux_horaire_standard';
        if (rateType === 'taux_forfaitaire') {
          return p;
        }

        let rateValue = p.rate_value;
        if (rateType === 'taux_horaire_standard') {
          rateValue = getServiceDefaultRate(current.service || selectedDemande?.service, 'taux_horaire_standard', newHours).rate;
        }
        const pAmount = roundMoney(newHours * (rateValue || 0));

        return {
          ...p,
          hours: newHours,
          rate_type: rateType,
          rate_value: rateValue,
          amount: pAmount,
        };
      });

      const totalParts = updatedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);

      // 3. Recalculate Part Agence
      let nextPartAgence = 0;
      const isAbonnement = current.frequency === 'abonnement' || !!current.parent_demande || !!selectedDemande?.parent_demande;

      if (isAbonnement) {
        const parentId = current.parent_demande || selectedDemande?.parent_demande || selectedDemande?.id;
        const parentDemande = getParentDemande(parentId, selectedDemande!);
        const parentPrice = (selectedDemande?.id && Number(selectedDemande.id) === Number(parentId))
          ? newMontantTTC
          : (parentDemande ? toNumber(parentDemande.prix) : 0);

        const subscriptionDemandes = getSubscriptionDemandes(parentId);
        const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande?.id)).reduce((sum, d) => {
          const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
          return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
        }, 0);

        const remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
        nextPartAgence = isFreeOrCancelled ? 0 : remainingAgencyShare;
      } else {
        nextPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(newMontantTTC - totalParts));
      }

      let nextMontantProfilAnnulation = current.montant_profil_annulation;
      let nextProfilSeraPaye = current.profil_sera_paye;

      if (isFreeOrCancelled) {
        nextMontantProfilAnnulation = totalParts;
        nextProfilSeraPaye = totalParts > 0;
      }

      const baseMontantInitial = toNumber(current.montant_initial) > 0
        ? toNumber(current.montant_initial)
        : (toNumber(selectedDemande?.prix) > 0 ? toNumber(selectedDemande?.prix) : currentHT);

      const peopleCount = Math.max(1, Number(current.nb_intervenants || current.nb_personnel || 1));
      let nextHasSupplement = Boolean(current.has_supplement_heures);
      let nextSupplementMontant = 0;
      let nextSupplementRecupere = Boolean(current.supplement_heures_recupere_especes);

      if (nextHasSupplement) {
        const suppHours = toNumber(current.supplement_heures_nombre || 0);
        const suppRate = toNumber(current.supplement_heures_tarif_horaire) || getServiceBaseHourlyRate(current.service || selectedDemande?.service, selectedDemande);
        nextSupplementMontant = roundMoney(suppHours * suppRate * peopleCount);
      }

      const dues = computeDuesForPaymentAndSupplement(
        current.statut_paiement_ui,
        nextPartAgence,
        totalParts,
        nextHasSupplement,
        nextSupplementMontant,
        current.supplement_encaisse_par || (nextSupplementRecupere ? 'femme_de_menage' : 'agence'),
        isFreeOrCancelled,
        nextProfilSeraPaye,
        nextMontantProfilAnnulation
      );
      const montantProfilDoitAgence = dues.montant_profil_doit_agence;
      const montantAgenceDoitProfil = dues.montant_agence_doit_profil;

      return {
        ...current,
        duree: newHours,
        nb_heures: newHours,
        montant_ht: newMontantHT,
        prix: newMontantTTC,
        ca_initial: newCaInitial,
        montant_initial: baseMontantInitial,
        has_supplement_heures: nextHasSupplement,
        supplement_heures_montant: nextSupplementMontant,
        supplement_heures_recupere_especes: nextSupplementRecupere,
        parts_repartition: updatedParts,
        part_agence: nextPartAgence,
        montant_profil_doit_agence: montantProfilDoitAgence,
        montant_agence_doit_profil: montantAgenceDoitProfil,
        montant_profil_annulation: nextMontantProfilAnnulation,
        profil_sera_paye: nextProfilSeraPaye,
      };
    });
  };

  const recalculatePriceAndSharesForPeople = (
    newPeople: number,
    baseFormData?: any,
    overrideParts?: PartRepartitionItem[]
  ) => {
    setEditFormData((prev: any) => {
      const current = baseFormData || prev;
      if (newPeople <= 0) return current;
      const oldPeople = Number(current.nb_intervenants || current.nb_personnel || 1);
      const hours = Number(current.duree || current.nb_heures || 4);

      const isFreeOrCancelled = current.statut_paiement_ui === 'intervention_gratuite' || current.statut_paiement_ui === 'facturation_annulee' || Boolean(current.facturation_annulee);
      const tvaActive = Boolean(current.tva_active);
      const currentHT = toNumber(current.montant_ht ?? current.prix);

      // 1. Recalculate Tarif HT and TTC
      let newMontantHT = currentHT;
      if (!isFreeOrCancelled) {
        const pricingInput: PricingInput = {
          service: current.service || selectedDemande?.service || '',
          duree: hours,
          nb_intervenants: newPeople,
          frequence: current.frequence || '',
          produits: Boolean(current.produits || current.avec_produit),
          torchons: Boolean(current.torchons || current.avec_torchons),
          ville: current.ville || 'Casablanca',
          date: current.date || current.date_demarrage || current.date_intervention || '',
          scheduling_type: current.scheduling_type || 'flexible',
          heure: current.heure || current.heure_intervention || '',
          preference_horaire: current.preference_horaire || '',
          surface: toNumber(current.surface),
          rooms: current.rooms || {},
          formula: current.formula,
          size_tier: current.size_tier,
          conso: current.conso,
          linen_sets: current.linen_sets,
        };

        const calc = calculateTotalPrice(pricingInput);
        if (typeof calc === 'number' && calc > 0) {
          newMontantHT = calc;
        } else if (oldPeople > 0 && currentHT > 0) {
          // Proportional fallback for custom pricing, sur devis, or services like Auxiliaire
          newMontantHT = roundMoney((currentHT / oldPeople) * newPeople);
        }
      } else {
        newMontantHT = 0;
      }

      const newMontantTTC = isFreeOrCancelled ? 0 : roundMoney(tvaActive ? newMontantHT * 1.2 : newMontantHT);
      const newCaInitial = isFreeOrCancelled ? 0 : newMontantHT;

      // 2. Adjust and recalculate parts_repartition for profiles
      const rawParts = overrideParts || asArray<PartRepartitionItem>(current.parts_repartition, []);
      let updatedParts = [...rawParts];

      const defaultRateType = getDefaultRateTypeForService(current.service || selectedDemande?.service);
      const defaultHours = defaultRateType !== 'taux_forfaitaire' ? hours : undefined;
      const defaultDays = defaultRateType === 'taux_forfaitaire' ? Number(current.nb_jours || 1) : undefined;
      const defaultRateVal = defaultRateType === 'taux_horaire_standard'
        ? getServiceDefaultRate(current.service || selectedDemande?.service, defaultRateType, defaultHours).rate
        : (defaultRateType === 'taux_forfaitaire' ? getServiceDefaultRate(current.service || selectedDemande?.service, 'taux_forfaitaire').rate : 0);
      const defaultAmount = defaultRateVal !== undefined
        ? roundMoney((defaultRateType === 'taux_forfaitaire' ? defaultDays! : defaultHours!) * defaultRateVal)
        : 0;

      // Add profile slots if number of people increased
      while (updatedParts.length < newPeople) {
        updatedParts.push({
          profile_id: '',
          rate_type: defaultRateType,
          hours: defaultHours,
          days: defaultDays,
          rate_value: defaultRateVal,
          amount: defaultAmount,
          is_delegate: updatedParts.length === 0
        });
      }

      // If number of people decreased, trim unassigned slots first, then trailing slots
      if (updatedParts.length > newPeople) {
        while (updatedParts.length > newPeople && updatedParts[updatedParts.length - 1].profile_id === '') {
          updatedParts.pop();
        }
        while (updatedParts.length > newPeople) {
          updatedParts.pop();
        }
      }

      // Recalculate each profile part
      const hasExistingDelegate = rawParts.some(p => p.is_delegate);
      updatedParts = updatedParts.map((p, idx) => {
        const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
        const isInterne = ag?.categorie === 'interne';
        const isDelegate = hasExistingDelegate ? Boolean(p.is_delegate) : idx === 0;
        if (isInterne) {
          return {
            ...p,
            hours,
            rate_value: 0,
            amount: 0,
            is_delegate: isDelegate,
          };
        }

        const rateType = p.rate_type || 'taux_horaire_standard';
        if (rateType === 'taux_forfaitaire') {
          return {
            ...p,
            is_delegate: isDelegate,
          };
        }

        let rateValue = p.rate_value;
        if (rateType === 'taux_horaire_standard' || !rateValue) {
          rateValue = getServiceDefaultRate(current.service || selectedDemande?.service, 'taux_horaire_standard', hours).rate;
        }
        const pAmount = roundMoney(hours * (rateValue || 0));

        return {
          ...p,
          hours,
          rate_type: rateType,
          rate_value: rateValue,
          amount: pAmount,
          is_delegate: isDelegate,
        };
      });

      const totalParts = updatedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);

      // 3. Recalculate Part Agence
      let nextPartAgence = 0;
      const isAbonnement = current.frequency === 'abonnement' || !!current.parent_demande || !!selectedDemande?.parent_demande;

      if (isAbonnement) {
        const parentId = current.parent_demande || selectedDemande?.parent_demande || selectedDemande?.id;
        const parentDemande = getParentDemande(parentId, selectedDemande!);
        const parentPrice = (selectedDemande?.id && Number(selectedDemande.id) === Number(parentId))
          ? newMontantTTC
          : (parentDemande ? toNumber(parentDemande.prix) : 0);

        const subscriptionDemandes = getSubscriptionDemandes(parentId);
        const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande?.id)).reduce((sum, d) => {
          const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
          return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
        }, 0);

        const remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
        nextPartAgence = isFreeOrCancelled ? 0 : remainingAgencyShare;
      } else {
        nextPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(newMontantTTC - totalParts));
      }

      let nextMontantProfilAnnulation = current.montant_profil_annulation;
      let nextProfilSeraPaye = current.profil_sera_paye;

      if (isFreeOrCancelled) {
        nextMontantProfilAnnulation = totalParts;
        nextProfilSeraPaye = totalParts > 0;
      }

      const hasSupplement = Boolean(current.has_supplement_heures);
      let updatedSuppMontant = 0;
      const suppHours = toNumber(current.supplement_heures_nombre || 0);
      const suppRate = toNumber(current.supplement_heures_tarif_horaire) || getServiceBaseHourlyRate(current.service || selectedDemande?.service, selectedDemande);

      if (hasSupplement && suppHours > 0) {
        updatedSuppMontant = roundMoney(suppHours * suppRate * newPeople);
      }

      const dues = computeDuesForPaymentAndSupplement(
        current.statut_paiement_ui,
        nextPartAgence,
        totalParts,
        hasSupplement,
        updatedSuppMontant,
        current.supplement_encaisse_par || (current.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
        isFreeOrCancelled,
        nextProfilSeraPaye,
        nextMontantProfilAnnulation
      );
      const montantProfilDoitAgence = dues.montant_profil_doit_agence;
      const montantAgenceDoitProfil = dues.montant_agence_doit_profil;

      return {
        ...current,
        nb_intervenants: newPeople,
        nb_personnel: newPeople,
        montant_ht: newMontantHT,
        prix: newMontantTTC,
        ca_initial: newCaInitial,
        has_supplement_heures: hasSupplement,
        supplement_heures_nombre: suppHours,
        supplement_heures_tarif_horaire: suppRate,
        supplement_heures_montant: updatedSuppMontant,
        parts_repartition: updatedParts,
        part_agence: nextPartAgence,
        montant_profil_doit_agence: montantProfilDoitAgence,
        montant_agence_doit_profil: montantAgenceDoitProfil,
        profil_sera_paye: nextProfilSeraPaye,
        montant_profil_annulation: nextMontantProfilAnnulation,
      };
    });
  };

  const handleSupplementToggle = (activate: boolean) => {
    setEditFormData((prev: any) => {
      const currentDuree = Number(prev.duree || prev.nb_heures || 4);
      const currentPrice = toNumber(prev.prix || prev.montant_ht || 0);
      const currentSuppHours = toNumber(prev.supplement_heures_nombre || 0);
      const currentSuppAmount = toNumber(prev.supplement_heures_montant || 0);
      const defaultRate = toNumber(prev.supplement_heures_tarif_horaire) || getServiceBaseHourlyRate(prev.service, selectedDemande);
      const peopleCount = Math.max(1, Number(prev.nb_intervenants || prev.nb_personnel || 1));

      if (activate) {
        const suppHours = currentSuppHours > 0 ? currentSuppHours : 2;
        const suppAmount = roundMoney(suppHours * defaultRate * peopleCount);
        const deltaHours = suppHours - (prev.has_supplement_heures ? currentSuppHours : 0);
        const deltaPrice = suppAmount - (prev.has_supplement_heures ? currentSuppAmount : 0);

        const newTotalHours = Math.max(0.5, roundMoney(currentDuree + deltaHours));
        const newTotalCA = Math.max(0, roundMoney(currentPrice + deltaPrice));
        lastRecalculatedDurationRef.current = newTotalHours;

        const currentParts = asArray<PartRepartitionItem>(prev.parts_repartition, []);
        const updatedParts = currentParts.map(p => {
          const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
          if (ag?.categorie === 'interne') {
            return { ...p, hours: newTotalHours, rate_value: 0, amount: 0 };
          }
          if (p.rate_type === 'taux_forfaitaire') {
            return p;
          }
          const rateVal = p.rate_value || getServiceDefaultRate(prev.service || selectedDemande?.service, p.rate_type || 'taux_horaire_standard', newTotalHours).rate;
          return {
            ...p,
            hours: newTotalHours,
            rate_value: rateVal,
            amount: roundMoney(newTotalHours * rateVal),
          };
        });

        const totalParts = updatedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
        const newPartAgence = Math.max(0, roundMoney(newTotalCA - totalParts));
        const encaissePar = prev.supplement_encaisse_par || 'femme_de_menage';
        const isFreeOrCancelled = prev.statut_paiement_ui === 'intervention_gratuite' || prev.statut_paiement_ui === 'facturation_annulee' || Boolean(prev.facturation_annulee);

        const dues = computeDuesForPaymentAndSupplement(
          prev.statut_paiement_ui,
          newPartAgence,
          totalParts,
          true,
          suppAmount,
          encaissePar,
          isFreeOrCancelled,
          prev.profil_sera_paye,
          prev.montant_profil_annulation
        );

        return {
          ...prev,
          duree: newTotalHours,
          nb_heures: newTotalHours,
          prix: newTotalCA,
          montant_ht: prev.tva_active ? roundMoney(newTotalCA / 1.2) : newTotalCA,
          has_supplement_heures: true,
          supplement_heures_nombre: suppHours,
          supplement_heures_tarif_horaire: defaultRate,
          supplement_heures_montant: suppAmount,
          supplement_encaisse_par: encaissePar,
          supplement_heures_recupere_especes: encaissePar === 'femme_de_menage',
          parts_repartition: updatedParts,
          part_agence: newPartAgence,
          montant_agence_doit_profil: dues.montant_agence_doit_profil,
          montant_profil_doit_agence: dues.montant_profil_doit_agence,
        };
      } else {
        if (!prev.has_supplement_heures) return prev;

        const deltaHours = -currentSuppHours;
        const deltaPrice = -currentSuppAmount;

        const newTotalHours = Math.max(0.5, roundMoney(currentDuree + deltaHours));
        const newTotalCA = Math.max(0, roundMoney(currentPrice + deltaPrice));
        lastRecalculatedDurationRef.current = newTotalHours;

        const currentParts = asArray<PartRepartitionItem>(prev.parts_repartition, []);
        const updatedParts = currentParts.map(p => {
          const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
          if (ag?.categorie === 'interne') {
            return { ...p, hours: newTotalHours, rate_value: 0, amount: 0 };
          }
          if (p.rate_type === 'taux_forfaitaire') {
            return p;
          }
          const rateVal = p.rate_value || getServiceDefaultRate(prev.service || selectedDemande?.service, p.rate_type || 'taux_horaire_standard', newTotalHours).rate;
          return {
            ...p,
            hours: newTotalHours,
            rate_value: rateVal,
            amount: roundMoney(newTotalHours * rateVal),
          };
        });

        const totalParts = updatedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
        const newPartAgence = Math.max(0, roundMoney(newTotalCA - totalParts));
        const isFreeOrCancelled = prev.statut_paiement_ui === 'intervention_gratuite' || prev.statut_paiement_ui === 'facturation_annulee' || Boolean(prev.facturation_annulee);

        const dues = computeDuesForPaymentAndSupplement(
          prev.statut_paiement_ui,
          newPartAgence,
          totalParts,
          false,
          0,
          prev.supplement_encaisse_par || 'femme_de_menage',
          isFreeOrCancelled,
          prev.profil_sera_paye,
          prev.montant_profil_annulation
        );

        return {
          ...prev,
          duree: newTotalHours,
          nb_heures: newTotalHours,
          prix: newTotalCA,
          montant_ht: prev.tva_active ? roundMoney(newTotalCA / 1.2) : newTotalCA,
          has_supplement_heures: false,
          supplement_heures_nombre: 0,
          supplement_heures_montant: 0,
          supplement_heures_recupere_especes: false,
          parts_repartition: updatedParts,
          part_agence: newPartAgence,
          montant_agence_doit_profil: dues.montant_agence_doit_profil,
          montant_profil_doit_agence: dues.montant_profil_doit_agence,
        };
      }
    });
  };

  const handleSupplementChange = (newSuppHours: number, newSuppRate: number) => {
    setEditFormData((prev: any) => {
      const currentDuree = Number(prev.duree || prev.nb_heures || 4);
      const currentPrice = toNumber(prev.prix || prev.montant_ht || 0);
      const oldSuppHours = toNumber(prev.supplement_heures_nombre || 0);
      const oldSuppAmount = toNumber(prev.supplement_heures_montant || 0);
      const peopleCount = Math.max(1, Number(prev.nb_intervenants || prev.nb_personnel || 1));

      const safeSuppHours = Math.max(0, newSuppHours);
      const safeSuppRate = Math.max(0, newSuppRate);
      const newSuppAmount = roundMoney(safeSuppHours * safeSuppRate * peopleCount);

      const deltaHours = safeSuppHours - oldSuppHours;
      const deltaPrice = newSuppAmount - oldSuppAmount;

      const newTotalHours = Math.max(0.5, roundMoney(currentDuree + deltaHours));
      const newTotalCA = Math.max(0, roundMoney(currentPrice + deltaPrice));
      lastRecalculatedDurationRef.current = newTotalHours;

      const currentParts = asArray<PartRepartitionItem>(prev.parts_repartition, []);
      const updatedParts = currentParts.map(p => {
        const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
        if (ag?.categorie === 'interne') {
          return { ...p, hours: newTotalHours, rate_value: 0, amount: 0 };
        }
        if (p.rate_type === 'taux_forfaitaire') {
          return p;
        }
        const rateVal = p.rate_value || getServiceDefaultRate(prev.service || selectedDemande?.service, p.rate_type || 'taux_horaire_standard', newTotalHours).rate;
        return {
          ...p,
          hours: newTotalHours,
          rate_value: rateVal,
          amount: roundMoney(newTotalHours * rateVal),
        };
      });

      const totalParts = updatedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
      const newPartAgence = Math.max(0, roundMoney(newTotalCA - totalParts));
      const encaissePar = prev.supplement_encaisse_par || (prev.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence');
      const isFreeOrCancelled = prev.statut_paiement_ui === 'intervention_gratuite' || prev.statut_paiement_ui === 'facturation_annulee' || Boolean(prev.facturation_annulee);

      const dues = computeDuesForPaymentAndSupplement(
        prev.statut_paiement_ui,
        newPartAgence,
        totalParts,
        true,
        newSuppAmount,
        encaissePar,
        isFreeOrCancelled,
        prev.profil_sera_paye,
        prev.montant_profil_annulation
      );

      return {
        ...prev,
        duree: newTotalHours,
        nb_heures: newTotalHours,
        prix: newTotalCA,
        montant_ht: prev.tva_active ? roundMoney(newTotalCA / 1.2) : newTotalCA,
        has_supplement_heures: true,
        supplement_heures_nombre: safeSuppHours,
        supplement_heures_tarif_horaire: safeSuppRate,
        supplement_heures_montant: newSuppAmount,
        parts_repartition: updatedParts,
        part_agence: newPartAgence,
        montant_agence_doit_profil: dues.montant_agence_doit_profil,
        montant_profil_doit_agence: dues.montant_profil_doit_agence,
      };
    });
  };

  const handleSupplementEncaissementChange = (encaissement: 'femme_de_menage' | 'agence') => {
    setEditFormData((prev: any) => {
      const isFreeOrCancelled = prev.statut_paiement_ui === 'intervention_gratuite' || prev.statut_paiement_ui === 'facturation_annulee' || Boolean(prev.facturation_annulee);
      const parts = asArray<PartRepartitionItem>(prev.parts_repartition, []);
      const totalParts = parts.reduce((sum, p) => sum + toNumber(p.amount), 0);
      const partAgence = toNumber(prev.part_agence);
      const suppMontant = toNumber(prev.supplement_heures_montant);
      const hasSupp = Boolean(prev.has_supplement_heures && suppMontant > 0);

      const dues = computeDuesForPaymentAndSupplement(
        prev.statut_paiement_ui,
        partAgence,
        totalParts,
        hasSupp,
        suppMontant,
        encaissement,
        isFreeOrCancelled,
        prev.profil_sera_paye,
        prev.montant_profil_annulation
      );

      return {
        ...prev,
        supplement_encaisse_par: encaissement,
        supplement_heures_recupere_especes: encaissement === 'femme_de_menage',
        montant_profil_doit_agence: dues.montant_profil_doit_agence,
        montant_agence_doit_profil: dues.montant_agence_doit_profil,
      };
    });
  };

  const handleUpdate = async () => {
    if (!selectedDemande) return;
    
    const form = document.getElementById('edit-mission-form') as HTMLFormElement;
    if (form && !form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid') as HTMLElement;
      if (firstInvalid) {
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid.focus();
        addToast("Veuillez remplir tous les champs obligatoires", "error");
      }
      return;
    }
    
    try {
      const isFreeOrCancelled = editFormData.statut_paiement_ui === 'intervention_gratuite' || editFormData.statut_paiement_ui === 'facturation_annulee' || Boolean(editFormData.facturation_annulee);
      const montantHT = isFreeOrCancelled ? 0 : toNumber(editFormData.montant_ht ?? editFormData.prix);
      const tvaActive = isFreeOrCancelled ? false : Boolean(editFormData.tva_active);
      const montantTTC = isFreeOrCancelled ? 0 : roundMoney(tvaActive ? montantHT * 1.2 : montantHT);
      const montantVerse = isFreeOrCancelled ? 0 : toNumber(editFormData.montant_verse);

      const normalizedFrequence = (editFormData.frequence || '').toString().toLowerCase();
      const frequency = normalizedFrequence
        ? (normalizedFrequence === 'une fois' ? 'oneshot' : 'abonnement')
        : selectedDemande.frequency;

      let partsRepartition = asArray<PartRepartitionItem>(editFormData.parts_repartition, [])
        .map((item) => {
          const ag = allProfils.find(a => a.id === Number(item.profile_id)) || (selectedDemande.profils_envoyes?.find((a: any) => a.id === Number(item.profile_id)));
          const isInterne = ag?.categorie === 'interne';
          return {
            profile_id: item.profile_id,
            amount: isInterne ? 0 : toNumber(item.amount),
            is_delegate: Boolean(item.is_delegate),
            rate_type: item.rate_type,
            hours: item.hours,
            days: item.days,
            rate_value: isInterne ? 0 : item.rate_value,
            created_at: item.created_at,
            created_by_name: item.created_by_name,
          };
        })
        .filter((item) => item.profile_id !== '');

      if (partsRepartition.length === 1) {
        partsRepartition[0].is_delegate = true;
      }

      const isAbonnement = frequency === 'abonnement' || !!editFormData.parent_demande || !!selectedDemande.parent_demande;
      let finalPartAgence = 0;
      if (isAbonnement) {
        const parentId = editFormData.parent_demande || selectedDemande.parent_demande || selectedDemande.id;
        const parentDemande = getParentDemande(parentId, selectedDemande!);
        const parentPrice = (Number(selectedDemande.id) === Number(parentId))
          ? montantTTC
          : (parentDemande ? toNumber(parentDemande.prix) : 0);
          
        const subscriptionDemandes = getSubscriptionDemandes(parentId);
        const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
        const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande.id)).reduce((sum, d) => {
          const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
          return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
        }, 0);
        
        const remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
        finalPartAgence = isFreeOrCancelled ? 0 : remainingAgencyShare;
      } else {
        const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
        finalPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(montantTTC - totalParts));
      }

      if (isFreeOrCancelled) {
        const amountToDistribute = editFormData.profil_sera_paye ? toNumber(editFormData.montant_profil_annulation) : 0;
        const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
        if (Math.abs(totalParts - amountToDistribute) > 0.01 && partsRepartition.length > 0) {
          const count = partsRepartition.length;
          const amountPerProfile = roundMoney(amountToDistribute / count);
          partsRepartition = partsRepartition.map((p, i) => ({
            ...p,
            amount: i === count - 1 ? roundMoney(amountToDistribute - (amountPerProfile * (count - 1))) : amountPerProfile
          }));
        }
      }

      if (['pres_terminee', 'termine'].includes(editFormData.statut) && !isFreeOrCancelled) {
        const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
        const singlePart = Number(editFormData.part_profil || editFormData.montant_agence_doit_profil || 0);
        const hasUnassignedProfile = partsRepartition.some(p => !p.profile_id || Number(p.profile_id) <= 0);
        const hasInterneOnly = partsRepartition.length > 0 && !hasUnassignedProfile && partsRepartition.every(p => {
          const prof = allProfils.find((a: any) => a.id === Number(p.profile_id)) || selectedDemande.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id));
          return prof?.categorie === 'interne';
        });

        if (hasUnassignedProfile) {
          addToast("Veuillez sélectionner un profil pour chaque ligne dans la gestion des parts.", 'warning');
          setShowPartsSection(true);
          setTimeout(() => {
            document.getElementById('gestion-des-parts-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 150);
          return;
        }

        if (totalParts <= 0 && singlePart <= 0 && !hasInterneOnly) {
          addToast('Veuillez définir et valider la part de la femme de ménage.', 'warning');
          setShowPartsSection(true);
          setTimeout(() => {
            document.getElementById('gestion-des-parts-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 150);
          return;
        }

        const currentPaymentUi = editFormData.statut_paiement_ui || getPaymentUiValue(editFormData.statut_paiement || 'non_paye', Boolean(editFormData.facturation_annulee));
        if (currentPaymentUi === 'non_confirme' || currentPaymentUi === 'Non confirmé') {
          addToast("Impossible de passer en prestation terminée : le statut de paiement est « Non confirmé ». Veuillez sélectionner un statut de paiement confirmé.", 'warning');
          setTimeout(() => {
            document.getElementById('statut-paiement-field')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 150);
          return;
        }
      }

      const formatPhone = (p: string) => {
        if (!p) return "";
        let cleaned = p.replace(/\s+/g, '');
        if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
        if (!cleaned.startsWith('+')) return `+212${cleaned}`;
        return cleaned;
      };

      const isAuxiliaire = exactEditServiceNormalized.includes('auxiliaire de vie') || exactEditServiceNormalized.includes('auxiliaire');
      const cleanerCount = isAuxiliaire ? (parseInt(editFormData.nb_personnel) || 1) : (parseInt(editFormData.nb_intervenants) || 1);

      const updateData: any = {
        service: editFormData.service,
        segment: editFormData.segment,
        statut: editFormData.statut,
        prix: montantTTC,
        nb_heures: parseInt(editFormData.duree || editFormData.nb_heures) || 0,
        nb_intervenants: cleanerCount,
        avec_produit: Boolean(editFormData.produits || editFormData.avec_produit),
        frequency,
        frequency_label: editFormData.frequence || selectedDemande.frequency_label || '',
        mode_paiement: editFormData.mode_paiement || '',
        statut_paiement: 'non_paye',
        avance_paiement: montantVerse,
        date_intervention: editFormData.date || editFormData.date_intervention || null,
        heure_intervention: editFormData.heure || editFormData.heure_intervention || '',
        note_commercial: editFormData.note_commercial || '',
        note_operationnel: editFormData.note_operationnel || '',
        preference_horaire: editFormData.preference_horaire || '',
        client_name: editFormData.client_name || '',
        client_phone: formatPhone(editFormData.client_phone || ''),
        client_whatsapp: formatPhone(editFormData.client_whatsapp || editFormData.client_phone || ''),
        client_city: editFormData.ville || '',
        client_neighborhood: editFormData.quartier || '',
        client_address: editFormData.adresse || '',
      };

      const paymentUiValue = editFormData.statut_paiement_ui || getPaymentUiValue(editFormData.statut_paiement || 'non_paye', Boolean(editFormData.facturation_annulee));

      // Logic: Status transitions
      let finalStatutPaiementUi = paymentUiValue;
      let triggerSatisfactionWhatsApp = false;

      if (finalStatutPaiementUi === 'paye' && !['pres_terminee', 'termine'].includes(editFormData.statut)) {
        addToast("Le statut 'Payé' ne peut être sélectionné que si la prestation est terminée.", "error");
        return;
      }

      if (finalStatutPaiementUi === 'profil_paye_client') {
        if (partsRepartition.length > 1) {
          const hasDelegate = partsRepartition.some((p) => Boolean(p.is_delegate));
          if (!hasDelegate) {
            addToast("Il est nécessaire de sélectionner un délégué.", "error");
            return;
          }
        } else if (partsRepartition.length === 1) {
          partsRepartition[0].is_delegate = true;
        }
      }

      if (editFormData.statut === 'termine' && selectedDemande.statut !== 'termine') {
        if (!finalStatutPaiementUi || finalStatutPaiementUi === 'non_confirme') {
          finalStatutPaiementUi = 'paiement_en_attente';
        }
        triggerSatisfactionWhatsApp = true;
      } else if (editFormData.statut === 'pres_terminee' && selectedDemande.statut !== 'pres_terminee') {
        if (!finalStatutPaiementUi || finalStatutPaiementUi === 'non_confirme') {
          finalStatutPaiementUi = 'paiement_en_attente';
        }
      }


      const paymentOption = PAYMENT_STATUS_OPTIONS.find((option) => option.value === finalStatutPaiementUi);
      updateData.statut_paiement = paymentOption?.apiValue || editFormData.statut_paiement || 'non_paye';

      const previousFormData = selectedDemande.formulaire_data || {};
      const previousAdditional = previousFormData.additionalServices || {};
      const effectiveStartDate = editFormData.date_reservation || editFormData.date_demarrage || editFormData.date_debut || editFormData.date || editFormData.date_intervention || '';
      if (effectiveStartDate) {
        updateData.date_intervention = effectiveStartDate;
      }

      const baseMontantInitial = toNumber(editFormData.montant_initial) > 0
        ? toNumber(editFormData.montant_initial)
        : (toNumber((selectedDemande as any).montant_initial) > 0
          ? toNumber((selectedDemande as any).montant_initial)
          : (toNumber(selectedDemande.prix) > 0 ? toNumber(selectedDemande.prix) : montantTTC));

      const dues = computeDuesForPaymentAndSupplement(
        finalStatutPaiementUi,
        finalPartAgence,
        partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0),
        Boolean(editFormData.has_supplement_heures),
        toNumber(editFormData.supplement_heures_montant),
        editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
        isFreeOrCancelled,
        Boolean(editFormData.profil_sera_paye),
        toNumber(editFormData.montant_profil_annulation)
      );

      updateData.formulaire_data = {
        ...(selectedDemande.formulaire_data || {}),
        nom: editFormData.client_name || previousFormData.nom || '',
        whatsapp_phone: formatPhone(editFormData.client_whatsapp || editFormData.client_phone || '') || previousFormData.whatsapp_phone || '',
        ville: editFormData.ville || '',
        quartier: editFormData.quartier || '',
        adresse: editFormData.adresse || '',
        preference_horaire: editFormData.preference_horaire || '',
        type_habitation: editFormData.type_habitation || '',
        frequence: editFormData.frequence || '',
        nb_intervenants: cleanerCount,
        numberOfPeople: cleanerCount,
        nb_intervenantes: cleanerCount,
        surface: toNumber(editFormData.surface),
        details_pieces: editFormData.details_pieces || '',
        duree: parseInt(editFormData.duree || editFormData.nb_heures) || 0,
        produits: Boolean(editFormData.produits || editFormData.avec_produit),
        torchons: Boolean(editFormData.torchons || editFormData.avec_torchons),
        rooms: editFormData.rooms || previousFormData.rooms || {},
        service_type: editFormData.service_type || '',
        structure_type: editFormData.structure_type || '',
        scheduling_type: editFormData.scheduling_type || '',
        intervention_nature: editFormData.intervention_nature || '',
        accommodation_state: editFormData.accommodation_state || '',
        cleanliness_type: editFormData.cleanliness_type || '',
        heure: editFormData.heure || editFormData.heure_intervention || '',
        formula: editFormData.formula || previousFormData.formula || 'A',
        size_tier: editFormData.size_tier || previousFormData.size_tier || '1chambre',
        sizeTier: editFormData.size_tier || previousFormData.size_tier || '1chambre',
        conso: Boolean(editFormData.conso),
        linen_sets: parseInt(editFormData.linen_sets) || 0,
        linenSets: parseInt(editFormData.linen_sets) || 0,
        date: effectiveStartDate || previousFormData.date || '',
        date_reservation: effectiveStartDate || previousFormData.date_reservation || '',
        date_demarrage: effectiveStartDate || previousFormData.date_demarrage || '',
        date_debut: effectiveStartDate || previousFormData.date_debut || '',
        schedulingDate: effectiveStartDate || previousFormData.schedulingDate || '',
        nb_personnel: cleanerCount,
        lieu_garde: editFormData.lieu_garde || 'domicile',
        age_personne: editFormData.age_personne || '',
        sexe_personne: editFormData.sexe_personne || '',
        mobilite: editFormData.mobilite || '',
        situation_medicale: editFormData.situation_medicale || '',
        nb_jours: parseInt(editFormData.nb_jours) || 1,
        montant_initial: baseMontantInitial,
        additionalServices: {
          ...previousAdditional,
          produitsEtOutils: Boolean(editFormData.produits || editFormData.avec_produit),
          torchonsEtSerpierres: Boolean(editFormData.torchons || editFormData.avec_torchons),
        },
        facturation: {
          ...(previousFormData.facturation || {}),
          montant_ht: montantHT,
          tva_active: tvaActive,
          montant_ttc: montantTTC,
          montant_verse: montantVerse,
          montant_virement: editFormData.mode_paiement === 'virement_especes' ? montantVerse : undefined,
          montant_especes: editFormData.mode_paiement === 'virement_especes' 
            ? (editFormData.montant_especes !== undefined && editFormData.montant_especes !== '' ? toNumber(editFormData.montant_especes) : Math.max(0, montantTTC - montantVerse)) 
            : undefined,
          montant_profil_doit: toNumber(editFormData.montant_profil_doit),
          facturation_annulee: finalStatutPaiementUi === 'facturation_annulee' || finalStatutPaiementUi === 'intervention_gratuite',
          statut_paiement_ui: finalStatutPaiementUi,
          mode_paiement: editFormData.mode_paiement || '',
          encaisse_par: editFormData.encaisse_par || '',
          part_agence: finalPartAgence,
          parts_repartition: partsRepartition,
          has_supplement_heures: Boolean(editFormData.has_supplement_heures),
          supplement_heures_nombre: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_nombre) : 0,
          supplement_heures_tarif_horaire: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_tarif_horaire) : 0,
          supplement_heures_montant: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_montant) : 0,
          supplement_encaisse_par: editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
          supplement_heures_recupere_especes: editFormData.has_supplement_heures ? Boolean(editFormData.supplement_encaisse_par === 'femme_de_menage' || editFormData.supplement_heures_recupere_especes) : false,
          annulation_raison: editFormData.annulation_raison || '',
          profil_sera_paye: Boolean(editFormData.profil_sera_paye),
          montant_profil_annulation: editFormData.profil_sera_paye ? toNumber(editFormData.montant_profil_annulation) : 0,
          montant_agence_doit_profil: dues.montant_agence_doit_profil,
          montant_profil_doit_agence: dues.montant_profil_doit_agence,
          ca_initial: toNumber(editFormData.ca_initial),
        },
        part_agence: finalPartAgence,
        parts_repartition: partsRepartition,
        has_supplement_heures: Boolean(editFormData.has_supplement_heures),
        supplement_heures_nombre: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_nombre) : 0,
        supplement_heures_tarif_horaire: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_tarif_horaire) : 0,
        supplement_heures_montant: editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_montant) : 0,
        supplement_encaisse_par: editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
        supplement_heures_recupere_especes: editFormData.has_supplement_heures ? Boolean(editFormData.supplement_encaisse_par === 'femme_de_menage' || editFormData.supplement_heures_recupere_especes) : false,
        notes: editFormData.note_client || '',
      };

      updateData.montant_profil_doit_agence = dues.montant_profil_doit_agence;
      updateData.montant_agence_doit_profil = dues.montant_agence_doit_profil;

      updateData.montant_initial = baseMontantInitial;
      updateData.avec_produit = Boolean(editFormData.produits || editFormData.avec_produit);
      updateData.part_agence = finalPartAgence;
      updateData.parts_repartition = partsRepartition;
      updateData.has_supplement_heures = Boolean(editFormData.has_supplement_heures);
      updateData.supplement_heures_nombre = editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_nombre) : 0;
      updateData.supplement_heures_tarif_horaire = editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_tarif_horaire) : 0;
      updateData.supplement_heures_montant = editFormData.has_supplement_heures ? toNumber(editFormData.supplement_heures_montant) : 0;
      updateData.supplement_encaisse_par = editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence');
      updateData.supplement_heures_recupere_especes = editFormData.has_supplement_heures ? Boolean(editFormData.supplement_encaisse_par === 'femme_de_menage' || editFormData.supplement_heures_recupere_especes) : false;

      if (editFormData.mode_paiement === 'virement_especes') {
        const virVal = montantVerse;
        const espVal = toNumber(editFormData.montant_especes) > 0 
          ? toNumber(editFormData.montant_especes) 
          : Math.max(0, roundMoney(toNumber(montantTTC) - montantVerse));
        updateData.montant_virement = virVal;
        updateData.montant_especes = espVal;
        updateData.avance_paiement = virVal;
        updateData.reste_a_payer = espVal;
        updateData.formulaire_data.montant_virement = virVal;
        updateData.formulaire_data.montant_especes = espVal;
      }

      const response = await updateDemande(selectedDemande.id, updateData);

      // If child subscription demand, update parent demand's part_agence in the DB
      const parentId = editFormData.parent_demande || selectedDemande.parent_demande;
      if (isAbonnement && parentId) {
        const parentDem = getParentDemande(parentId, selectedDemande!);
        if (parentDem) {
          const parentPrevForm = parentDem.formulaire_data || {};
          const parentPrevFact = parentPrevForm.facturation || {};
          const parentStatutPaiementUi = parentPrevFact.statut_paiement_ui;
          
          const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
          const subscriptionDemandes = getSubscriptionDemandes(parentId);
          const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande.id)).reduce((sum, d) => {
            const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
            return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
          }, 0);
          
          const parentPrice = toNumber(parentDem.prix);
          const newParentPartAgence = roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal));
          
          const parentUpdateData: any = {
            part_agence: newParentPartAgence,
            formulaire_data: {
              ...parentPrevForm,
              facturation: {
                ...parentPrevFact,
                part_agence: newParentPartAgence,
                montant_profil_doit_agence: parentStatutPaiementUi === 'profil_paye_client' ? newParentPartAgence : 0,
              },
              part_agence: newParentPartAgence
            }
          };
          await updateDemande(parentId, parentUpdateData);
        }
      }

      // Automated Action: Satisfaction WhatsApp
      if (triggerSatisfactionWhatsApp || (editFormData.statut === 'pres_terminee' && selectedDemande.statut !== 'pres_terminee')) {
        try {
          const clientPhone = editFormData.client_whatsapp || editFormData.client_phone || previousFormData.whatsapp_phone;
          if (clientPhone) {
            const res = await sendWhatsApp(selectedDemande.id, 'feedback');
            addToast(res.data?.message || 'Lien de satisfaction envoyé au commercial responsable', 'info');
          }
        } catch (waErr) {
          console.error("WhatsApp error:", waErr);
        }
      }

      // Assignation automatique des profils (Gestion des parts)
      const existingProfilIds = selectedDemande.profils_envoyes?.map((p: any) => p.id) || [];
      const currentProfilIds = partsRepartition
        .map((p) => parseInt(p.profile_id as unknown as string))
        .filter((id) => !isNaN(id));
      const newProfilIds = currentProfilIds.filter((id) => !existingProfilIds.includes(id));

      if (newProfilIds.length > 0) {
        for (const id of newProfilIds) {
          try {
            await sendProfilToDemande(selectedDemande.id, id);
          } catch (err) {
            console.error("Erreur lors de l'assignation automatique du profil", err);
          }
        }
        addToast(`${newProfilIds.length} profil(s) automatiquement assigné(s) au besoin`, 'success');
      }

      // Retrait automatique des profils supprimés de la répartition
      const removedProfilIds = existingProfilIds.filter((id: number) => !currentProfilIds.includes(id));
      if (removedProfilIds.length > 0) {
        for (const id of removedProfilIds) {
          try {
            await removeProfilFromDemande(selectedDemande.id, id);
          } catch (err) {
            console.error("Erreur lors du retrait automatique du profil", err);
          }
        }
        addToast(`${removedProfilIds.length} profil(s) retiré(s) du besoin`, 'info');
      }

      // Mettre à jour selectedDemande
      if (response.data) {
        setSelectedDemande(response.data);
      }

      await fetchData();
      emitFinanceSync({ source: 'Dashboard', demandeId: selectedDemande.id });
      closeDetailModal();
      addToast('Mise à jour effectuée avec succès !', 'success');

      if (editFormData.envoyer_whatsapp) {
        addToast('Demande de régénération et envoi WhatsApp transmise.', 'info');
      }
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de la mise à jour.', 'error');
    }
  };

  const closeDetailModal = () => {
    lastRecalculatedDurationRef.current = null;
    lastRecalculatedPeopleRef.current = null;
    setShowDetail(false);
    setIsEditing(false);
  };

  const openDetail = (d: Demande, autoExpand: boolean = false) => {
    if (allProfils.length === 0) {
      getAgents({ no_page: 'true', page_size: 1000 }).then(res => {
        const raw = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.data?.results) ? res.data.results : []);
        if (raw.length > 0) {
          const sorted = [...raw].sort((a: any, b: any) => {
            const nameA = (a.full_name || `${a.first_name || ''} ${a.last_name || ''}`).trim().toLowerCase();
            const nameB = (b.full_name || `${b.first_name || ''} ${b.last_name || ''}`).trim().toLowerCase();
            return nameA.localeCompare(nameB);
          });
          setAllProfils(sorted);
        }
      }).catch(() => {});
    }

    const formData = d.formulaire_data || {};
    const facturationData = formData.facturation || {};
    const prixValue = toNumber(d.prix);
    const tvaActive = Boolean(facturationData.tva_active);
    const montantHT = toNumber(facturationData.montant_ht) || (tvaActive ? roundMoney(prixValue / 1.2) : prixValue);
    const caInitial = toNumber(facturationData.ca_initial) || 
      (facturationData.facturation_annulee 
        ? (tvaActive ? roundMoney(prixValue / 1.2) : prixValue)
        : (montantHT > 0 ? montantHT : (tvaActive ? roundMoney(prixValue / 1.2) : prixValue)));

    const savedMontantInitial = toNumber(
      facturationData.montant_initial ??
      facturationData.prix_initial ??
      formData.montant_initial ??
      (d as any).montant_initial ??
      0
    );
    const existingSuppMontant = toNumber(
      facturationData.supplement_heures_montant ??
      formData.supplement_heures_montant ??
      d.supplement_heures_montant ??
      0
    );
    const initialPrice = savedMontantInitial > 0
      ? savedMontantInitial
      : (existingSuppMontant > 0
        ? Math.max(0, roundMoney(prixValue - existingSuppMontant))
        : prixValue);

    const paymentUiValue = getPaymentUiValue(
      d.statut_paiement,
      Boolean(facturationData.facturation_annulee),
      facturationData.statut_paiement_ui
    );

    // Synchroniser automatiquement parts_repartition avec les profils actuellement assignés (profils_envoyes)
    let savedParts = asArray<PartRepartitionItem>(facturationData.parts_repartition || formData.parts_repartition, []);
    
    let effectiveProfils = d.profils_envoyes;
    if ((!effectiveProfils || effectiveProfils.length === 0) && d.parent_demande) {
      const parentD = getParentDemande(d.parent_demande, d);
      if (parentD?.profils_envoyes && parentD.profils_envoyes.length > 0) {
        effectiveProfils = parentD.profils_envoyes;
      }
    }

    if (effectiveProfils && effectiveProfils.length > 0) {
      const activeProfileIds = new Set(effectiveProfils.map((p: any) => Number(p.id)).filter(id => !isNaN(id)));
      
      // 1. Conserver uniquement les parts des profils encore assignés à la demande
      savedParts = savedParts.filter(p => {
        const pId = Number(p.profile_id);
        return !pId || activeProfileIds.has(pId);
      });
      
      const existingProfileIds = new Set(savedParts.map(p => Number(p.profile_id)).filter(id => !isNaN(id)));
      
      // 2. Ajouter automatiquement les profils actuellement assignés mais absents de la répartition
      effectiveProfils.forEach((p: any, idx: number) => {
        const pId = Number(p.id);
        if (pId && !existingProfileIds.has(pId)) {
          savedParts.push({
            profile_id: pId,
            amount: 0,
            is_delegate: savedParts.length === 0 && idx === 0,
          });
          existingProfileIds.add(pId);
        }
      });
    } else {
      // Si aucun profil n'est assigné, la répartition doit être vide
      savedParts = [];
    }

    // Ensure all savedParts elements are fully initialized with rate details
    savedParts = savedParts.map(p => {
      const ag = allProfils.find(a => a.id === Number(p.profile_id)) || (d.profils_envoyes?.find((a: any) => a.id === Number(p.profile_id)));
      const isInterne = ag?.categorie === 'interne';

      const rateType = p.rate_type || getDefaultRateTypeForService(d.service);
      let hours = p.hours;
      let days = p.days;
      let rateValue = p.rate_value;
      let amount = p.amount;

      const defaultHours = Number(d.nb_heures || d.formulaire_data?.duree || d.formulaire_data?.nb_heures || 4);
      const defaultDays = Number(d.formulaire_data?.nb_jours || 1);

      if (isInterne) {
        return {
          ...p,
          rate_type: rateType,
          hours: hours !== undefined ? hours : (rateType === 'taux_forfaitaire' ? undefined : defaultHours),
          days: days !== undefined ? days : (rateType === 'taux_forfaitaire' ? defaultDays : undefined),
          rate_value: 0,
          amount: 0,
        };
      }

      if (rateType === 'taux_forfaitaire') {
        if (days === undefined) days = defaultDays;
        if (rateValue === undefined) {
          if (amount > 0) {
            rateValue = roundMoney(amount / days);
          } else {
            rateValue = getServiceDefaultRate(d.service, rateType).rate;
          }
        }
        amount = roundMoney(days * rateValue);
      } else {
        // hourly
        if (hours === undefined) hours = defaultHours;
        if (rateValue === undefined) {
          if (amount > 0) {
            rateValue = roundMoney(amount / hours);
          } else {
            rateValue = getServiceDefaultRate(d.service, rateType, hours).rate;
          }
        }
        // Check if the rate_type wasn't set and rate matches standard, or if it differs:
        let finalRateType = p.rate_type;
        if (!finalRateType) {
          const standardRate = getServiceDefaultRate(d.service, 'taux_horaire_standard', hours).rate;
          if (Math.abs(rateValue - standardRate) < 0.01) {
            finalRateType = 'taux_horaire_standard';
            rateValue = standardRate;
          } else {
            finalRateType = 'taux_horaire_exceptionnel';
          }
        }
        amount = roundMoney(hours * rateValue);
        return {
          ...p,
          rate_type: finalRateType,
          hours,
          rate_value: rateValue,
          amount
        };
      }

      return {
        ...p,
        rate_type: rateType,
        days,
        rate_value: rateValue,
        amount
      };
    });

    if (savedParts.length === 1) {
      savedParts[0] = { ...savedParts[0], is_delegate: true };
    } else if (savedParts.length > 1) {
      let foundDelegate = false;
      savedParts = savedParts.map(p => {
        if (p.is_delegate) {
          if (!foundDelegate) {
            foundDelegate = true;
            return { ...p, is_delegate: true };
          }
          return { ...p, is_delegate: false };
        }
        return p;
      });
    }

    const isFreeOrCancelledLocal = paymentUiValue === 'intervention_gratuite' || paymentUiValue === 'facturation_annulee';
    const demandMontantTTC = isFreeOrCancelledLocal
      ? 0
      : (prixValue > 0 ? prixValue : roundMoney(tvaActive ? montantHT * 1.2 : montantHT));

    const savedPartAgence = toNumber(
      facturationData.part_agence ??
      formData.part_agence ??
      (d as any).part_agence ??
      -1
    );

    let initialPartAgence = 0;
    const currentDemandProfilesTotal = savedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);

    if (d.frequency === 'abonnement' || !!d.parent_demande) {
      const parentId = d.parent_demande || d.id;
      const parentDemande = getParentDemande(parentId, d);
      const parentPrice = toNumber(parentDemande.prix);
      
      const subscriptionDemandes = getSubscriptionDemandes(parentId);
      const otherDemandsProfilesTotal = subscriptionDemandes.filter(x => Number(x.id) !== Number(d.id)).reduce((sum, x) => {
        const parts = x.parts_repartition || x.formulaire_data?.facturation?.parts_repartition || [];
        return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
      }, 0);
      
      const remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (currentDemandProfilesTotal + otherDemandsProfilesTotal)));
      initialPartAgence = isFreeOrCancelledLocal
        ? 0
        : remainingAgencyShare;
    } else {
      const calculatedOneshotShare = Math.max(0, roundMoney(demandMontantTTC - currentDemandProfilesTotal));
      initialPartAgence = isFreeOrCancelledLocal
        ? 0
        : (savedPartAgence >= 0 && Math.abs(savedPartAgence - calculatedOneshotShare) < 0.01
            ? savedPartAgence
            : calculatedOneshotShare);
    }

    let initialMontantAgenceDoitProfil = toNumber(facturationData.montant_agence_doit_profil);
    let initialMontantProfilDoitAgence = toNumber(facturationData.montant_profil_doit_agence);

    if (paymentUiValue === 'agence_payee_client') {
      if (initialMontantAgenceDoitProfil === 0 && currentDemandProfilesTotal > 0) {
        initialMontantAgenceDoitProfil = currentDemandProfilesTotal;
      }
      initialMontantProfilDoitAgence = 0;
    } else if (paymentUiValue === 'profil_paye_client') {
      if (initialMontantProfilDoitAgence === 0 && initialPartAgence > 0) {
        initialMontantProfilDoitAgence = initialPartAgence;
      }
      initialMontantAgenceDoitProfil = 0;
    }

    const isVirEsp = (facturationData.mode_paiement || d.mode_paiement) === 'virement_especes';

    const savedVirement = facturationData.montant_virement ?? (d as any).montant_virement ?? formData.montant_virement ?? (
      isVirEsp ? (facturationData.montant_verse !== undefined && facturationData.montant_verse !== '' ? facturationData.montant_verse : d.avance_paiement) : undefined
    );
    const initialMontantVerse = savedVirement !== undefined && savedVirement !== ''
      ? toNumber(savedVirement)
      : toNumber(facturationData.montant_verse ?? d.avance_paiement ?? 0);

    let initialMontantEspeces = facturationData.montant_especes ?? (d as any).montant_especes ?? formData.montant_especes;
    if ((initialMontantEspeces === undefined || initialMontantEspeces === '') && isVirEsp) {
      const tot = prixValue > 0 ? prixValue : (tvaActive ? roundMoney(montantHT * 1.2) : montantHT);
      if (tot > 0) {
        initialMontantEspeces = Math.max(0, roundMoney(tot - initialMontantVerse));
      }
    }

    setSelectedDemande(d);
    setIsEditing(true);
    setEditFormData({
      parent_demande: d.parent_demande || null,
      prix: prixValue,
      montant_ht: montantHT,
      montant_initial: initialPrice,
      ca_initial: caInitial,
      tva_active: tvaActive,
      geste_commercial: d.geste_commercial || null,
      montant_verse: initialMontantVerse,
      montant_especes: initialMontantEspeces !== undefined && initialMontantEspeces !== '' ? toNumber(initialMontantEspeces) : '',
      montant_profil_doit: toNumber(facturationData.montant_profil_doit),
      facturation_annulee: Boolean(facturationData.facturation_annulee),
      part_agence: initialPartAgence,
      parts_repartition: savedParts,
      has_supplement_heures: Boolean(
        facturationData.has_supplement_heures ?? (
          toNumber(facturationData.supplement_heures_montant ?? formData.supplement_heures_montant ?? d.supplement_heures_montant ?? 0) > 0 ||
          toNumber(facturationData.supplement_heures_nombre ?? 0) > 0
        )
      ),
      supplement_heures_nombre: toNumber(facturationData.supplement_heures_nombre ?? (
        toNumber(facturationData.supplement_heures_montant ?? 0) > 0
          ? Math.round(toNumber(facturationData.supplement_heures_montant) / (toNumber(facturationData.supplement_heures_tarif_horaire) || getServiceBaseHourlyRate(d.service, d)))
          : 0
      )),
      supplement_heures_tarif_horaire: toNumber(facturationData.supplement_heures_tarif_horaire) || getServiceBaseHourlyRate(d.service, d),
      supplement_heures_montant: toNumber(facturationData.supplement_heures_montant ?? formData.supplement_heures_montant ?? d.supplement_heures_montant ?? 0),
      supplement_encaisse_par: facturationData.supplement_encaisse_par || (
        facturationData.supplement_heures_recupere_especes === false ? 'agence' : 'femme_de_menage'
      ),
      supplement_heures_recupere_especes: facturationData.supplement_encaisse_par === 'agence'
        ? false
        : Boolean(facturationData.supplement_heures_recupere_especes ?? true),
      mode_paiement: facturationData.mode_paiement || d.mode_paiement || '',
      statut_paiement: d.statut_paiement,
      statut_paiement_ui: paymentUiValue,
      encaisse_par: facturationData.encaisse_par || '',
      annulation_raison: facturationData.annulation_raison || '',
      profil_sera_paye: Boolean(facturationData.profil_sera_paye),
      montant_profil_annulation: toNumber(facturationData.montant_profil_annulation),
      montant_agence_doit_profil: initialMontantAgenceDoitProfil,
      montant_profil_doit_agence: initialMontantProfilDoitAgence,
      nb_heures: d.nb_heures || d.formulaire_data?.duree || d.formulaire_data?.nb_heures || '',
      duree: formData.duree || d.nb_heures || formData.duration || '',
      date_intervention: getDemandeStartDate(d),
      date: getDemandeStartDate(d),
      date_reservation: d.formulaire_data?.date_reservation || getDemandeStartDate(d),
      date_demarrage: getDemandeStartDate(d),
      date_debut: getDemandeStartDate(d),
      heure_intervention: d.heure_intervention || formData.heure || '',
      heure: formData.heure || d.heure_intervention || '',
      note_commercial: d.note_commercial || '',
      note_operationnel: d.note_operationnel || '',
      note_client: formData.notes || formData.message || '',
      service: d.service,
      segment: d.segment,
      frequency: (d.parent_demande || d.frequency === 'abonnement') ? 'abonnement' : 'oneshot',
      frequence: normalizeFrequence(formData.frequence || d.frequency_label || ((d.frequency === 'oneshot' && !d.parent_demande) ? 'une fois' : '1/sem')),
      client_name: d.client_name || d.client_name_display || d.client_detail?.display_name || formData.nom || formData.fullName || '',
      client_phone: d.client_phone || d.client_phone_display || d.client_detail?.phone || formData.phone || formData.whatsapp_phone || '',
      client_whatsapp: d.client_whatsapp || d.client_whatsapp_display || d.client_detail?.whatsapp || formData.whatsapp_phone || formData.whatsapp || '',
      client_email: d.client_email || d.client_detail?.email || formData.email || '',
      neighborhood: d.neighborhood_city || 'Casablanca',
      is_devis: d.is_devis,
      statut: d.statut,
      type_habitation: normalizeStructure(formData.type_habitation || formData.structure_type || ''),
      structure_type: normalizeStructure(formData.structure_type || ''),
      service_type: formData.service_type || 'flexible',
      scheduling_type: formData.scheduling_type || formData.type_planification || (d.heure_intervention ? 'fixed' : 'flexible'),
      intervention_nature: formData.intervention_nature || formData.nature_intervention || 'entretien_regulier',
      accommodation_state: formData.accommodation_state || formData.etat_logement || 'habite',
      cleanliness_type: formData.cleanliness_type || formData.type_proprete || 'regulier',
      nb_personnel: formData.nb_intervenants || formData.nb_personnel || formData.numberOfPeople || d.nb_intervenants || 1,
      surface: formData.surface || formData.surfaceArea || 0,
      details_pieces: formData.details_pieces || '',
      ville: formData.ville || d.client_city || d.client_detail?.city || 'Casablanca',
      quartier: normalizeQuartier(formData.quartier || d.client_neighborhood || d.client_detail?.neighborhood || ''),
      adresse: formData.adresse || d.client_address || d.client_detail?.address || '',
      preference_horaire: normalizeTimePref(formData.preference_horaire || ''),
      nb_intervenants: formData.nb_intervenants || formData.nb_personnel || formData.numberOfPeople || d.nb_intervenants || 1,
      rooms: formData.rooms || {
        cuisine: 0,
        suiteAvecBain: 0,
        suiteSansBain: 0,
        salleDeBain: 0,
        chambre: 0,
        salonMarocain: 0,
        salonEuropeen: 0,
        toilettesLavabo: 0,
        rooftop: 0,
        escalier: 0,
      },
      avec_produit: d.avec_produit || formData.produits || formData.produitsEtOutils || false,
      produits: d.avec_produit || formData.produits || formData.produitsEtOutils || false,
      avec_torchons: formData.torchons || formData.torchonsEtSerpierres || false,
      torchons: formData.torchons || formData.torchonsEtSerpierres || false,
      lieu_garde: formData.lieu_garde || 'domicile',
      age_personne: formData.age_personne || '',
      sexe_personne: normalizeSexe(formData.sexe_personne || ''),
      mobilite: normalizeMobilite(formData.mobilite || ''),
      situation_medicale: formData.situation_medicale || '',
      nb_jours: formData.nb_jours || 1,
      formula: formData.formula || 'A',
      size_tier: formData.size_tier || formData.sizeTier || '1chambre',
      conso: formData.conso || false,
      linen_sets: formData.linen_sets || formData.linenSets || 0,
      regenerer_devis: false,
      envoyer_whatsapp: false
    });
    const initialDuration = Number(formData.duree || d.nb_heures || formData.duration || 4);
    lastRecalculatedDurationRef.current = initialDuration;
    const initialPeople = Number(formData.nb_intervenants || formData.nb_personnel || formData.numberOfPeople || d.nb_intervenants || 1);
    lastRecalculatedPeopleRef.current = initialPeople;
    setIsFormExpanded(autoExpand);
    setIsAgencyExpanded(autoExpand);
    setShowPartsSection(false);
    setShowHistorySection(false);
    fetchAuditHistory(d.id);
    setShowDetail(true);
  };

  useEffect(() => {
    if (editFormData?.duree !== undefined && editFormData.duree < minDuree) {
      setEditFormData((prev: any) => ({ ...prev, duree: minDuree }));
    }
  }, [minDuree, editFormData?.duree]);

  // Real-time automatic recalculation of pricing, CA, profile parts, agency share and balances when hours change
  useEffect(() => {
    if (!showDetail || !isEditing) return;
    const currentDuree = Number(editFormData?.duree || editFormData?.nb_heures);
    if (!currentDuree || currentDuree <= 0) return;

    if (lastRecalculatedDurationRef.current !== null && lastRecalculatedDurationRef.current !== currentDuree) {
      lastRecalculatedDurationRef.current = currentDuree;
      recalculatePriceAndSharesForDuration(currentDuree);
    }
  }, [editFormData?.duree, editFormData?.nb_heures, showDetail, isEditing]);

  // Real-time automatic recalculation of pricing, CA, profile parts, agency share and balances when people count changes
  useEffect(() => {
    if (!showDetail || !isEditing) return;
    const currentPeople = Number(editFormData?.nb_intervenants || editFormData?.nb_personnel || 1);
    if (!currentPeople || currentPeople <= 0) return;

    if (lastRecalculatedPeopleRef.current !== null && lastRecalculatedPeopleRef.current !== currentPeople) {
      lastRecalculatedPeopleRef.current = currentPeople;
      recalculatePriceAndSharesForPeople(currentPeople);
    }
  }, [editFormData?.nb_intervenants, editFormData?.nb_personnel, showDetail, isEditing]);

  useEffect(() => { fetchData(); }, []);
  useFinanceSync(fetchData, { ignoreSource: 'Dashboard' });

  useEffect(() => {
    // Synchroniser les statuts automatiques du workflow (heures de début / fin)
    const runWorkflowSync = async () => {
      try {
        const res = await syncPrestationWorkflow();
        if (res.data?.to_en_cours > 0 || res.data?.to_a_confirmer > 0 || res.data?.alerts_sent > 0) {
          fetchData();
        }
      } catch (err) {
        // En arrière-plan silencieux
      }
    };

    runWorkflowSync();
    const interval = setInterval(runWorkflowSync, 60000);
    return () => clearInterval(interval);
  }, []);

  // Auto-open edit modal when navigating with ?edit=<demandeId>
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (!editId || loading) return;
    const id = Number(editId);
    if (isNaN(id)) return;

    // Try to find it in the current dashboard list first
    const found = demandes.find(d => d.id === id);
    if (found) {
      openDetail(found, true);
      setSearchParams({}, { replace: true });
    } else {
      // Demande has left the dashboard — fetch it directly
      getDemande(id).then(res => {
        if (res.data) {
          openDetail(res.data as Demande, true);
        } else {
          addToast('Demande introuvable', 'error');
        }
        setSearchParams({}, { replace: true });
      }).catch(() => {
        addToast('Erreur lors du chargement de la demande', 'error');
        setSearchParams({}, { replace: true });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, searchParams]);



  // Ferme les menus d'action lorsqu'on clique ailleurs
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest && (target.closest('.action-menu') || target.closest('.icon-btn'))) {
        return;
      }
      setActiveMenu(null);
      setActiveMoreMenu(null);
      setCogMenuCoords(null);
      setMoreMenuCoords(null);
    };

    if (activeMenu !== null || activeMoreMenu !== null) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [activeMenu, activeMoreMenu]);

  const filtered = useMemo(() => {
    return demandes.filter((d) => {
      // Exclure les contrats mères d'abonnement
      const isRootSubscriptionContract = (d.frequency === 'abonnement' || (d as any).frequence === 'abonnement') && !d.parent_demande;
      if (isRootSubscriptionContract) {
        return false;
      }

      // Exclure les prestations terminées du tableau de bord
      if (d.statut === 'pres_terminee' || d.statut === 'termine') {
        return false;
      }

      // Filtre Type (Tout, One Shot, Abonnement, Airbnb)
      const serviceLower = (d.service || '').toLowerCase();
      const isAirbnb = serviceLower.includes('airbnb') || serviceLower.includes('air bnb');
      const isAbonn = d.frequency === 'abonnement' || !!d.parent_demande;

      if (typeFilter === 'a_confirmer') {
        if (d.statut !== 'pres_a_confirmer') return false;
      } else {
        if (typeFilter === 'oneshot' && (isAbonn || isAirbnb)) return false;
        if (typeFilter === 'abonnement' && !isAbonn) return false;
        if (typeFilter === 'airbnb' && !isAirbnb) return false;
      }
      
      // Exclure les missions payées du tableau de bord (sauf si opérationnellement actives ou fille d'abonnement)
      const facturation = d.formulaire_data?.facturation || {};
      const statutUi = facturation.statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
      if (statutUi === 'paye' && !['pres_confirmee', 'pres_en_cours', 'pres_a_confirmer'].includes(d.statut) && !d.parent_demande) {
        return false;
      }

      // Recherche
      if (search) {
        const clientName = d.client_name || d.formulaire_data?.nom || '';
        if (!clientName.toLowerCase().includes(search.toLowerCase()) && !d.service.toLowerCase().includes(search.toLowerCase())) return false;
      }

      // Filtre Service (SPP/SPE)
      if (serviceFilter !== 'tous') {
        if (serviceFilter === 'spp' && d.segment !== 'particulier') return false;
        if (serviceFilter === 'spe' && d.segment !== 'entreprise') return false;
      }

      // Filtre Prestation
      if (prestationFilter !== 'toutes' && !matchesV6ServiceFilter(d.service, prestationFilter)) return false;

      // Filtre Date
      if (dateRange.start || dateRange.end) {
        // En Dashboard, on utilise la date de démarrage / d'intervention canonique
        const dateRangeStr = getDemandeStartDate(d);
        if (dateRangeStr) {
          const dateInterObj = new Date(dateRangeStr);
          if (dateRange.start && dateInterObj < new Date(dateRange.start)) return false;
          if (dateRange.end) {
            const endObj = new Date(dateRange.end);
            endObj.setHours(23, 59, 59, 999);
            if (dateInterObj > endObj) return false;
          }
        }
      }

      return true;
    });
  }, [demandes, typeFilter, search, serviceFilter, prestationFilter, dateRange]);

  const montantHT = toNumber(editFormData.montant_ht ?? editFormData.prix);
  const montantTTC = roundMoney(editFormData.tva_active ? montantHT * 1.2 : montantHT);
  const partsRepartition: PartRepartitionItem[] = asArray<PartRepartitionItem>(editFormData.parts_repartition, []);
  
  const canEditBesoinForm = Boolean(
    hasPermissionWithContext(user, 'editer_besoin', selectedDemande) ||
    hasPermissionWithContext(user, 'editer_besoin_agence', selectedDemande) ||
    hasPermissionWithContext(user, 'editer_besoin_facture', selectedDemande) ||
    hasPermission(user, 'modifier_demande')
  );

  const canEditAgencyForm = Boolean(
    hasPermissionWithContext(user, 'editer_besoin_agence', selectedDemande) ||
    hasPermissionWithContext(user, 'editer_besoin_facture', selectedDemande) ||
    hasPermissionWithContext(user, 'editer_besoin', selectedDemande) ||
    hasPermission(user, 'modifier_demande')
  );
  
  const currentPaymentStatutUi = editFormData.statut_paiement_ui || getPaymentUiValue(editFormData.statut_paiement || 'non_paye', Boolean(editFormData.facturation_annulee));
  const isPartsLocked = currentPaymentStatutUi === 'commercial_paye_client';
  let remainingAgencyShare = 0;
  let globalAbonnementPrice = 0;
  const isAbonnement = editFormData.frequency === 'abonnement' || Boolean(editFormData.parent_demande) || Boolean(selectedDemande?.parent_demande) || selectedDemande?.frequency === 'abonnement';
  const isChildSession = isAbonnement && Boolean(selectedDemande?.parent_demande || editFormData.parent_demande);
  if (isAbonnement && selectedDemande) {
    const parentId = editFormData.parent_demande || selectedDemande.parent_demande || selectedDemande.id;
    const parentDemande = getParentDemande(parentId, selectedDemande);
    
    if (parentDemande && Number(parentDemande.id) === Number(parentId) && toNumber(parentDemande.prix) > 0) {
      globalAbonnementPrice = toNumber(parentDemande.prix);
    }
    if (globalAbonnementPrice <= 0) {
      const fd = (selectedDemande as any)?.formulaire_data || editFormData || {};
      globalAbonnementPrice = toNumber(fd.montant_1er_mois || fd.montant_devis || fd.prix_base || 0);
    }
    if (globalAbonnementPrice <= 0 && parentDemande) {
      const pFd = (parentDemande as any)?.formulaire_data || {};
      globalAbonnementPrice = toNumber(pFd.montant_1er_mois || pFd.montant_devis || pFd.prix_base || 0);
    }
    if (globalAbonnementPrice <= 0) {
      globalAbonnementPrice = toNumber(parentDemande?.prix || selectedDemande?.prix || editFormData.prix || 0);
    }

    const parentPrice = globalAbonnementPrice > 0
      ? globalAbonnementPrice
      : ((Number(selectedDemande.id) === Number(parentId)) ? montantTTC : (parentDemande ? toNumber(parentDemande.prix) : 0));
      
    const subscriptionDemandes = getSubscriptionDemandes(parentId);
    const totalParts = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
    const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande.id)).reduce((sum, d) => {
      const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
      return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
    }, 0);
    
    remainingAgencyShare = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Tableau de bord</h1>
          <p className="page-subtitle">Vue d'ensemble des besoins clients validés (en cours et terminés)</p>
        </div>
        <button className="btn btn-secondary" onClick={fetchData}>
          <RefreshCw size={16} />
          Actualiser
        </button>
      </div>

      {/* Stats cards */}
      <div className="stats-grid">
        <div
          className="stat-card"
          style={{ backgroundColor: '#edba54', color: 'white', cursor: 'pointer' }}
          onClick={() => {
            setBlinkNouveau(true);
            setTimeout(() => setBlinkNouveau(false), 5000);
          }}
        >
          <div className="stat-icon" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}><ClipboardCheck size={22} /></div>
          <div>
            <p className="stat-value">{stats.en_cours}</p>
            <p className="stat-label">Demandes en cours</p>
            <p className="text-sm" style={{ color: 'rgba(255,255,255,0.92)' }}>
              {stats.en_cours_particulier} part. - {stats.en_cours_entreprise} ent. ({stats.en_cours_nouveau}{' '}
              {stats.en_cours_nouveau > 1 ? 'nouveaux' : 'nouveau'})
            </p>
          </div>
        </div>
        <div
          className="stat-card"
          style={{ backgroundColor: '#d9c532', color: 'white', cursor: 'pointer' }}
          onClick={() => navigate('/demandes')}
        >
          <div className="stat-icon" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}><Clock size={22} /></div>
          <div>
            <p className="stat-value">{stats.en_attente}</p>
            <p className="stat-label">En attente</p>
          </div>
        </div>
      </div>

      {/* Toolbar & Filters */}
      <div className="dashboard-toolbar">
        <div className="search-box">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Rechercher..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select className="filter-select" value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
          <option value="tous">Tous segments</option>
          <option value="spp">Segment Particuliers (SPP)</option>
          <option value="spe">Segment Entreprises (SPE)</option>
        </select>

        <select className="filter-select" value={prestationFilter} onChange={(e) => setPrestationFilter(e.target.value)}>
          <option value="toutes">Toutes les prestations</option>
          {(serviceFilter === 'spp'
            ? V6_SERVICES_BY_SEGMENT.particulier
            : serviceFilter === 'spe'
              ? V6_SERVICES_BY_SEGMENT.entreprise
              : V6_SERVICES_FILTER_LIST
          ).map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <div className="flex gap-2">
          <div className="pro-date-picker">
            <Calendar size={18} className="calendar-icon" />
            <input
              type="text"
              placeholder="Du"
              value={dateRange.start}
              onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))}
              onFocus={(e) => e.target.type = 'date'}
              onBlur={(e) => e.target.type = 'text'}
              className="pro-date-input"
            />
          </div>
          <div className="pro-date-picker">
            <Calendar size={18} className="calendar-icon" />
            <input
              type="text"
              placeholder="Au"
              value={dateRange.end}
              onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))}
              onFocus={(e) => e.target.type = 'date'}
              onBlur={(e) => e.target.type = 'text'}
              className="pro-date-input"
            />
          </div>
        </div>

        <div className="view-toggles">
          <button
            className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
            title="Vue liste"
          >
            <List size={20} />
          </button>
          <button
            className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="Vue icônes"
          >
            <Grid size={20} />
          </button>
        </div>
      </div>

      {/* Boutons filtres - Tableau des demandes */}
      <div className="type-filter-pills" style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`pill-btn ${typeFilter === 'tout' ? 'active' : ''}`}
          onClick={() => setTypeFilter('tout')}
          style={{
            padding: '8px 20px',
            borderRadius: '20px',
            border: typeFilter === 'tout' ? '1px solid #037265' : '1px solid #cbd5e1',
            backgroundColor: typeFilter === 'tout' ? '#037265' : '#f1f5f9',
            color: typeFilter === 'tout' ? '#ffffff' : '#334155',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: typeFilter === 'tout' ? '0 2px 4px rgba(3,114,101,0.2)' : 'none'
          }}
        >
          Tout ({demandes.length})
        </button>
        <button
          type="button"
          className={`pill-btn ${typeFilter === 'oneshot' ? 'active' : ''}`}
          onClick={() => setTypeFilter('oneshot')}
          style={{
            padding: '8px 20px',
            borderRadius: '20px',
            border: typeFilter === 'oneshot' ? '1px solid #037265' : '1px solid #cbd5e1',
            backgroundColor: typeFilter === 'oneshot' ? '#037265' : '#f1f5f9',
            color: typeFilter === 'oneshot' ? '#ffffff' : '#334155',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: typeFilter === 'oneshot' ? '0 2px 4px rgba(3,114,101,0.2)' : 'none'
          }}
        >
          One Shot ({demandes.filter(d => d.frequency !== 'abonnement' && !d.parent_demande && !(d.service || '').toLowerCase().includes('airbnb') && !(d.service || '').toLowerCase().includes('air bnb')).length})
        </button>
        <button
          type="button"
          className={`pill-btn ${typeFilter === 'abonnement' ? 'active' : ''}`}
          onClick={() => setTypeFilter('abonnement')}
          style={{
            padding: '8px 20px',
            borderRadius: '20px',
            border: typeFilter === 'abonnement' ? '1px solid #037265' : '1px solid #cbd5e1',
            backgroundColor: typeFilter === 'abonnement' ? '#037265' : '#f1f5f9',
            color: typeFilter === 'abonnement' ? '#ffffff' : '#334155',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: typeFilter === 'abonnement' ? '0 2px 4px rgba(3,114,101,0.2)' : 'none'
          }}
        >
          Abonnement ({demandes.filter(d => d.frequency === 'abonnement' || !!d.parent_demande).length})
        </button>
        <button
          type="button"
          className={`pill-btn ${typeFilter === 'airbnb' ? 'active' : ''}`}
          onClick={() => setTypeFilter('airbnb')}
          style={{
            padding: '8px 20px',
            borderRadius: '20px',
            border: typeFilter === 'airbnb' ? '1px solid #037265' : '1px solid #cbd5e1',
            backgroundColor: typeFilter === 'airbnb' ? '#037265' : '#f1f5f9',
            color: typeFilter === 'airbnb' ? '#ffffff' : '#334155',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: typeFilter === 'airbnb' ? '0 2px 4px rgba(3,114,101,0.2)' : 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>
            Air bnb ({demandes.filter(d => (d.service || '').toLowerCase().includes('airbnb') || (d.service || '').toLowerCase().includes('air bnb')).length})
          </span>
          {canViewAirbnbTdb && airbnbTdbSummary.all.length > 0 && (
            <span
              style={{
                backgroundColor: typeFilter === 'airbnb' ? 'rgba(255,255,255,0.22)' : '#e6f4f2',
                color: typeFilter === 'airbnb' ? '#ffffff' : '#037265',
                borderRadius: '999px',
                padding: '1px 8px',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              {airbnbTdbSummary.all.length} TDB
              {airbnbTdbSummary.a_assigner.length > 0 ? ` · ${airbnbTdbSummary.a_assigner.length} à assigner` : ''}
            </span>
          )}
        </button>
        {(() => {
          const aConfirmerCount = demandes.filter(d => d.statut === 'pres_a_confirmer').length;
          return (
            <button
              type="button"
              className={`pill-btn ${typeFilter === 'a_confirmer' ? 'active' : ''}`}
              onClick={() => setTypeFilter('a_confirmer')}
              style={{
                padding: '8px 20px',
                borderRadius: '20px',
                border: typeFilter === 'a_confirmer' ? '1px solid #d97706' : (aConfirmerCount > 0 ? '1px solid #f59e0b' : '1px solid #cbd5e1'),
                backgroundColor: typeFilter === 'a_confirmer' ? '#d97706' : (aConfirmerCount > 0 ? '#fffbeb' : '#f1f5f9'),
                color: typeFilter === 'a_confirmer' ? '#ffffff' : (aConfirmerCount > 0 ? '#b45309' : '#334155'),
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: typeFilter === 'a_confirmer' ? '0 2px 4px rgba(217,119,6,0.2)' : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              {aConfirmerCount > 0 && <AlertTriangle size={15} style={{ color: typeFilter === 'a_confirmer' ? '#ffffff' : '#d97706' }} />}
              Prestations terminées à confirmer ({aConfirmerCount})
            </button>
          );
        })()}
      </div>

      {/* Airbnb J-1 18h & Jour J Summary Banner */}
      {typeFilter === 'tout' && canViewAirbnbTdb && (
        airbnbTdbSummary.a_assigner.length > 0 ||
        airbnbTdbSummary.sans_demarrage_2h.length > 0 ||
        airbnbTdbSummary.ecarts_linge.length > 0
      ) && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 18px',
            borderRadius: '12px',
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Building2 size={18} color="#037265" />
            <span style={{ fontWeight: 700, color: '#065f46', fontSize: '14px' }}>
              Airbnb J-1 18h & Jour J (Conciergerie) :
            </span>
            {airbnbTdbSummary.a_assigner.length > 0 && (
              <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 10px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700 }}>
                {airbnbTdbSummary.a_assigner.length} à assigner
              </span>
            )}
            {airbnbTdbSummary.sans_demarrage_2h.length > 0 && (
              <span style={{ backgroundColor: '#ffedd5', color: '#c2410c', padding: '3px 10px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700 }}>
                {airbnbTdbSummary.sans_demarrage_2h.length} sans démarrage (+2h)
              </span>
            )}
            {airbnbTdbSummary.ecarts_linge.length > 0 && (
              <span style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '3px 10px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 700 }}>
                {airbnbTdbSummary.ecarts_linge.length} écart{airbnbTdbSummary.ecarts_linge.length > 1 ? 's' : ''} linge
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTypeFilter('airbnb')}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              backgroundColor: '#037265',
              color: '#ffffff',
              border: 'none',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Gérer les turnovers Airbnb →
          </button>
        </div>
      )}

      {/* Content area */}
      {loading ? (
        <div className="loading-state"><div className="spinner" /></div>
      ) : (
        <>
          {typeFilter === 'airbnb' && canViewAirbnbTdb && (
            <div
              style={{
                marginBottom: '24px',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '20px',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Building2 size={20} color="#037265" />
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                      Airbnb J-1 18h & Jour J (Conciergerie)
                    </h2>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                    Remontées automatiques 18h (J+1) et suivi temps réel des turnovers Conciergerie.
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  {(
                    [
                      { id: 'today_and_j1', label: 'Jour J + Demain (18h)' },
                      { id: 'today', label: "Aujourd'hui" },
                      { id: 'tomorrow', label: 'Demain (J+1)' },
                      { id: 'custom', label: 'Date précise' },
                    ] as const
                  ).map((scope) => (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => setAirbnbDateScope(scope.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: airbnbDateScope === scope.id ? '1px solid #037265' : '1px solid #cbd5e1',
                        backgroundColor: airbnbDateScope === scope.id ? '#037265' : '#f8fafc',
                        color: airbnbDateScope === scope.id ? '#ffffff' : '#334155',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {scope.label}
                    </button>
                  ))}
                  {airbnbDateScope === 'custom' && (
                    <input
                      type="date"
                      value={airbnbCustomDate}
                      onChange={(e) => setAirbnbCustomDate(e.target.value)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fetchAirbnbTdb(true)}
                    disabled={airbnbLoading}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#334155',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: airbnbLoading ? 'wait' : 'pointer',
                    }}
                  >
                    <RefreshCw size={14} className={airbnbLoading ? 'spin' : ''} />
                    Actualiser
                  </button>
                  <Link
                    to="/airbnb/commandes"
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#ecfdf5',
                      color: '#037265',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Module Conciergerie →
                  </Link>
                </div>
              </div>

              {/* 6 TDB Bucket Filter Pills */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
                {(
                  [
                    { key: 'tous', label: 'Tous', count: airbnbTdbSummary.all.length, bg: '#f1f5f9', color: '#334155' },
                    { key: 'a_assigner', label: 'À assigner', count: airbnbTdbSummary.a_assigner.length, bg: '#fef3c7', color: '#b45309' },
                    { key: 'sans_demarrage_2h', label: 'Retard démarrage > 2h', count: airbnbTdbSummary.sans_demarrage_2h.length, bg: '#ffedd5', color: '#c2410c' },
                    { key: 'assignees', label: 'Assignées', count: airbnbTdbSummary.assignees.length, bg: '#dbeafe', color: '#1d4ed8' },
                    { key: 'en_cours', label: 'En cours', count: airbnbTdbSummary.en_cours.length, bg: '#e0e7ff', color: '#4338ca' },
                    { key: 'cloturees', label: 'Clôturées', count: airbnbTdbSummary.cloturees.length, bg: '#dcfce7', color: '#15803d' },
                    { key: 'ecarts_linge', label: 'Écarts linge', count: airbnbTdbSummary.ecarts_linge.length, bg: '#fee2e2', color: '#b91c1c' },
                  ] as const
                ).map((bucket) => {
                  const active = airbnbBucketFilter === bucket.key;
                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      onClick={() => setAirbnbBucketFilter(bucket.key)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: active ? '2px solid #037265' : '1px solid #e2e8f0',
                        backgroundColor: active ? '#037265' : bucket.bg,
                        color: active ? '#ffffff' : bucket.color,
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {bucket.label} ({bucket.count})
                    </button>
                  );
                })}
              </div>

              {airbnbLoading ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                  Chargement des interventions Airbnb...
                </div>
              ) : airbnbDisplayedItems.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                  Aucun turnover Airbnb Conciergerie dans cette catégorie pour la période sélectionnée.
                </div>
              ) : viewMode === 'list' ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table" style={{ width: '100%' }}>
                    <thead>
                      <tr>
                        <th>Réf & Date</th>
                        <th>Bien / Code</th>
                        <th>Quartier / Zone</th>
                        <th>Client</th>
                        <th>Heure & Créneau</th>
                        <th>Options / Linge</th>
                        <th>Intervenante(s)</th>
                        <th>Statut</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {airbnbDisplayedItems.map((cmd) => {
                        const statutInfo = AIRBNB_STATUT_BADGES[cmd.statut] || { label: cmd.statut, bg: '#f1f5f9', color: '#334155' };
                        const todayStr = formatLocalDateISO(new Date());
                        const isToday = cmd.date_prestation === todayStr;
                        const canAssignRow = canAssignAirbnb && !['cloturee', 'facturable', 'facturee', 'annulee'].includes(cmd.statut);
                        return (
                          <tr key={cmd.id}>
                            <td>
                              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '13px' }}>{cmd.numero}</div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                                <span style={{ fontSize: '12px', color: '#64748b' }}>{cmd.date_prestation}</span>
                                <span
                                  style={{
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: isToday ? '#dbeafe' : '#fef3c7',
                                    color: isToday ? '#1d4ed8' : '#b45309',
                                  }}
                                >
                                  {isToday ? 'Jour J' : 'J-1 / Demain'}
                                </span>
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, color: '#037265', fontSize: '13px' }}>{cmd.bien_code || '—'}</div>
                              {cmd.bien_nom && <div style={{ fontSize: '12px', color: '#475569' }}>{cmd.bien_nom}</div>}
                            </td>
                            <td>
                              <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: 500 }}>{cmd.bien_quartier || '—'}</div>
                              <div style={{ fontSize: '11.5px', color: '#64748b' }}>{cmd.bien_ville || ''}</div>
                            </td>
                            <td style={{ fontSize: '13px', color: '#0f172a', fontWeight: 500 }}>{cmd.client_name || '—'}</td>
                            <td>
                              <div style={{ fontWeight: 600, fontSize: '13px', color: '#0f172a' }}>{cmd.heure_prestation?.slice(0, 5) || '—'}</div>
                              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                                {cmd.creneau === 'matin' ? 'Matin' : 'Après-midi'}
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    backgroundColor: cmd.nature_linge === 'sans_linge' ? '#f1f5f9' : '#ecfdf5',
                                    color: cmd.nature_linge === 'sans_linge' ? '#475569' : '#047857',
                                  }}
                                >
                                  {AIRBNB_LINGE_LABELS[cmd.nature_linge] || cmd.nature_linge}
                                </span>
                                {(Number(cmd.prix_options || 0) > 0 || (cmd.options && cmd.options.length > 0)) && (
                                  <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#eff6ff', color: '#1d4ed8' }}>
                                    Options
                                  </span>
                                )}
                                {cmd.hors_delai_derogation && (
                                  <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#fff7ed', color: '#c2410c' }}>
                                    Hors délai
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ fontSize: '12.5px' }}>
                              {cmd.intervenante_name ? (
                                <div style={{ color: '#0f172a', fontWeight: 600 }}>
                                  {cmd.intervenante_name}
                                  {cmd.intervenante_2_name ? ` + ${cmd.intervenante_2_name}` : ''}
                                </div>
                              ) : (
                                <span style={{ color: '#b45309', fontWeight: 600 }}>Non assignée</span>
                              )}
                              {cmd.runner_name && (
                                <div style={{ fontSize: '11.5px', color: '#64748b' }}>Runner : {cmd.runner_name}</div>
                              )}
                            </td>
                            <td>
                              <span
                                style={{
                                  display: 'inline-block',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: '999px',
                                  backgroundColor: statutInfo.bg,
                                  color: statutInfo.color,
                                }}
                              >
                                {statutInfo.label}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', flexWrap: 'wrap' }}>
                                {canAssignRow && (
                                  <button
                                    type="button"
                                    onClick={() => openAssignAirbnbModal(cmd)}
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '7px',
                                      border: 'none',
                                      backgroundColor: '#037265',
                                      color: '#ffffff',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                    }}
                                  >
                                    <UserPlus size={13} />
                                    {cmd.intervenante ? 'Réassigner (IA)' : 'Assigner (IA)'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadFichePdf(cmd)}
                                  disabled={downloadingPdfId === cmd.id}
                                  title="Télécharger Fiche Mission PDF"
                                  style={{
                                    padding: '5px 9px',
                                    borderRadius: '7px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: '#334155',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: downloadingPdfId === cmd.id ? 'wait' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <Download size={13} />
                                  Fiche PDF
                                </button>
                                <Link
                                  to={`/airbnb/commandes/${cmd.id}`}
                                  style={{
                                    padding: '5px 9px',
                                    borderRadius: '7px',
                                    border: '1px solid #037265',
                                    backgroundColor: '#f0fdf4',
                                    color: '#037265',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  Ouvrir dossier
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '14px' }}>
                  {airbnbDisplayedItems.map((cmd) => {
                    const statutInfo = AIRBNB_STATUT_BADGES[cmd.statut] || { label: cmd.statut, bg: '#f1f5f9', color: '#334155' };
                    const canAssignRow = canAssignAirbnb && !['cloturee', 'facturable', 'facturee', 'annulee'].includes(cmd.statut);
                    return (
                      <div
                        key={cmd.id}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '14px',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '14px', color: '#037265' }}>
                              {cmd.bien_code || cmd.numero} {cmd.bien_nom ? `— ${cmd.bien_nom}` : ''}
                            </div>
                            <div style={{ fontSize: '12px', color: '#64748b' }}>
                              {cmd.numero} · {cmd.client_name || 'Client'}
                            </div>
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', backgroundColor: statutInfo.bg, color: statutInfo.color }}>
                            {statutInfo.label}
                          </span>
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <div><strong>Date & Heure :</strong> {cmd.date_prestation} à {cmd.heure_prestation?.slice(0, 5)} ({cmd.creneau === 'matin' ? 'Matin' : 'Après-midi'})</div>
                          <div><strong>Zone :</strong> {cmd.bien_quartier || '—'} {cmd.bien_ville ? `(${cmd.bien_ville})` : ''}</div>
                          <div><strong>Intervenante(s) :</strong> {cmd.intervenante_name ? `${cmd.intervenante_name}${cmd.intervenante_2_name ? ` + ${cmd.intervenante_2_name}` : ''}` : 'Non assignée'}</div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#ecfdf5', color: '#047857' }}>
                            {AIRBNB_LINGE_LABELS[cmd.nature_linge] || cmd.nature_linge}
                          </span>
                          {(Number(cmd.prix_options || 0) > 0 || (cmd.options && cmd.options.length > 0)) && (
                            <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#eff6ff', color: '#1d4ed8' }}>
                              Options
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                          {canAssignRow && (
                            <button
                              type="button"
                              onClick={() => openAssignAirbnbModal(cmd)}
                              style={{ padding: '6px 10px', borderRadius: '7px', border: 'none', backgroundColor: '#037265', color: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              {cmd.intervenante ? 'Réassigner (IA)' : 'Assigner (IA)'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadFichePdf(cmd)}
                            disabled={downloadingPdfId === cmd.id}
                            style={{ padding: '6px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#fff', color: '#334155', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Fiche PDF
                          </button>
                          <Link
                            to={`/airbnb/commandes/${cmd.id}`}
                            style={{ padding: '6px 10px', borderRadius: '7px', border: '1px solid #037265', backgroundColor: '#f0fdf4', color: '#037265', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
                          >
                            Ouvrir dossier
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {viewMode === 'list' ? (
            <>
              <div
                className={`table-wrapper dashboard-table-wrapper sticky-table-wrap ${filtered.length >= 8 ? 'enable-table-scroll' : 'disable-table-scroll'}`}
                ref={dashboardTableWrapRef}
              >
              <table className="data-table dashboard-table">
                <thead>
                  <tr>
                    <th style={{ width: '48px', minWidth: '48px', textAlign: 'center' }}></th>
                    <th style={{ minWidth: '140px' }} title="Commercial">Com</th>
                    <th style={{ minWidth: '140px' }} title="Chargée d'opération">Chargée Opé</th>
                    <th style={{ minWidth: '130px' }}>Date d'interv.</th>
                    <th style={{ minWidth: '290px' }}>Statut besoin</th>
                    <th style={{ minWidth: '180px' }}>Nom du client</th>
                    <th style={{ minWidth: '180px' }}>Quartier / Ville</th>
                    <th style={{ minWidth: '210px' }}>Type de service</th>
                    <th style={{ minWidth: '80px', textAlign: 'center' }}>Seg.</th>
                    <th style={{ minWidth: '100px', textAlign: 'center' }}>Nb d'heures</th>
                    <th style={{ minWidth: '130px' }}>Profils envoyés</th>
                    <th style={{ minWidth: '130px' }}>Option sup.</th>
                    <th style={{ minWidth: '90px', textAlign: 'center' }}>Promo</th>
                    <th style={{ minWidth: '80px', textAlign: 'center' }}>CAO</th>
                    <th style={{ minWidth: '160px' }}>Tarif total</th>
                    <th style={{ minWidth: '180px' }}>Statut paie.</th>
                    <th style={{ width: '50px', minWidth: '50px', textAlign: 'center' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => (
                    <tr key={d.id} className={getRowClass(d)}>
                      <td className="relative" style={{ width: '48px', minWidth: '48px', textAlign: 'center', zIndex: activeMenu === d.id ? 99999 : 'auto' }}>
                        <button
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeMenu === d.id) {
                              setActiveMenu(null);
                              setCogMenuCoords(null);
                            } else {
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              const spaceBelow = window.innerHeight - rect.bottom;
                              const spaceAbove = rect.top;
                              const openUp = spaceBelow < 280 && spaceAbove > spaceBelow;
                              const maxHeight = openUp ? Math.max(160, spaceAbove - 16) : Math.max(160, spaceBelow - 16);
                              const safeLeft = Math.max(10, Math.min(rect.left, window.innerWidth - 240));
                              setCogMenuCoords({
                                openUp,
                                top: openUp ? undefined : Math.max(10, rect.bottom + 4),
                                bottom: openUp ? Math.max(10, window.innerHeight - rect.top + 4) : undefined,
                                left: safeLeft,
                                maxHeight,
                              });
                              setActiveMenu(d.id);
                              setActiveMoreMenu(null);
                              setMoreMenuCoords(null);
                            }
                          }}
                          aria-label="Actions"
                        >
                          <Settings size={14} />
                        </button>

                        {activeMenu === d.id && cogMenuCoords && (
                          <>
                            <div
                              style={{ position: 'fixed', inset: 0, zIndex: 99998 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenu(null);
                                setCogMenuCoords(null);
                              }}
                            />
                            <div
                              className="action-menu shadow-xl border-0"
                              style={{
                                position: 'fixed',
                                top: cogMenuCoords.openUp ? 'auto' : `${cogMenuCoords.top}px`,
                                bottom: cogMenuCoords.openUp ? `${cogMenuCoords.bottom}px` : 'auto',
                                left: `${cogMenuCoords.left}px`,
                                right: 'auto',
                                margin: 0,
                                minWidth: '220px',
                                maxHeight: cogMenuCoords.maxHeight ? `${cogMenuCoords.maxHeight}px` : 'calc(100vh - 40px)',
                                overflowY: 'auto',
                                zIndex: 99999,
                                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22), 0 4px 12px rgba(0, 0, 0, 0.1)',
                                background: '#ffffff',
                                borderRadius: '12px',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande')) && (
                                <button className="menu-item" onClick={() => { openDetail(d); setActiveMenu(null); setCogMenuCoords(null); }}>
                                  <Edit2 size={14} /> Éditer le besoin
                                </button>
                              )}

                              {hasPermissionWithContext(user, 'confirmation_avant_operation', d) && (
                                <button
                                  className="menu-item w-full"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openCAOModal(d);
                                    setActiveMenu(null);
                                    setCogMenuCoords(null);
                                  }}
                                >
                                  <CheckCircle size={14} className={d.cao ? 'text-green-500' : ''} /> {d.cao ? 'Confirmation avant opération' : 'Confirmation avant opération'}
                                </button>
                              )}

                              {hasPermission(user, 'consulter_compte_client_dashboard') && (
                                <Link
                                  to={d.client ? `/clients/${encodeId(d.client)}` : '#'}
                                  className="menu-item"
                                  onClick={() => { setActiveMenu(null); setCogMenuCoords(null); }}
                                  style={{ textDecoration: 'none', color: 'inherit', display: 'flex' }}
                                >
                                  <UserCheck size={14} /> Compte Client
                                </Link>
                              )}
                            </div>
                          </>
                        )}
                      </td>
                      <td style={{ minWidth: '140px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '28px' }}>
                          <span
                            style={{
                              fontWeight: 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              color: '#1e293b'
                            }}
                            title={d.commercial_name || d.assigned_to_name || '—'}
                          >
                            {d.commercial_name || d.assigned_to_name || '—'}
                          </span>
                          {Boolean(d.note_commercial && d.note_commercial.trim()) && (() => {
                            const isUnread = isNoteUnread(d.id, 'commercial', d.note_commercial);
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markNoteAsRead(d.id, 'commercial', d.note_commercial);
                                  setShowNoteModal({ demandeId: d.id, type: 'commercial', note: '' });
                                }}
                                title={`Note commerciale :\n${d.note_commercial}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  backgroundColor: isUnread ? '#fffbeb' : '#f8fafc',
                                  color: isUnread ? '#b45309' : '#64748b',
                                  border: isUnread ? '1px solid #fde68a' : '1px solid #e2e8f0',
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                  boxShadow: isUnread ? '0 1px 2px rgba(245, 158, 11, 0.15)' : 'none',
                                  transition: 'all 0.15s ease',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.transform = 'translateY(-1px)';
                                  e.currentTarget.style.boxShadow = isUnread ? '0 4px 6px -1px rgba(245, 158, 11, 0.25)' : '0 2px 4px rgba(0,0,0,0.05)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = isUnread ? '0 1px 2px rgba(245, 158, 11, 0.15)' : 'none';
                                }}
                              >
                                {isUnread && (
                                  <span style={{ position: 'relative', display: 'flex', width: '7px', height: '7px', flexShrink: 0 }}>
                                    <span className="animate-ping" style={{ position: 'absolute', display: 'inline-flex', width: '100%', height: '100%', borderRadius: '9999px', backgroundColor: '#f59e0b', opacity: 0.75 }} />
                                    <span style={{ position: 'relative', display: 'inline-flex', width: '7px', height: '7px', borderRadius: '9999px', backgroundColor: '#d97706' }} />
                                  </span>
                                )}
                                <MessageSquare size={12} color={isUnread ? '#d97706' : '#64748b'} />
                                <span>Note</span>
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                      <td style={{ minWidth: '140px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '28px' }}>
                          <span
                            style={{
                              fontWeight: 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              color: '#1e293b'
                            }}
                            title={d.assigned_to_operations_name || '—'}
                          >
                            {d.assigned_to_operations_name || '—'}
                          </span>
                          {Boolean(d.note_operationnel && d.note_operationnel.trim()) && (() => {
                            const isUnread = isNoteUnread(d.id, 'operationnel', d.note_operationnel);
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markNoteAsRead(d.id, 'operationnel', d.note_operationnel);
                                  setShowNoteModal({ demandeId: d.id, type: 'operationnel', note: '' });
                                }}
                                title={`Note opérationnelle :\n${d.note_operationnel}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  backgroundColor: isUnread ? '#f0f9ff' : '#f8fafc',
                                  color: isUnread ? '#0369a1' : '#64748b',
                                  border: isUnread ? '1px solid #bae6fd' : '1px solid #e2e8f0',
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                  boxShadow: isUnread ? '0 1px 2px rgba(2, 132, 199, 0.15)' : 'none',
                                  transition: 'all 0.15s ease',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.transform = 'translateY(-1px)';
                                  e.currentTarget.style.boxShadow = isUnread ? '0 4px 6px -1px rgba(2, 132, 199, 0.25)' : '0 2px 4px rgba(0,0,0,0.05)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = isUnread ? '0 1px 2px rgba(2, 132, 199, 0.15)' : 'none';
                                }}
                              >
                                {isUnread && (
                                  <span style={{ position: 'relative', display: 'flex', width: '7px', height: '7px', flexShrink: 0 }}>
                                    <span className="animate-ping" style={{ position: 'absolute', display: 'inline-flex', width: '100%', height: '100%', borderRadius: '9999px', backgroundColor: '#38bdf8', opacity: 0.75 }} />
                                    <span style={{ position: 'relative', display: 'inline-flex', width: '7px', height: '7px', borderRadius: '9999px', backgroundColor: '#0284c7' }} />
                                  </span>
                                )}
                                <MessageSquare size={12} color={isUnread ? '#0284c7' : '#64748b'} />
                                <span>Note</span>
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                      <td>
                        {(() => {
                          const sd = getDemandeStartDate(d);
                          const dateStr = sd ? new Date(sd).toLocaleDateString('fr-FR') : '—';
                          const timeStr = getDemandeStartTime(d);
                          if (!sd) return '—';
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
                              <span style={{ fontWeight: 500 }}>{dateStr}</span>
                              {timeStr && (
                                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                                  {timeStr}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td style={{ minWidth: '290px', whiteSpace: 'normal' }}>
                        {renderStatusBadge(d.statut, d.cao)}
                        {d.statut === 'pres_a_confirmer' && (
                          <div style={{
                            marginTop: '8px',
                            padding: '10px 12px',
                            backgroundColor: '#fffbeb',
                            border: '1px solid #f59e0b',
                            borderRadius: '8px',
                            fontSize: '12px',
                            color: '#92400e',
                            width: '100%',
                            maxWidth: '280px',
                            whiteSpace: 'normal',
                            boxSizing: 'border-box',
                            boxShadow: '0 2px 5px rgba(245,158,11,0.15)'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginBottom: '8px', fontWeight: 600, lineHeight: 1.35, whiteSpace: 'normal' }}>
                              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
                              <span style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                Veuillez vérifier si la prestation est réellement terminée.
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmTermineeModal(d);
                                }}
                                style={{
                                  padding: '5px 10px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  backgroundColor: '#059669',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '5px',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                ✓ Oui, confirmer
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOvertimeHours(1);
                                  setOvertimeMotif('');
                                  setOvertimeModal(d);
                                }}
                                style={{
                                  padding: '5px 10px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  backgroundColor: '#7c3aed',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '5px',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Prolonger la prestation avec des heures supplémentaires (désactive l'alerte)"
                              >
                                <Clock size={12} />
                                + Heure sup.
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetail(d);
                                }}
                                style={{
                                  padding: '5px 10px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  backgroundColor: '#ffffff',
                                  color: '#b45309',
                                  border: '1px solid #f59e0b',
                                  borderRadius: '5px',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                Non, modifier
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="client-link-group">
                          {d.client ? (
                            <Link to={`/clients/${encodeId(d.client)}`} className="client-link">
                              {d.client_name || d.formulaire_data?.nom || '—'}
                            </Link>
                          ) : (
                            <span>{d.client_name || d.formulaire_data?.nom || '—'}</span>
                          )}
                          {(d.client_name || d.formulaire_data?.nom) && (
                            <span className="client-demandes-count">
                              x{clientDemandeCounts[getClientKey(d)] || 1}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {[d.formulaire_data?.quartier || d.client_neighborhood, d.formulaire_data?.ville || d.client_city].filter(Boolean).join(', ') || d.neighborhood_city || '—'}
                      </td>
                      <td>
                        {d.service}
                        {d.parent_demande && d.formulaire_data?.subscription_month && (
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#0f5f5b', fontWeight: 600 }}>
                            Abonnement (Mois {d.formulaire_data.subscription_month})
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${d.segment === 'particulier' ? 'badge-spp' : 'badge-spe'}`}>
                          {d.segment === 'particulier' ? 'SPP' : 'SPE'}
                        </span>
                      </td>
                      <td>{d.nb_heures || d.formulaire_data?.duree || d.formulaire_data?.nb_heures || '—'}</td>
                      <td>
                        {(d.profils_envoyes?.length ?? 0) > 0 ? (
                          <div className="avatar-group">
                            {d.profils_envoyes?.map(p => (
                              <Link key={p.id} to={`/profils/${encodeId(p.id)}`} className="avatar-sm" title={p.full_name}>
                                {`${p.first_name?.[0] || ''}${p.last_name?.[0] || ''}`.toUpperCase()}
                              </Link>
                            ))}
                          </div>
                        ) : '—'}
                      </td>
                      <td>
                        {d.service.toLowerCase().includes('bureaux') ? (
                          d.avec_produit ? 'Avec produits' : 'Sans produits'
                        ) : d.avec_produit ? (
                          <span className="text-sm">Oui ({d.tarif_produit} MAD)</span>
                        ) : 'Non'}
                      </td>
                      <td>
                        {d.promo_code ? (
                          <span className="badge badge-green" title={d.promo_code_name}>
                            Oui ({d.promo_code_code})
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Non</span>
                        )}
                      </td>
                      <td>
                        {d.cao === true ? (
                          <span className="badge badge-green">Oui</span>
                        ) : d.cao === 'reporte' ? (
                          <span className="badge badge-orange">Reporté</span>
                        ) : (
                          <span className="badge badge-red animate-pulse">Non</span>
                        )}
                      </td>
                      <td>
                        <div className="price-info">
                          {(() => {
                            const subInfo = getSubInfo(d);
                            if (subInfo) {
                              if (subInfo.rank === 1) {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: '1.2' }}>
                                    <p className="price-main" style={{ margin: 0 }}>
                                      {(subInfo.parentMontant || Number(d.prix) || 0).toLocaleString('fr-FR')} MAD
                                    </p>
                                    <span style={{ fontSize: '0.8rem', color: '#0f5f5b', fontWeight: 600 }}>Abonnement</span>
                                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{subInfo.rank}/{subInfo.total}</span>
                                  </div>
                                );
                              } else {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', lineHeight: '1.2' }}>
                                    <span style={{ fontSize: '0.85rem', color: '#0f5f5b', fontWeight: 600 }}>Abonnement</span>
                                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{subInfo.rank}/{subInfo.total}</span>
                                  </div>
                                );
                              }
                            }
                            const isCancelledOrFree = d.statut_paiement === 'intervention_gratuite' || 
                              d.statut_paiement === 'facturation_annulee' || 
                              d.formulaire_data?.facturation?.facturation_annulee;
                            const verse = Number(d.avance_paiement ?? d.formulaire_data?.facturation?.montant_verse ?? 0);
                            const totalAmount = Number(d.prix || 0);
                            const calcReste = d.formulaire_data?.montant_especes ?? 
                              (d.reste_a_payer !== undefined ? Number(d.reste_a_payer) : Math.max(0, totalAmount - verse));
                            const resteAPayer = isCancelledOrFree ? 0 : Number(calcReste || 0);

                            return (
                              <>
                                <p className="price-main">{typeof d.prix === 'number' ? d.prix.toLocaleString('fr-FR') : (d.prix || '0')} MAD</p>
                                <p className="price-sub">{d.is_devis ? 'Prix/devis' : 'Prix/réservation'}</p>
                                {resteAPayer > 0 && (
                                  <p style={{ color: '#EF4444', fontSize: '11px', fontWeight: 600, fontStyle: 'italic', margin: 0, marginTop: '2px', lineHeight: '1.2', whiteSpace: 'nowrap' }}>
                                    {(d.mode_paiement || d.formulaire_data?.facturation?.mode_paiement || d.formulaire_data?.mode_paiement) === 'virement_especes'
                                      ? `Reste à payer FDM – Espèces : ${resteAPayer % 1 === 0 ? resteAPayer : resteAPayer.toFixed(2)} DH`
                                      : `Reste à payer : ${resteAPayer % 1 === 0 ? resteAPayer : resteAPayer.toFixed(2)} DH`}
                                  </p>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </td>
                      <td style={{ minWidth: '180px' }}>
                        {renderPaymentStatus(d)}
                      </td>
                      <td className="relative" style={{ width: '50px', minWidth: '50px', textAlign: 'center', zIndex: activeMoreMenu === d.id ? 99999 : 'auto' }}>
                        <button
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeMoreMenu === d.id) {
                              setActiveMoreMenu(null);
                              setMoreMenuCoords(null);
                            } else {
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              const spaceBelow = window.innerHeight - rect.bottom;
                              const spaceAbove = rect.top;
                              const openUp = spaceBelow < 320 && spaceAbove > spaceBelow;
                              const maxHeight = openUp ? Math.max(180, spaceAbove - 16) : Math.max(180, spaceBelow - 16);
                              const safeRight = Math.max(10, Math.min(window.innerWidth - rect.right, window.innerWidth - 240));
                              setMoreMenuCoords({
                                openUp,
                                top: openUp ? undefined : Math.max(10, rect.bottom + 4),
                                bottom: openUp ? Math.max(10, window.innerHeight - rect.top + 4) : undefined,
                                right: safeRight,
                                maxHeight,
                              });
                              setActiveMoreMenu(d.id);
                              setActiveMenu(null);
                              setCogMenuCoords(null);
                            }
                          }}
                        >
                          <MoreVertical size={18} />
                        </button>

                        {activeMoreMenu === d.id && moreMenuCoords && (
                          <>
                            <div
                              style={{ position: 'fixed', inset: 0, zIndex: 99998 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMoreMenu(null);
                                setMoreMenuCoords(null);
                              }}
                            />
                            <div
                              className="action-menu shadow-xl border-0"
                              style={{
                                position: 'fixed',
                                top: moreMenuCoords.openUp ? 'auto' : `${moreMenuCoords.top}px`,
                                bottom: moreMenuCoords.openUp ? `${moreMenuCoords.bottom}px` : 'auto',
                                right: `${moreMenuCoords.right}px`,
                                left: 'auto',
                                margin: 0,
                                minWidth: '220px',
                                maxHeight: moreMenuCoords.maxHeight ? `${moreMenuCoords.maxHeight}px` : 'calc(100vh - 40px)',
                                overflowY: 'auto',
                                zIndex: 99999,
                                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22), 0 4px 12px rgba(0, 0, 0, 0.1)',
                                background: '#ffffff',
                                borderRadius: '12px',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande')) && (
                                <button className="menu-item" style={{ color: '#334155' }} onClick={() => { openDetail(d); setActiveMoreMenu(null); setMoreMenuCoords(null); }}>
                                  <Pencil size={16} /> Éditer le besoin
                                </button>
                              )}

                              {hasPermissionWithContext(user, 'confirmation_avant_operation', d) && (
                                <button 
                                  className="menu-item" 
                                  style={{ color: '#0d9488' }} 
                                  onClick={(e) => { 
                                    e.stopPropagation(); 
                                    openCAOModal(d); 
                                    setActiveMoreMenu(null); 
                                    setMoreMenuCoords(null); 
                                  }}
                                >
                                  <CheckCircle size={16} className={d.cao ? 'text-green-500' : ''} /> Confirmation avant opération (CAO)
                                </button>
                              )}

                              {hasPermission(user, 'note_commerciale_dashboard') && (
                                <button className="menu-item" style={{ color: '#0d9488' }} onClick={() => {
                                  markNoteAsRead(d.id, 'commercial', d.note_commercial);
                                  setShowNoteModal({ demandeId: d.id, type: 'commercial', note: '' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <MessageSquare size={16} /> Note commerciale
                                </button>
                              )}
                              {hasPermission(user, 'note_operationnelle_dashboard') && (
                                <button className="menu-item" style={{ color: '#0d9488' }} onClick={() => {
                                  markNoteAsRead(d.id, 'operationnel', d.note_operationnel);
                                  setShowNoteModal({ demandeId: d.id, type: 'operationnel', note: '' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <MessageSquare size={16} /> Note opérationnelle
                                </button>
                              )}

                              {hasPermission(user, 'assigner_charge_operation') && (
                                <button className="menu-item" style={{ color: '#0f766e' }} onClick={() => {
                                  setShowOpsAssignmentModal(d.id);
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <UserPlus size={16} /> Affecter chargée d'opération
                                </button>
                              )}

                              {checkPermission(user, 'affecter_commercial').allowed && (
                                <button className="menu-item" style={{ color: '#7c3aed' }} onClick={() => {
                                  setShowAssignmentModal(d.id);
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <UserPlus size={16} /> Affecter commercial
                                </button>
                              )}

                              {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande') || hasPermissionWithContext(user, 'confirmation_avant_operation', d) || hasPermission(user, 'note_commerciale_dashboard') || hasPermission(user, 'note_operationnelle_dashboard') || hasPermission(user, 'assigner_charge_operation') || checkPermission(user, 'affecter_commercial').allowed) && <div className="menu-divider" />}


                              {hasPermissionWithContext(user, 'annulation_demande', d) && (
                                <button className="menu-item" style={{ color: '#ef4444' }} onClick={() => {
                                  setAnnulationReason('');
                                  const isSubscription = d.frequency === 'abonnement' || !!d.parent_demande;
                                  setShowAnnulationModal({ demandeId: d.id, isSubscription });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <XCircle size={16} /> Rejeté / Annulé
                                </button>
                              )}

                              {hasPermission(user, 'facturation_annulee') && (
                                <button className="menu-item" style={{ color: '#f97316' }} onClick={() => {
                                  const parts = (d.formulaire_data?.facturation?.parts_repartition || d.formulaire_data?.parts_repartition || []) as any[];
                                  const totalParts = parts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);
                                  setFacturationAnnuleeReason('');
                                  setFacturationAnnuleeProfilPaye(totalParts > 0);
                                  setShowFacturationAnnuleeModal({ demandeId: d.id, type: 'facturation_annulee' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <XCircle size={16} /> Facturation annulée
                                </button>
                              )}

                              {hasPermission(user, 'supprimer_demande_dashboard') && (
                                <button className="menu-item" style={{ color: '#ef4444' }} onClick={async () => {
                                  if (confirm('Êtes-vous sûr de vouloir supprimer définitivement cette demande ?')) {
                                    try {
                                      await deleteDemande(d.id);
                                      addToast('Demande supprimée avec succès', 'success');
                                      fetchData();
                                      setActiveMoreMenu(null);
                                      setMoreMenuCoords(null);
                                    } catch (err) {
                                      addToast('Erreur lors de la suppression', 'error');
                                    }
                                  }
                                }}>
                                  <Trash2 size={16} /> Supprimer
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <StickyHorizontalScrollbar targetRef={dashboardTableWrapRef} dependencies={[filtered]} />
          </>
        ) : (
            <div className="demandes-grid">
              {filtered.map((d) => (
                <div key={d.id} className={`demande-card-detail ${getRowClass(d)}`}>
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <h3 className="client-name" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--text-main)', lineHeight: '1.2' }}>
                        <span className="client-link-group">
                          {d.client ? (
                            <Link to={`/clients/${encodeId(d.client)}`} className="client-link">
                              {d.client_name || d.formulaire_data?.nom || '—'}
                            </Link>
                          ) : (
                            <span>{d.client_name || d.formulaire_data?.nom || '—'}</span>
                          )}
                          {(d.client_name || d.formulaire_data?.nom) && (
                            <span className="client-demandes-count">
                              x{clientDemandeCounts[getClientKey(d)] || 1}
                            </span>
                          )}
                        </span>
                      </h3>
                      <div className="text-muted text-xs font-semibold mt-1">
                        # {d.id} · {d.service}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span className={`badge ${d.segment === 'particulier' ? 'badge-spp' : 'badge-spe'}`}>
                        {d.segment === 'particulier' ? 'SPP' : 'SPE'}
                      </span>
                      {d.identification_statut === 'nouvelle' && <span className="badge badge-green" style={{ fontSize: '10px' }}>Nouvelle</span>}
                      {d.identification_statut === 'existant_valide' && <span className="badge badge-teal" style={{ fontSize: '10px' }}>Existant</span>}
                      {d.identification_statut === 'verification_requise' && <span className="badge badge-orange" style={{ fontSize: '10px' }}>Vérif.</span>}
                      <div className="relative" style={{ zIndex: activeMoreMenu === d.id ? 99999 : 'auto' }}>
                        <button
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeMoreMenu === d.id) {
                              setActiveMoreMenu(null);
                              setMoreMenuCoords(null);
                            } else {
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              const spaceBelow = window.innerHeight - rect.bottom;
                              const spaceAbove = rect.top;
                              const openUp = spaceBelow < 340 && spaceAbove > spaceBelow;
                              const maxHeight = openUp ? Math.max(160, spaceAbove - 16) : Math.max(160, spaceBelow - 16);
                              setMoreMenuCoords({
                                openUp,
                                top: openUp ? undefined : Math.max(10, rect.bottom + 4),
                                bottom: openUp ? Math.max(10, window.innerHeight - rect.top + 4) : undefined,
                                right: Math.max(10, window.innerWidth - rect.right),
                                maxHeight,
                              });
                              setActiveMoreMenu(d.id);
                              setActiveMenu(null);
                              setCogMenuCoords(null);
                            }
                          }}
                        >
                          <MoreVertical size={18} />
                        </button>

                        {activeMoreMenu === d.id && moreMenuCoords && (
                          <>
                            <div
                              style={{ position: 'fixed', inset: 0, zIndex: 99998 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMoreMenu(null);
                                setMoreMenuCoords(null);
                              }}
                            />
                            <div
                              className="action-menu shadow-xl border-0"
                              style={{
                                position: 'fixed',
                                top: moreMenuCoords.openUp ? 'auto' : `${moreMenuCoords.top}px`,
                                bottom: moreMenuCoords.openUp ? `${moreMenuCoords.bottom}px` : 'auto',
                                right: `${moreMenuCoords.right}px`,
                                left: 'auto',
                                margin: 0,
                                minWidth: '220px',
                                maxHeight: moreMenuCoords.maxHeight ? `${moreMenuCoords.maxHeight}px` : 'calc(100vh - 40px)',
                                overflowY: 'auto',
                                zIndex: 99999,
                                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22), 0 4px 12px rgba(0, 0, 0, 0.1)',
                                background: '#ffffff',
                                borderRadius: '12px',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande')) && (
                                <button className="menu-item" style={{ color: '#334155' }} onClick={() => { openDetail(d); setActiveMoreMenu(null); setMoreMenuCoords(null); }}>
                                  <Pencil size={16} /> Éditer le besoin
                                </button>
                              )}

                              {hasPermissionWithContext(user, 'confirmation_avant_operation', d) && (
                                <button 
                                  className="menu-item" 
                                  style={{ color: '#0d9488' }} 
                                  onClick={(e) => { 
                                    e.stopPropagation(); 
                                    openCAOModal(d); 
                                    setActiveMoreMenu(null); 
                                    setMoreMenuCoords(null); 
                                  }}
                                >
                                  <CheckCircle size={16} className={d.cao ? 'text-green-500' : ''} /> Confirmation avant opération (CAO)
                                </button>
                              )}

                              {hasPermission(user, 'note_commerciale_dashboard') && (
                                <button className="menu-item" style={{ color: '#0d9488' }} onClick={() => {
                                  markNoteAsRead(d.id, 'commercial', d.note_commercial);
                                  setShowNoteModal({ demandeId: d.id, type: 'commercial', note: '' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <MessageSquare size={16} /> Note commerciale
                                </button>
                              )}
                              {hasPermission(user, 'note_operationnelle_dashboard') && (
                                <button className="menu-item" style={{ color: '#0d9488' }} onClick={() => {
                                  markNoteAsRead(d.id, 'operationnel', d.note_operationnel);
                                  setShowNoteModal({ demandeId: d.id, type: 'operationnel', note: '' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <MessageSquare size={16} /> Note opérationnelle
                                </button>
                              )}

                              {hasPermission(user, 'assigner_charge_operation') && (
                                <button className="menu-item" style={{ color: '#0f766e' }} onClick={() => {
                                  setShowOpsAssignmentModal(d.id);
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <UserPlus size={16} /> Affecter chargée d'opération
                                </button>
                              )}

                              {checkPermission(user, 'affecter_commercial').allowed && (
                                <button className="menu-item" style={{ color: '#7c3aed' }} onClick={() => {
                                  setShowAssignmentModal(d.id);
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <UserPlus size={16} /> Affecter commercial
                                </button>
                              )}

                              {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande') || hasPermissionWithContext(user, 'confirmation_avant_operation', d) || hasPermission(user, 'note_commerciale_dashboard') || hasPermission(user, 'note_operationnelle_dashboard') || hasPermission(user, 'assigner_charge_operation') || checkPermission(user, 'affecter_commercial').allowed) && <div className="menu-divider" />}


                              {hasPermissionWithContext(user, 'annulation_demande', d) && (
                                <button className="menu-item" style={{ color: '#ef4444' }} onClick={() => {
                                  setAnnulationReason('');
                                  const isSubscription = d.frequency === 'abonnement' || !!d.parent_demande;
                                  setShowAnnulationModal({ demandeId: d.id, isSubscription });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <XCircle size={16} /> Rejeté / Annulé
                                </button>
                              )}

                              {hasPermission(user, 'facturation_annulee') && (
                                <button className="menu-item" style={{ color: '#f97316' }} onClick={() => {
                                  const parts = (d.formulaire_data?.facturation?.parts_repartition || d.formulaire_data?.parts_repartition || []) as any[];
                                  const totalParts = parts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);
                                  setFacturationAnnuleeReason('');
                                  setFacturationAnnuleeProfilPaye(totalParts > 0);
                                  setShowFacturationAnnuleeModal({ demandeId: d.id, type: 'facturation_annulee' });
                                  setActiveMoreMenu(null);
                                  setMoreMenuCoords(null);
                                }}>
                                  <XCircle size={16} /> Facturation annulée
                                </button>
                              )}

                              {hasPermission(user, 'supprimer_demande_dashboard') && (
                                <button className="menu-item" style={{ color: '#ef4444' }} onClick={async () => {
                                  if (confirm('Êtes-vous sûr de vouloir supprimer définitivement cette demande ?')) {
                                    try {
                                      await deleteDemande(d.id);
                                      addToast('Demande supprimée avec succès', 'success');
                                      fetchData();
                                      setActiveMoreMenu(null);
                                      setMoreMenuCoords(null);
                                    } catch (err) {
                                      addToast('Erreur lors de la suppression', 'error');
                                    }
                                  }
                                }}>
                                  <Trash2 size={16} /> Supprimer
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', fontSize: '0.875rem', margin: '12px 0' }}>
                    <div>
                      <span className="text-muted" style={{ marginRight: '4px' }}>Date :</span>
                      <span style={{ fontWeight: '500' }}>
                        {(() => {
                          const sd = getDemandeStartDate(d);
                          const dateStr = sd ? new Date(sd).toLocaleDateString('fr-FR') : '—';
                          const timeStr = getDemandeStartTime(d);
                          if (!sd) return '—';
                          return timeStr ? `${dateStr} (${timeStr})` : dateStr;
                        })()}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted" style={{ marginRight: '4px' }}>Heures :</span>
                      <span style={{ fontWeight: '500' }}>
                        {d.nb_heures || d.formulaire_data?.duree || d.formulaire_data?.nb_heures || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted" style={{ marginRight: '4px' }}>Lieu :</span>
                      <span className="truncate" style={{ fontWeight: '500' }} title={d.neighborhood_city}>
                        {d.neighborhood_city || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted" style={{ marginRight: '4px' }}>Tarif :</span>
                      <span className="fw-bold">
                        {(() => {
                          const subInfo = getSubInfo(d);
                          if (subInfo) {
                            if (subInfo.rank === 1) {
                              const amount = (subInfo.parentMontant || Number(d.prix) || 0).toLocaleString('fr-FR');
                              return `${amount} MAD — Abonnement ${subInfo.rank}/${subInfo.total}`;
                            } else {
                              return `Abonnement ${subInfo.rank}/${subInfo.total}`;
                            }
                          }
                          const basePrice = typeof d.prix === 'number' && d.prix > 0 ? `${d.prix.toLocaleString('fr-FR')} MAD` : (d.prix && d.prix !== '0' ? `${d.prix} MAD` : '—');
                          const verse = Number(d.avance_paiement ?? d.formulaire_data?.facturation?.montant_verse ?? 0);
                          const totalAmount = Number(d.prix || 0);
                          const calcReste = d.formulaire_data?.montant_especes ?? 
                            (d.reste_a_payer !== undefined ? Number(d.reste_a_payer) : Math.max(0, totalAmount - verse));
                          const resteAPayer = Number(calcReste || 0);
                          return (
                            <span>
                              {basePrice}
                              {resteAPayer > 0 && (
                                <span style={{ color: '#EF4444', fontSize: '11px', fontWeight: 600, fontStyle: 'italic', display: 'block' }}>
                                  {(d.mode_paiement || d.formulaire_data?.facturation?.mode_paiement || d.formulaire_data?.mode_paiement) === 'virement_especes'
                                    ? `Reste à payer FDM – Espèces : ${resteAPayer % 1 === 0 ? resteAPayer : resteAPayer.toFixed(2)} DH`
                                    : `Reste à payer : ${resteAPayer % 1 === 0 ? resteAPayer : resteAPayer.toFixed(2)} DH`}
                                </span>
                              )}
                            </span>
                          );
                        })()}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2 mb-3 items-center flex-wrap">
                    {(d.avec_produit || d.formulaire_data?.produits) && (
                      <span className="badge badge-teal" style={{ padding: '4px 10px', borderRadius: '8px' }}>
                        Produits
                      </span>
                    )}
                    {renderStatusBadge(d.statut, d.cao)}
                  </div>

                  {d.statut === 'pres_a_confirmer' && (
                    <div style={{
                      marginBottom: '12px',
                      padding: '10px 12px',
                      backgroundColor: '#fffbeb',
                      border: '1px solid #f59e0b',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#92400e',
                      whiteSpace: 'normal',
                      boxSizing: 'border-box',
                      boxShadow: '0 2px 5px rgba(245,158,11,0.15)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginBottom: '8px', fontWeight: 600, lineHeight: 1.35, whiteSpace: 'normal' }}>
                        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
                        <span style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                          Veuillez vérifier si la prestation est réellement terminée.
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmTermineeModal(d);
                          }}
                          style={{
                            padding: '5px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            backgroundColor: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          ✓ Oui, confirmer
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOvertimeHours(1);
                            setOvertimeMotif('');
                            setOvertimeModal(d);
                          }}
                          style={{
                            padding: '5px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            backgroundColor: '#7c3aed',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          title="Prolonger la prestation avec des heures supplémentaires (désactive l'alerte)"
                        >
                          <Clock size={12} />
                          + Heure sup.
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(d);
                          }}
                          style={{
                            padding: '5px 10px',
                            fontSize: '11px',
                            fontWeight: 600,
                            backgroundColor: '#ffffff',
                            color: '#b45309',
                            border: '1px solid #f59e0b',
                            borderRadius: '5px',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Non, modifier
                        </button>
                      </div>
                    </div>
                  )}

                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '10px', display: 'flex', justifyContent: 'flex-start' }}>
                    <div className="relative">
                      <button
                        className="icon-btn border"
                        style={{ backgroundColor: 'white', color: 'var(--primary)', borderRadius: '4px', width: '36px', height: '36px' }}
                        onClick={(e) => {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          const spaceBelow = window.innerHeight - rect.bottom;
                          setMenuDirection(spaceBelow < 300 ? 'up' : 'down');
                          setActiveMenu(activeMenu === d.id ? null : d.id);
                          setActiveMoreMenu(null);
                        }}
                      >
                        <Settings size={18} />
                      </button>

                      {activeMenu === d.id && (
                        <div className="action-menu shadow-xl border-0" style={{
                          right: 'auto', left: 0, zIndex: 99999, minWidth: '220px',
                          ...(menuDirection === 'up' ? { top: 'auto', bottom: '100%', marginBottom: '8px' } : { top: '100%', bottom: 'auto', marginTop: '8px' })
                        }}>
                          {(hasPermissionWithContext(user, 'editer_besoin', d) || hasPermissionWithContext(user, 'editer_besoin_agence', d) || hasPermissionWithContext(user, 'editer_besoin_facture', d) || hasPermission(user, 'modifier_demande')) && (
                            <button className="menu-item" style={{ color: '#334155' }} onClick={() => { openDetail(d); setActiveMenu(null); }}>
                              <Pencil size={16} /> Éditer le besoin
                            </button>
                          )}

                          {hasPermissionWithContext(user, 'confirmation_avant_operation', d) && (
                            <button className="menu-item" style={{ color: '#0d9488' }} onClick={(e) => { e.stopPropagation(); openCAOModal(d); setActiveMenu(null); }}>
                              <CheckCircle size={16} className={d.cao ? 'text-green-500' : ''} /> Confirmation avant opération
                            </button>
                          )}

                          {hasPermission(user, 'consulter_compte_client_dashboard') && (
                            <Link to={d.client ? `/clients/${encodeId(d.client)}` : '#'} className="menu-item" onClick={() => setActiveMenu(null)} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <UserCheck size={16} /> Compte Client
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {filtered.length === 0 && !(typeFilter === 'airbnb' && canViewAirbnbTdb && airbnbDisplayedItems.length > 0) && (
            <div className="empty-state">
              <ClipboardCheck size={48} className="text-muted" />
              <p>Aucun besoin ne correspond à vos critères.</p>
              <button className="btn btn-secondary" onClick={() => {
                setSearch('');
                setServiceFilter('tous');
                setPrestationFilter('toutes');
              }}>Réinitialiser les filtres</button>
            </div>
          )}
        </>
      )}

      {/* Note Modal */}
      {showNoteModal && (
        <div className="modal-overlay z-[110]" onClick={() => setShowNoteModal(null)}>
          <div className="modal-content max-w-[500px]" onClick={e => e.stopPropagation()} style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: 0, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: 'none' }}>
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#ccfbf1', display: 'flex', alignItems: 'center', justifyItems: 'center', justifyContent: 'center', color: '#0d9488' }}>
                  <MessageSquare size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                    {showNoteModal.type === 'commercial' ? 'Note Commerciale' : 'Note Opérationnelle'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748b', marginTop: '2px' }}>Saisie des informations de la demande</p>
                </div>
              </div>
              <button
                onClick={() => setShowNoteModal(null)}
                style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.background = '#fef2f2'; }}
                onMouseLeave={e => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.background = 'white'; }}
              >
                <XCircle size={16} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px' }}>
              {/* Note History */}
              {(() => {
                const demandObj = demandes.find(x => x.id === showNoteModal.demandeId);
                const currentNotes = showNoteModal.type === 'commercial' 
                  ? demandObj?.note_commercial 
                  : demandObj?.note_operationnel;
                if (!currentNotes) return null;
                return (
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#64748b', marginBottom: '6px' }}>Historique des notes</label>
                    <div style={{ maxHeight: '120px', overflowY: 'auto', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', color: '#475569', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                      {currentNotes}
                    </div>
                  </div>
                );
              })()}

              <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>Nouvelle note</label>
              <textarea
                style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '16px', fontSize: '14px', color: '#0f172a', minHeight: '100px', resize: 'vertical', outline: 'none', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                placeholder={`Veuillez rédiger la note ${showNoteModal.type === 'commercial' ? 'commerciale' : 'opérationnelle'}...`}
                value={showNoteModal.note}
                onChange={(e) => setShowNoteModal({ ...showNoteModal, note: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#0d9488'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(13, 148, 136, 0.15)'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.boxShadow = 'none'; }}
              />
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '12px', backgroundColor: '#ffffff' }}>
              <button
                onClick={() => setShowNoteModal(null)}
                style={{ padding: '10px 20px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: '#475569', backgroundColor: 'white', border: '1px solid #cbd5e1', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#f8fafc'; e.currentTarget.style.color = '#0f172a'; }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = '#475569'; }}
              >
                Annuler
              </button>
              <button
                onClick={async () => {
                  try {
                    const demandObj = demandes.find(d => d.id === showNoteModal.demandeId);
                    const existingNotes = showNoteModal.type === 'commercial'
                      ? (demandObj?.note_commercial || '')
                      : (demandObj?.note_operationnel || '');
                    
                    const newNote = showNoteModal.note.trim();
                    if (!newNote) {
                      addToast('Veuillez saisir une note', 'info');
                      return;
                    }
                    
                    const formattedDate = new Date().toLocaleDateString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    });
                    const noteWithHeader = `[${formattedDate}] : ${newNote}`;
                    const updatedNotes = existingNotes 
                      ? `${existingNotes}\n\n${noteWithHeader}` 
                      : noteWithHeader;

                    const payload = showNoteModal.type === 'commercial'
                      ? { note_commercial: updatedNotes }
                      : { note_operationnel: updatedNotes };
                      
                    await updateDemande(showNoteModal.demandeId, payload);
                    markNoteAsRead(showNoteModal.demandeId, showNoteModal.type, updatedNotes);
                    addToast('Note enregistrée avec succès', 'success');
                    setShowNoteModal(null);
                    fetchData(); // Refresh to update list
                  } catch (err) {
                    addToast('Erreur lors de la sauvegarde', 'error');
                  }
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: 'white', backgroundColor: '#0f766e', border: 'none', cursor: 'pointer', boxShadow: '0 4px 6px -1px rgba(15, 118, 110, 0.2), 0 2px 4px -1px rgba(15, 118, 110, 0.1)', transition: 'all 0.2s' }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#0d9488'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#0f766e'; e.currentTarget.style.transform = 'translateY(0)'; }}
              >
                <Save size={18} /> Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal / Sheet */}
      {showDetail && selectedDemande && (
        <div className="modal-overlay detail-overlay" onClick={() => closeDetailModal()}>
          <div className="modal-content detail-sheet" onClick={e => e.stopPropagation()}>
            <div className="sheet-header py-4">
              <div className="form-header-compact">
                <button className="back-btn-circle" onClick={() => closeDetailModal()}>
                  <ChevronLeft size={20} className="text-primary" />
                </button>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 className="text-xl fw-bold" style={{ margin: 0 }}>Éditer le besoin — # {selectedDemande.id}</h2>
                    {isAbonnement && (
                      <span style={{ fontSize: '12px', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D' }}>
                        {isChildSession ? `Séance abonnement (Total : ${globalAbonnementPrice.toFixed(2)} MAD)` : `Abonnement : ${globalAbonnementPrice.toFixed(2)} MAD`}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted" style={{ margin: 0 }}>Formulaire : {selectedDemande.service}</p>
                </div>
              </div>
              <button className="icon-btn" onClick={() => closeDetailModal()}>✕</button>
            </div>
            <div className="sheet-body px-6">
              {isEditing ? (
                <form id="edit-mission-form" className="edit-form-full" onSubmit={(e) => e.preventDefault()}>
                  <div className="form-collapsible-section">
                    <div
                      className="form-section-header demande form-section-header-soft"
                      onClick={() => setIsFormExpanded(!isFormExpanded)}
                    >
                      <div className="section-title">
                        <ClipboardList size={18} />
                        <span>Formulaire de la demande</span>
                        {!canEditBesoinForm && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', background: 'rgba(0,0,0,0.06)', padding: '2px 8px', borderRadius: '4px', marginLeft: '8px', color: '#64748B' }}>
                            <Lock size={12} /> Lecture seule
                          </span>
                        )}
                      </div>
                      {isFormExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>

                    {isFormExpanded && (
                      <fieldset disabled={!canEditBesoinForm} style={{ border: 'none', padding: 0, margin: 0, width: '100%' }}>
                        <div className="form-section-content">
                        {/* ====== CONDITIONAL SERVICE SECTIONS ====== */}
                        {isAuxiliaireService ? (
                          /* Auxiliaire de vie - Service sur mesure */
                          <>
                            <div className="ws-form-block">
                              <div className="ws-section-header">Choisissez la fréquence</div>
                              <div className="p-4" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <div className="ws-radio-pills" style={{ display: 'flex', gap: '0.5rem', background: '#f1f5f9', padding: '0.25rem', borderRadius: '9999px', margin: '0 auto', maxWidth: '400px' }}>
                                  {['une fois', 'abonnement'].map(freq => {
                                    const isSelected = (editFormData.frequence === 'une fois' && freq === 'une fois') || (editFormData.frequence !== 'une fois' && editFormData.frequence !== '' && freq === 'abonnement');
                                    return (
                                      <label key={freq} style={{ flex: 1, textAlign: 'center', cursor: 'pointer', padding: '0.75rem', borderRadius: '9999px', fontWeight: 'bold', transition: 'all 0.2s', background: isSelected ? 'var(--primary)' : 'transparent', color: isSelected ? 'white' : '#64748b' }}>
                                        <input type="radio" name="frequence_type" value={freq} style={{ display: 'none' }}
                                          checked={isSelected}
                                          onChange={() => {
                                            if (freq === 'une fois') setEditFormData({ ...editFormData, frequence: 'une fois' });
                                            else setEditFormData({ ...editFormData, frequence: '1/sem' });
                                          }} />
                                        <span>{freq === 'une fois' ? 'Une fois' : 'Abonnement'}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                                {editFormData.frequence !== 'une fois' && editFormData.frequence !== '' && (
                                  <div style={{ marginTop: '1.5rem', maxWidth: '400px', margin: '1.5rem auto 0' }}>
                                    <select className="ws-select" required value={editFormData.frequence} onChange={e => setEditFormData({ ...editFormData, frequence: e.target.value })} style={{ width: '100%' }}>
                                      <option value="1/sem">1 fois par semaine</option>
                                      <option value="2/sem">2 fois par semaine</option>
                                      <option value="3/sem">3 fois par semaine</option>
                                      <option value="4/sem">4 fois par semaine</option>
                                      <option value="5/sem">5 fois par semaine</option>
                                      <option value="6/sem">6 fois par semaine</option>
                                      <option value="7/sem">7 fois par semaine</option>
                                      <option value="1/mois">1 fois par mois</option>
                                      <option value="2/mois">2 fois par mois</option>
                                      <option value="3/mois">3 fois par mois</option>
                                      <option value="4/mois">4 fois par mois</option>
                                      <option value="quotidien">Abonnement - Quotidien</option>
                                    </select>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="ws-form-block">
                              <div className="ws-section-header">Nombre de personne</div>
                              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '2rem', padding: '1.5rem', backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <button type="button" onClick={() => {
                                  const currentVal = Number(editFormData.nb_personnel || editFormData.nb_intervenants || 1);
                                  const nextVal = Math.max(1, currentVal - 1);
                                  setEditFormData({ ...editFormData, nb_personnel: nextVal, nb_intervenants: nextVal });
                                }} style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#e2e8f0', color: 'var(--primary)', fontSize: '1.5rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}>−</button>
                                <span style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--primary)', minWidth: '40px', textAlign: 'center' }}>{editFormData.nb_personnel || editFormData.nb_intervenants || 1}</span>
                                <button type="button" onClick={() => {
                                  const currentVal = Number(editFormData.nb_personnel || editFormData.nb_intervenants || 1);
                                  const nextVal = currentVal + 1;
                                  setEditFormData({ ...editFormData, nb_personnel: nextVal, nb_intervenants: nextVal });
                                }} style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#e2e8f0', color: 'var(--primary)', fontSize: '1.5rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}>+</button>
                              </div>
                            </div>

                            <div className="ws-form-block">
                              <div className="ws-section-header">Planning de la demande</div>
                              <div className="p-6" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                  <div style={{ textAlign: 'center' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 'bold', color: 'var(--primary)', fontSize: '0.875rem', cursor: 'pointer' }}>
                                      <input type="radio" name="scheduling_type" value="fixed" checked={editFormData.scheduling_type === 'fixed'} onChange={() => setEditFormData({ ...editFormData, scheduling_type: 'fixed' })} />
                                      Je souhaite une heure fixe
                                    </label>
                                    <input type="time" disabled={editFormData.scheduling_type !== 'fixed'} value={editFormData.heure || ''} onChange={e => setEditFormData({ ...editFormData, heure: e.target.value })} style={{ marginTop: '1rem', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', fontSize: '1.25rem', fontWeight: 'bold', textAlign: 'center', width: '120px' }} />
                                  </div>
                                  <div style={{ textAlign: 'center' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 'bold', color: 'var(--primary)', fontSize: '0.875rem', cursor: 'pointer' }}>
                                      <input type="radio" name="scheduling_type" value="flexible" checked={editFormData.scheduling_type === 'flexible'} onChange={() => setEditFormData({ ...editFormData, scheduling_type: 'flexible' })} />
                                      Je suis flexible
                                    </label>
                                    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', fontWeight: '500' }}>
                                        <input type="radio" name="preference_horaire" value="matin" disabled={editFormData.scheduling_type !== 'flexible'} checked={editFormData.preference_horaire === 'matin'} onChange={() => setEditFormData({ ...editFormData, preference_horaire: 'matin' })} />
                                        Le matin
                                      </label>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', fontWeight: '500' }}>
                                        <input type="radio" name="preference_horaire" value="apres_midi" disabled={editFormData.scheduling_type !== 'flexible'} checked={editFormData.preference_horaire === 'apres_midi'} onChange={() => setEditFormData({ ...editFormData, preference_horaire: 'apres_midi' })} />
                                        L'après midi
                                      </label>
                                    </div>
                                  </div>
                                  <div style={{ textAlign: 'center' }}>
                                    <label style={{ fontWeight: 'bold', color: 'var(--primary)', display: 'block', marginBottom: '1rem', fontSize: '0.875rem' }}>Date</label>
                                    <input type="date" value={editFormData.date || ''} onChange={e => setEditFormData({ ...editFormData, date: e.target.value })} style={{ padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', width: '100%', maxWidth: '200px' }} />
                                  </div>
                                </div>

                                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '1.5rem', marginTop: '1.5rem', textAlign: 'center' }}>
                                  <label style={{ fontWeight: 'bold', color: '#475569', fontSize: '0.875rem', display: 'block', marginBottom: '1rem' }}>Nombre de jours</label>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '1.5rem', background: 'white', padding: '0.5rem 1.5rem', borderRadius: '9999px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                                    <button type="button" onClick={() => setEditFormData({ ...editFormData, nb_jours: Math.max(1, editFormData.nb_jours - 1) })} style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#f1f5f9', color: 'var(--primary)', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}>−</button>
                                    <span style={{ fontWeight: 'bold', color: '#334155', fontSize: '0.875rem', textTransform: 'uppercase' }}>{editFormData.nb_jours || 1} JOUR(S)</span>
                                    <button type="button" onClick={() => setEditFormData({ ...editFormData, nb_jours: (editFormData.nb_jours || 1) + 1 })} style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#f1f5f9', color: 'var(--primary)', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}>+</button>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="ws-form-block">
                              <div className="ws-section-header">Profil de la personne aidée</div>
                              <div className="p-6" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                                  <div>
                                    <label style={{ fontWeight: 'bold', color: '#475569', fontSize: '0.875rem', display: 'block', marginBottom: '0.5rem' }}>Âge :</label>
                                    <div style={{ position: 'relative' }}>
                                      <input type="number" placeholder="Âge de la personne" required value={editFormData.age_personne || ''} onChange={e => setEditFormData({ ...editFormData, age_personne: e.target.value })} style={{ width: '100%', padding: '0.5rem 3rem 0.5rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem' }} />
                                      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '10px', fontWeight: 'bold', color: '#94a3b8' }}>ANS</span>
                                    </div>
                                  </div>
                                  <div>
                                    <label style={{ fontWeight: 'bold', color: '#475569', fontSize: '0.875rem', display: 'block', marginBottom: '0.5rem' }}>Sexe :</label>
                                    <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.5rem' }}>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', fontWeight: '500' }}>
                                        <input type="radio" name="sexe_personne" value="femme" checked={editFormData.sexe_personne === 'femme'} onChange={() => setEditFormData({ ...editFormData, sexe_personne: 'femme' })} />
                                        Femme
                                      </label>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', fontWeight: '500' }}>
                                        <input type="radio" name="sexe_personne" value="homme" checked={editFormData.sexe_personne === 'homme'} onChange={() => setEditFormData({ ...editFormData, sexe_personne: 'homme' })} />
                                        Homme
                                      </label>
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                  <div>
                                    <label style={{ fontWeight: 'bold', color: '#475569', fontSize: '0.875rem', display: 'block', marginBottom: '0.5rem' }}>Mobilité et Type :</label>
                                    <div style={{ background: 'white', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                      {["Adulte", "Personne Agée", "Autonome", "Besoin d'aide", "Alité(e)"].map(mob => (
                                        <label key={mob} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem', fontWeight: '500', color: '#334155' }}>
                                          <input type="radio" name="mobilite" value={mob} checked={editFormData.mobilite === mob} onChange={() => setEditFormData({ ...editFormData, mobilite: mob })} />
                                          {mob}
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                  <div>
                                    <label style={{ fontWeight: 'bold', color: '#475569', fontSize: '0.875rem', display: 'block', marginBottom: '0.5rem' }}>Pathologie :</label>
                                    <textarea rows={5} placeholder="Détaillez ici la situation médicale..." required value={editFormData.situation_medicale || ''} onChange={e => setEditFormData({ ...editFormData, situation_medicale: e.target.value })} style={{ width: '100%', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', fontSize: '0.875rem', resize: 'none' }}></textarea>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="ws-form-block">
                              <div className="ws-section-header">Autre précision</div>
                              <div className="p-4" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <textarea rows={3} placeholder="Ex: besoin d'un auxiliaire de vie homme, barrière de langue, régime particulier..." value={editFormData.notes || ''} onChange={e => setEditFormData({ ...editFormData, notes: e.target.value })} style={{ width: '100%', minHeight: '80px', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', fontSize: '0.875rem', resize: 'none' }}></textarea>
                              </div>
                            </div>

                            <div className="ws-form-block">
                              <div className="ws-section-header">Lieu de la garde</div>
                              <div className="p-4" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #f1f5f9', marginTop: '1rem' }}>
                                <div className="grid grid-cols-3 gap-4">
                                  {['domicile', 'clinique', 'hopital'].map(loc => (
                                    <label key={loc} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0.75rem', borderRadius: '0.75rem', border: editFormData.lieu_garde === loc ? '2px solid var(--primary)' : '2px solid transparent', background: editFormData.lieu_garde === loc ? 'white' : 'rgba(255,255,255,0.5)', cursor: 'pointer', transition: 'all 0.2s' }}>
                                      <input type="radio" name="careLocation" value={loc} style={{ marginBottom: '0.5rem' }} checked={editFormData.lieu_garde === loc} onChange={e => setEditFormData({ ...editFormData, lieu_garde: e.target.value })} />
                                      <span style={{ fontWeight: 'bold', fontSize: '0.75rem', color: '#334155', textTransform: 'capitalize' }}>{loc === 'hopital' ? 'Hôpital' : loc}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <DynamicServiceForm
                              serviceKey={exactEditService}
                              formData={editFormData}
                              setFormData={setEditFormData}
                              minDuree={minDuree}
                              activeSegment={editFormData.segment}
                            />
                          </>
                        )}


                        {/* ====== LOCALISATION (all services) ====== */}
                        <div className="ws-form-block">
                          <div className="ws-section-header">Où aura lieu votre {isCleaningService ? 'ménage' : 'intervention'} ?</div>
                          <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: '1rem', padding: '0.5rem' }}>
                            <div className="form-group">
                              <label className="label-teal">Ville *</label>
                              <select className="ws-select" required value={editFormData.ville} onChange={e => setEditFormData({ ...editFormData, ville: e.target.value, quartier: '' })}>
                                {getVilleOptions(editFormData.ville).map(c => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            </div>
                            <div className="form-group">
                              <label className="label-teal">Quartier *</label>
                              <input
                                type="text"
                                placeholder="Précisez le quartier"
                                required
                                value={editFormData.quartier}
                                onChange={e => setEditFormData({ ...editFormData, quartier: e.target.value })}
                              />
                            </div>
                            <div className="form-group" style={{ gridColumn: 'span 2' }}>
                              <label className="label-teal">Adresse / Repères</label>
                              <textarea rows={2} placeholder="Donnez-nous des repères pour faciliter l'intervention..." value={editFormData.adresse} onChange={e => setEditFormData({ ...editFormData, adresse: e.target.value })}></textarea>
                            </div>
                          </div>
                          {['Bouskoura', 'Dar Bouazza', 'Mansouria', 'Almaz', 'Sidi Rahal', 'Benslimane', 'Mohammédia', 'Ville Verte'].includes(editFormData.ville) && (
                            <div className="ws-surcharge-notice">
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                              <p>Un supplément de <strong>50 MAD</strong> sera facturé pour cette zone géographique.</p>
                            </div>
                          )}
                        </div>


                        <div className="section-divider"></div>
                        <h4 className="contact-section-title">Informations contact</h4>

                        <div className="form-grid-2 gap-4 mb-4">
                          <div className="form-group">
                            <label>Nom</label>
                            <input type="text" value={editFormData.client_name} onChange={e => setEditFormData({ ...editFormData, client_name: e.target.value })} className="edit-input" />
                          </div>
                          <div className="form-group">
                            <label>Tél. direct</label>
                            <input type="text" value={editFormData.client_phone} onChange={e => setEditFormData({ ...editFormData, client_phone: e.target.value })} className="edit-input" />
                          </div>
                        </div>

                        <div className="form-grid-2 gap-4 mb-4">
                          <div className="form-group">
                            <label>Tél. WhatsApp</label>
                            <input type="text" value={editFormData.client_whatsapp} onChange={e => setEditFormData({ ...editFormData, client_whatsapp: e.target.value })} className="edit-input" />
                          </div>
                          <div className="form-group">
                            <label>Ville</label>
                            <input type="text" value={editFormData.ville} onChange={e => setEditFormData({ ...editFormData, ville: e.target.value })} className="edit-input" />
                          </div>
                        </div>

                        <div className="form-grid-2 gap-4 mb-4">
                          <div className="form-group">
                            <label>Quartier</label>
                            <input type="text" value={editFormData.quartier} onChange={e => setEditFormData({ ...editFormData, quartier: e.target.value })} className="edit-input" />
                          </div>
                          <div className="form-group">
                            <label>Adresse</label>
                            <input type="text" value={editFormData.adresse} onChange={e => setEditFormData({ ...editFormData, adresse: e.target.value })} className="edit-input" />
                          </div>
                        </div>

                        <div className="form-group">
                          <label>Notes client</label>
                          <textarea
                            value={editFormData.note_client || ''}
                            onChange={e => setEditFormData({ ...editFormData, note_client: e.target.value })}
                            className="edit-textarea"
                            rows={3}
                            placeholder="Notes du client..."
                          />
                        </div>
                      </div>
                    </fieldset>
                  )}
                  </div>

                  <div className="form-collapsible-section espace-agence-container">
                    <button type="button" className="form-section-header agence form-section-header-soft" onClick={() => setIsAgencyExpanded(!isAgencyExpanded)}>
                      <div className="section-title">
                        <Building2 size={18} />
                        <span>Espace agence</span>
                        {!canEditAgencyForm && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', background: 'rgba(0,0,0,0.06)', padding: '2px 8px', borderRadius: '4px', marginLeft: '8px', color: '#64748B' }}>
                            <Lock size={12} /> Lecture seule
                          </span>
                        )}
                      </div>
                      {isAgencyExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>

                    {isAgencyExpanded && (
                      <fieldset disabled={!canEditAgencyForm} style={{ border: 'none', padding: 0, margin: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div className="form-section-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

                      {/* ── Besoin ── */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '10px', background: 'rgba(3,114,101,0.08)', border: '1px solid rgba(3,114,101,0.15)', marginBottom: '12px' }}>
                          <ClipboardList size={18} style={{ color: '#037265' }} />
                          <span style={{ fontSize: '16px', fontWeight: 700, color: '#037265' }}>Besoin</span>
                        </div>
                        <div className="form-grid-3 gap-4">
                          <div className="form-group">
                            <label>Statut du besoin</label>
                            <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500, fontSize: '14px', height: '38px' }}>
                              {(() => {
                                const info = getStatusInfo(selectedDemande?.statut || '', selectedDemande?.cao);
                                return (
                                  <>
                                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: info.badgeClass.includes('green') ? '#2F855A' : info.badgeClass.includes('orange') ? '#ED8936' : info.badgeClass.includes('red') ? '#E53E3E' : info.badgeClass.includes('purple') ? '#8B5CF6' : '#3B82F6' }} />
                                    <span style={{ color: '#0F766E' }}>{typeof info.label === 'string' ? info.label : 'Nouveau besoin'}</span>
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                          <div className="form-group">
                            <label>Segment</label>
                            <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', fontWeight: 500, fontSize: '14px', height: '38px', color: '#64748b' }}>
                              {editFormData.segment === 'entreprise' ? 'Entreprise' : 'Particulier'}
                            </div>
                          </div>
                          <div className="form-group">
                            <label>Type de service</label>
                            <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', fontWeight: 500, fontSize: '14px', height: '38px', color: '#64748b' }}>
                              {editFormData.service || '—'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* ── Facturation ── */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A', marginBottom: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FileText size={18} style={{ color: '#D97706' }} />
                            <span style={{ fontSize: '16px', fontWeight: 700, color: '#B45309' }}>Facturation</span>
                          </div>
                          {isAbonnement && (
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#92400E', background: '#FEF3C7', padding: '4px 10px', borderRadius: '6px', border: '1px solid #FCD34D' }}>
                              Abonnement : {globalAbonnementPrice.toFixed(2)} MAD
                            </span>
                          )}
                        </div>
                        <div className={isAbonnement ? "form-grid-4 gap-4" : "form-grid-3 gap-4"}>
                          {isAbonnement && (
                            <div className="form-group">
                              <label style={{ color: '#B45309', fontWeight: 600 }}>Montant global abonnement (MAD)</label>
                              <div style={{ padding: '0 12px', background: '#FFFBEB', borderRadius: '8px', border: '1px solid #FDE68A', display: 'flex', alignItems: 'center', fontWeight: 700, fontSize: '14px', height: '38px', color: '#B45309' }}>
                                {globalAbonnementPrice.toFixed(2)}
                              </div>
                            </div>
                          )}
                          <div className="form-group">
                            <label>{isChildSession ? "Montant séance HT (MAD)" : "Montant HT (MAD)"}</label>
                            <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', fontWeight: 500, fontSize: '14px', height: '38px', color: '#64748b' }}>
                              {editFormData.montant_ht}
                            </div>
                            {editFormData.statut_paiement_ui === 'facturation_annulee' && (
                              <p style={{ fontSize: '12px', color: '#DC2626', fontWeight: 600, marginTop: '6px' }}>
                                « CA de cette demande : {toNumber(editFormData.ca_initial)} DH »
                              </p>
                            )}
                            {editFormData.geste_commercial && (() => {
                              const msg = getGesteMessage(editFormData.geste_commercial);
                              if (!msg) return null;
                              return (
                                <p style={{ fontSize: '12px', color: '#16A34A', fontWeight: 600, marginTop: '6px' }}>
                                  {msg}
                                </p>
                              );
                            })()}
                          </div>
                          <div className="form-group">
                            <label>TVA (20%)</label>
                            <label className="switch-inline"><label className="switch"><input type="checkbox" checked={Boolean(editFormData.tva_active)} onChange={e => {
                              updatePartsAndAgency(partsRepartition, e.target.checked);
                            }} /><span className="slider round" /></label><span>{editFormData.tva_active ? 'Oui' : 'Non'}</span></label>
                            {!editFormData.tva_active && <p style={{ fontSize: '11px', color: '#DC2626', fontWeight: 600, marginTop: '4px' }}>Montant sans TVA</p>}
                          </div>
                          <div className="form-group">
                            <label>{isChildSession ? "Montant séance TTC (MAD)" : "Montant TTC (MAD)"}</label>
                            <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', height: '38px', fontSize: '14px', fontWeight: 600 }}>{montantTTC.toFixed(2)}</div>
                          </div>
                        </div>
                        <div className={editFormData.mode_paiement === 'virement_especes' ? "form-grid-4 gap-4" : "form-grid-3 gap-4"} style={{ marginTop: '16px' }}>
                          <div className="form-group">
                            <label>Mode de paiement</label>
                            <select 
                              value={editFormData.mode_paiement} 
                              onChange={e => {
                                const newMode = e.target.value;
                                const total = toNumber(montantTTC);
                                let newVerse = editFormData.montant_verse;
                                let newEspeces = editFormData.montant_especes;
                                if (newMode === 'virement_especes') {
                                  const savedFact = selectedDemande?.formulaire_data?.facturation || {};
                                  const savedVir = savedFact.montant_virement ?? (selectedDemande as any)?.montant_virement ?? selectedDemande?.formulaire_data?.montant_virement;
                                  const savedEsp = savedFact.montant_especes ?? (selectedDemande as any)?.montant_especes ?? selectedDemande?.formulaire_data?.montant_especes;
                                  if (savedVir !== undefined && savedVir !== '') {
                                    newVerse = savedVir;
                                  }
                                  if (savedEsp !== undefined && savedEsp !== '') {
                                    newEspeces = savedEsp;
                                  } else if (total > 0 && newVerse !== '') {
                                    newEspeces = Math.max(0, roundMoney(total - toNumber(newVerse)));
                                  }
                                }

                                const mappedStatut = newMode ? getStatutPaiementFromMode(newMode) : editFormData.statut_paiement_ui;
                                const parts = editFormData.parts_repartition || [];
                                const totalParts = parts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);
                                const dues = computeDuesForPaymentAndSupplement(
                                  mappedStatut,
                                  toNumber(editFormData.part_agence),
                                  totalParts,
                                  Boolean(editFormData.has_supplement_heures),
                                  toNumber(editFormData.supplement_heures_montant),
                                  editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
                                  false,
                                  editFormData.profil_sera_paye,
                                  editFormData.montant_profil_annulation,
                                  newMode,
                                  newEspeces
                                );

                                setEditFormData({ 
                                  ...editFormData, 
                                  mode_paiement: newMode, 
                                  statut_paiement_ui: mappedStatut,
                                  encaisse_par: mappedStatut === 'profil_paye_client' ? 'profil' : 'agence',
                                  montant_verse: newVerse, 
                                  montant_especes: newEspeces,
                                  montant_profil_doit_agence: dues.montant_profil_doit_agence,
                                  montant_agence_doit_profil: dues.montant_agence_doit_profil,
                                });
                              }} 
                              className="edit-input"
                            >
                              <option value="">Choisir...</option>
                              <option value="virement_ag">Virement Ag</option>
                              <option value="virement_com">Virement Com</option>
                              <option value="virement_especes">Virement / Espèces</option>
                              <option value="especes">Espèces</option>
                              <option value="carte">Carte bancaire</option>
                              <option value="cheque">Par chèque</option>
                            </select>
                          </div>
                          <div className="form-group" id="statut-paiement-field">
                            <label>Statut de paiement</label>
                            {(() => {
                              const currentPaymentStatutUi = editFormData.statut_paiement_ui || getPaymentUiValue(editFormData.statut_paiement || 'non_paye', Boolean(editFormData.facturation_annulee));
                              const isInterventionGratuiteActive = currentPaymentStatutUi === 'intervention_gratuite';
                              const optionsToRender = PAYMENT_STATUS_OPTIONS.filter(o => {
                                if (o.value === 'intervention_gratuite') {
                                  return isInterventionGratuiteActive;
                                }
                                if (o.value === 'intervention_annulee' || o.value === 'reporte') {
                                  return false;
                                }
                                return true;
                              });
                                return (
                                  <>
                                    <select 
                                      value={currentPaymentStatutUi} 
                                      disabled={isInterventionGratuiteActive}
                                      onChange={e => {
                                        const v = e.target.value;
                                        const isFreeOrCancelled = v === 'facturation_annulee' || v === 'intervention_gratuite';
                                        const nextMode = isFreeOrCancelled 
                                          ? editFormData.mode_paiement 
                                          : getModePaiementFromStatut(v, editFormData.mode_paiement);

                                        const isSub = editFormData.frequency === 'abonnement' || Boolean(editFormData.parent_demande) || Boolean(selectedDemande?.parent_demande);
                                        const currentHT = toNumber(editFormData.montant_ht ?? editFormData.prix ?? editFormData.ca_initial);
                                        const newMontantHT = isFreeOrCancelled ? 0 : currentHT;
                                        const newTvaActive = isFreeOrCancelled ? false : Boolean(editFormData.tva_active);
                                        const currentMontantTTC = isFreeOrCancelled ? 0 : roundMoney(newTvaActive ? newMontantHT * 1.2 : newMontantHT);
                                        
                                        const parts = editFormData.parts_repartition || [];
                                        let adjustedParts = [...parts];
                                        let nextMontantProfilAnnulation = editFormData.montant_profil_annulation;
                                        let nextProfilSeraPaye = editFormData.profil_sera_paye;

                                        if (isFreeOrCancelled) {
                                          const totalParts = adjustedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
                                          nextMontantProfilAnnulation = totalParts;
                                          nextProfilSeraPaye = totalParts > 0;
                                        }

                                        const totalParts = adjustedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
                                        let nextPartAgence = 0;
                                        if (isSub) {
                                          const parentId = editFormData.parent_demande || selectedDemande?.parent_demande || selectedDemande?.id;
                                          const parentDemande = getParentDemande(parentId, selectedDemande!);
                                          const parentPrice = (selectedDemande?.id && Number(selectedDemande.id) === Number(parentId))
                                            ? currentMontantTTC
                                            : (parentDemande ? toNumber(parentDemande.prix) : 0);
                                            
                                          const subscriptionDemandes = getSubscriptionDemandes(parentId);
                                          const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande?.id)).reduce((sum, d) => {
                                            const pList = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
                                            return sum + pList.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
                                          }, 0);
                                          
                                          nextPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
                                        } else {
                                          nextPartAgence = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(currentMontantTTC - totalParts));
                                        }

                                        let nextEncaissePar = editFormData.encaisse_par;
                                        if (v === 'agence_payee_client' || v === 'paye' || v === 'commercial_paye_client') nextEncaissePar = 'agence';
                                        else if (v === 'profil_paye_client') nextEncaissePar = 'profil';

                                        const dues = computeDuesForPaymentAndSupplement(
                                          v,
                                          nextPartAgence,
                                          totalParts,
                                          Boolean(editFormData.has_supplement_heures),
                                          toNumber(editFormData.supplement_heures_montant),
                                          editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
                                          isFreeOrCancelled,
                                          nextProfilSeraPaye,
                                          nextMontantProfilAnnulation,
                                          nextMode,
                                          editFormData.montant_especes
                                        );

                                        const updates: any = { 
                                          ...editFormData, 
                                          mode_paiement: nextMode,
                                          statut_paiement_ui: v, 
                                          encaisse_par: nextEncaissePar,
                                          facturation_annulee: isFreeOrCancelled,
                                          montant_ht: newMontantHT,
                                          tva_active: newTvaActive,
                                          parts_repartition: adjustedParts,
                                          part_agence: nextPartAgence,
                                          montant_profil_doit_agence: dues.montant_profil_doit_agence,
                                          montant_agence_doit_profil: dues.montant_agence_doit_profil,
                                        };

                                        if (isFreeOrCancelled) {
                                          updates.profil_sera_paye = nextProfilSeraPaye;
                                          updates.montant_profil_annulation = nextMontantProfilAnnulation;
                                        }
                                        
                                        setEditFormData(updates);
                                      }} 
                                      className="edit-input"
                                    >
                                      {optionsToRender.map(o => {
                                        const isPayeDisabled = o.value === 'paye' && !['pres_terminee', 'termine'].includes(editFormData.statut);
                                        return (
                                          <option 
                                            key={o.value} 
                                            value={o.value}
                                            disabled={isPayeDisabled}
                                          >
                                            {isPayeDisabled ? `${o.label} (requiert prestation terminée)` : o.label}
                                          </option>
                                        );
                                      })}
                                    </select>
                                    {!['pres_terminee', 'termine'].includes(editFormData.statut) && (
                                      <p style={{ fontSize: '11px', color: '#DC2626', fontWeight: 500, marginTop: '4px' }}>
                                        ⚠️ Le statut "Payé" n'est accessible que si la prestation est au statut "Prestation terminée".
                                      </p>
                                    )}
                                  </>
                                );
                              })()}
                          </div>
                          <div className="form-group">
                            <label>{editFormData.mode_paiement === 'virement_especes' ? 'Montant versé / Virement (MAD)' : 'Montant versé (MAD)'}</label>
                            <input 
                              type="number" 
                              value={editFormData.montant_verse} 
                              onChange={e => {
                                const val = e.target.value;
                                const total = toNumber(montantTTC);
                                const nextEspeces = (editFormData.mode_paiement === 'virement_especes' && total > 0 && val !== '')
                                  ? Math.max(0, roundMoney(total - toNumber(val)))
                                  : editFormData.montant_especes;
                                setEditFormData({ 
                                  ...editFormData, 
                                  montant_verse: val,
                                  montant_especes: nextEspeces
                                });
                              }} 
                              className="edit-input" 
                            />
                            {editFormData.mode_paiement !== 'virement_especes' && toNumber(montantTTC) > 0 && (toNumber(montantTTC) - toNumber(editFormData.montant_verse)) > 0 && (
                              <p style={{ fontSize: '11px', color: '#EF4444', fontWeight: 600, fontStyle: 'italic', marginTop: '4px' }}>
                                Reste à payer : {((toNumber(montantTTC) - toNumber(editFormData.montant_verse)) % 1 === 0 ? (toNumber(montantTTC) - toNumber(editFormData.montant_verse)) : (toNumber(montantTTC) - toNumber(editFormData.montant_verse)).toFixed(2))} DH
                              </p>
                            )}
                          </div>
                          {editFormData.mode_paiement === 'virement_especes' && (
                            <div className="form-group">
                              <label>Part en espèces (MAD)</label>
                              <input 
                                type="number" 
                                value={editFormData.montant_especes ?? ''} 
                                onChange={e => {
                                  const val = e.target.value;
                                  const total = toNumber(montantTTC);
                                  const nextVerse = (total > 0 && val !== '')
                                    ? Math.max(0, roundMoney(total - toNumber(val)))
                                    : editFormData.montant_verse;
                                  setEditFormData({ 
                                    ...editFormData, 
                                    montant_especes: val,
                                    montant_verse: nextVerse 
                                  });
                                }} 
                                placeholder="0"
                                className="edit-input" 
                              />
                              {(toNumber(editFormData.montant_especes) > 0 || (toNumber(montantTTC) - toNumber(editFormData.montant_verse)) > 0) && (
                                <p style={{ fontSize: '11px', color: '#EF4444', fontWeight: 600, fontStyle: 'italic', marginTop: '4px' }}>
                                  Reste à payer FDM – Espèces : {editFormData.montant_especes !== undefined && editFormData.montant_especes !== '' ? editFormData.montant_especes : Math.max(0, roundMoney(toNumber(montantTTC) - toNumber(editFormData.montant_verse)))} DH
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {currentPaymentStatutUi === 'commercial_paye_client' && (
                          <div style={{
                            marginTop: '16px',
                            padding: '16px',
                            borderRadius: '10px',
                            border: '1px solid #FDE047',
                            background: '#FEFCE8',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px'
                          }}>
                            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#92400E' }}>
                              Confirmation du versement du commercial à l'agence
                            </h4>
                            <p style={{ margin: 0, fontSize: '13px', color: '#B45309' }}>
                              Le commercial a-t-il déposé le montant encaissé auprès de l'agence ?
                            </p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#78350F' }}>
                                Dépôt commercial effectué :
                              </span>
                              <div style={{ display: 'inline-flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const v = 'agence_payee_client';
                                    const isFreeOrCancelled = false;
                                    const isSub = editFormData.frequency === 'abonnement' || Boolean(editFormData.parent_demande) || Boolean(selectedDemande?.parent_demande);
                                    const currentHT = toNumber(editFormData.montant_ht ?? editFormData.prix ?? editFormData.ca_initial);
                                    const newMontantHT = currentHT;
                                    const newTvaActive = Boolean(editFormData.tva_active);
                                    const currentMontantTTC = roundMoney(newTvaActive ? newMontantHT * 1.2 : newMontantHT);
                                    
                                    const parts = editFormData.parts_repartition || [];
                                    let adjustedParts = [...parts];
                                    const totalParts = adjustedParts.reduce((sum, p) => sum + toNumber(p.amount), 0);
                                    let nextPartAgence = 0;
                                    if (isSub) {
                                      const parentId = editFormData.parent_demande || selectedDemande?.parent_demande || selectedDemande?.id;
                                      const parentDemande = getParentDemande(parentId, selectedDemande!);
                                      const parentPrice = (selectedDemande?.id && Number(selectedDemande.id) === Number(parentId))
                                        ? currentMontantTTC
                                        : (parentDemande ? toNumber(parentDemande.prix) : 0);
                                        
                                      const subscriptionDemandes = getSubscriptionDemandes(parentId);
                                      const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande?.id)).reduce((sum, d) => {
                                        const pList = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
                                        return sum + pList.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
                                      }, 0);
                                      
                                      nextPartAgence = Math.max(0, roundMoney(parentPrice - (totalParts + otherDemandsProfilesTotal)));
                                    } else {
                                      nextPartAgence = Math.max(0, roundMoney(currentMontantTTC - totalParts));
                                    }

                                    const updates: any = { 
                                      ...editFormData, 
                                      mode_paiement: 'virement_ag',
                                      statut_paiement_ui: v, 
                                      facturation_annulee: isFreeOrCancelled,
                                      montant_ht: newMontantHT,
                                      tva_active: newTvaActive,
                                      parts_repartition: adjustedParts,
                                      part_agence: nextPartAgence,
                                      encaisse_par: 'agence'
                                    };
                                    
                                    const dues = computeDuesForPaymentAndSupplement(
                                      v,
                                      nextPartAgence,
                                      totalParts,
                                      Boolean(editFormData.has_supplement_heures),
                                      toNumber(editFormData.supplement_heures_montant),
                                      editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence'),
                                      isFreeOrCancelled,
                                      false,
                                      0,
                                      'virement_ag',
                                      toNumber(editFormData.montant_especes)
                                    );
                                    updates.montant_agence_doit_profil = dues.montant_agence_doit_profil;
                                    updates.montant_profil_doit_agence = dues.montant_profil_doit_agence;
                                    
                                    setEditFormData(updates);
                                    addToast("Statut mis à jour : 'Virement Ag - Agence payée / Client'", "success");
                                  }}
                                  style={{
                                    padding: '6px 16px',
                                    borderRadius: '8px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    border: '1px solid #cbd5e1',
                                    background: 'white',
                                    color: '#334155',
                                    transition: 'all 0.2s'
                                  }}
                                  onMouseEnter={e => {
                                    e.currentTarget.style.borderColor = '#059669';
                                    e.currentTarget.style.color = '#059669';
                                    e.currentTarget.style.backgroundColor = '#ECFDF5';
                                  }}
                                  onMouseLeave={e => {
                                    e.currentTarget.style.borderColor = '#cbd5e1';
                                    e.currentTarget.style.color = '#334155';
                                    e.currentTarget.style.backgroundColor = 'white';
                                  }}
                                >
                                  Oui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    addToast("Dépôt non effectué. La gestion des parts reste verrouillée.", "warning");
                                  }}
                                  style={{
                                    padding: '6px 16px',
                                    borderRadius: '8px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    border: 'none',
                                    background: '#DC2626',
                                    color: 'white',
                                    transition: 'all 0.2s'
                                  }}
                                >
                                  Non
                                </button>
                              </div>
                            </div>
                            <p style={{ margin: 0, fontSize: '11px', color: '#B45309', fontWeight: 500, fontStyle: 'italic' }}>
                              ⚠️ Le module Gestion des parts reste indisponible tant que le paiement n'a pas été confirmé comme remis à l'agence.
                            </p>
                          </div>
                        )}

                        {editFormData.statut_paiement_ui === 'paye' && (() => {
                          let allProfilesPaid = false;
                          const parts = editFormData.parts_repartition || [];
                          if (Array.isArray(parts) && parts.length > 0) {
                            allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
                          } else {
                            allProfilesPaid = Boolean(editFormData.part_profil_versee);
                          }

                          return (
                            <div style={{ marginTop: '16px', padding: '12px 16px', borderRadius: '10px', border: `1px solid ${allProfilesPaid ? '#A7F3D0' : '#FDE047'}`, background: allProfilesPaid ? '#ECFDF5' : '#FEFCE8' }}>
                              <p style={{ fontSize: '13px', fontWeight: 600, color: allProfilesPaid ? '#047857' : '#A16207', margin: 0 }}>
                                {allProfilesPaid 
                                  ? '✓ Paiement complet — la demande sera retirée du tableau de bord' 
                                  : '✓ Paiement complet (Client) — la demande restera sur le tableau de bord car certains profils ne sont pas encore payés.'}
                              </p>
                            </div>
                          );
                        })()}

                        {editFormData.statut_paiement_ui !== 'facturation_annulee' && editFormData.statut_paiement_ui !== 'intervention_gratuite' && (
                          <div style={{ marginTop: '16px', display: 'flex', gap: '12px' }}>
                            <button type="button" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '8px', border: '1px solid #FDA4AF', color: '#BE123C', background: 'white', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }} onClick={() => {
                              const parts = editFormData.parts_repartition || [];
                              const totalParts = parts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);
                              setEditFormData({
                                ...editFormData,
                                facturation_annulee: true,
                                statut_paiement_ui: 'facturation_annulee',
                                montant_ht: 0,
                                tva_active: false,
                                profil_sera_paye: totalParts > 0,
                                montant_profil_annulation: totalParts > 0 ? totalParts : 0,
                                montant_agence_doit_profil: totalParts > 0 ? totalParts : 0,
                                montant_profil_doit_agence: 0,
                                annulation_raison: ''
                              });
                            }}>
                              <XCircle size={14} /> Facturation annulée
                            </button>
                          </div>
                        )}

                        {(editFormData.statut_paiement_ui === 'facturation_annulee' || editFormData.statut_paiement_ui === 'intervention_gratuite') && (() => {
                          const isGratuit = editFormData.statut_paiement_ui === 'intervention_gratuite';
                          const themeColor = isGratuit ? '#0d9488' : '#BE123C';
                          const bgColor = isGratuit ? '#F0FDFA' : '#FFF1F2';
                          const borderColor = isGratuit ? '#CCFBF1' : '#FECDD3';
                          return (
                            <div style={{ marginTop: '16px', padding: '16px', borderRadius: '10px', border: `1px solid ${borderColor}`, background: bgColor }}>
                              <h4 style={{ fontSize: '13px', fontWeight: 700, color: themeColor, display: 'flex', alignItems: 'center', gap: '6px', margin: '0 0 12px' }}>
                                {isGratuit ? <Gift size={14} /> : <XCircle size={14} />} {isGratuit ? 'Intervention gratuite' : 'Facturation annulée'}
                              </h4>
                              
                              <div className="form-group mb-4">
                                <label style={{ color: themeColor }}>{isGratuit ? "Raison de l'intervention gratuite" : "Raison de l'annulation"}</label>
                                <textarea 
                                  value={editFormData.annulation_raison || ''} 
                                  onChange={e => setEditFormData({ ...editFormData, annulation_raison: e.target.value })} 
                                  className="edit-input w-full" 
                                  placeholder={isGratuit ? "Indiquer la raison de l'intervention gratuite..." : "Indiquer la raison de l'annulation..."} 
                                  style={{ borderColor: borderColor }} 
                                />
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                                <label style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                                  Le profil sera payé ?
                                </label>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const parts = editFormData.parts_repartition || [];
                                      const totalParts = parts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);
                                      const val = totalParts > 0 ? totalParts : (toNumber(editFormData.montant_profil_annulation) || 0);
                                      const count = parts.length || 1;
                                      const amountPerProfile = roundMoney(val / count);
                                      const newParts = parts.map((p: any, i: number) => ({
                                        ...p,
                                        amount: i === count - 1 ? roundMoney(val - (amountPerProfile * (count - 1))) : amountPerProfile
                                      }));
                                      setEditFormData({
                                        ...editFormData,
                                        profil_sera_paye: true,
                                        montant_profil_annulation: val,
                                        montant_agence_doit_profil: val,
                                        parts_repartition: newParts
                                      });
                                    }}
                                    style={{
                                      padding: '4px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer',
                                      background: editFormData.profil_sera_paye ? themeColor : '#ffffff',
                                      color: editFormData.profil_sera_paye ? 'white' : themeColor,
                                      border: `1px solid ${editFormData.profil_sera_paye ? themeColor : '#e2e8f0'}`,
                                      transition: 'all 0.2s'
                                    }}
                                  >
                                    Oui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const parts = editFormData.parts_repartition || [];
                                      const newParts = parts.map((p: any) => ({ ...p, amount: 0 }));
                                      setEditFormData({
                                        ...editFormData,
                                        profil_sera_paye: false,
                                        montant_profil_annulation: 0,
                                        montant_agence_doit_profil: 0,
                                        parts_repartition: newParts
                                      });
                                    }}
                                    style={{
                                      padding: '4px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer',
                                      background: !editFormData.profil_sera_paye ? themeColor : '#ffffff',
                                      color: !editFormData.profil_sera_paye ? 'white' : themeColor,
                                      border: `1px solid ${!editFormData.profil_sera_paye ? themeColor : '#e2e8f0'}`,
                                      transition: 'all 0.2s'
                                    }}
                                  >
                                    Non
                                  </button>
                                </div>
                              </div>


                            </div>
                          );
                        })()}
                      </div>

                      {/* ── Gestion des parts ── */}
                      <div id="gestion-des-parts-section">
                        <button type="button" onClick={() => setShowPartsSection(!showPartsSection)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '10px 16px', borderRadius: '10px', background: '#ECFDF5', border: '1px solid #A7F3D0', marginBottom: '12px', cursor: 'pointer' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><UserCheck size={18} style={{ color: '#059669' }} /><span style={{ fontSize: '16px', fontWeight: 700, color: '#047857' }}>Gestion des parts</span></div>
                          {showPartsSection ? <ChevronUp size={16} style={{ color: '#059669' }} /> : <ChevronDown size={16} style={{ color: '#059669' }} />}
                        </button>
                        
                        {showPartsSection && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {isPartsLocked && (
                              <div style={{ padding: '16px', borderRadius: '10px', border: '1px solid #FDE047', background: '#FEFCE8', color: '#B45309', fontSize: '13px', lineHeight: '1.5', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                  <span>🔒</span>
                                  <span>Gestion des parts indisponible.</span>
                                </div>
                                <p style={{ margin: 0 }}>
                                  Le partage des parts entre l'agence et le profil intervenant ne peut être effectué que lorsque le statut de paiement est « Agence payée par le client ». Confirmez d'abord le dépôt du commercial à l'agence.
                                </p>
                              </div>
                            )}
                            <div style={isPartsLocked ? { opacity: 0.5, pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: '16px' } : { display: 'flex', flexDirection: 'column', gap: '16px' }}>
                              <div className={isAbonnement ? "form-grid-3 gap-4" : "form-grid-2 gap-4"}>
                                {isAbonnement && (
                                  <div className="form-group">
                                    <label style={{ color: '#065F46', fontWeight: 600 }}>Montant global abonnement (MAD)</label>
                                    <div style={{ padding: '0 12px', background: '#ECFDF5', borderRadius: '8px', border: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', height: '38px', fontSize: '14px', fontWeight: 700, color: '#065F46' }}>
                                      {globalAbonnementPrice.toFixed(2)}
                                    </div>
                                  </div>
                                )}
                                <div className="form-group">
                                  <label>{isChildSession ? "Montant séance TTC (MAD)" : "Montant total TTC (MAD)"}</label>
                                  <div style={{ padding: '0 12px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', height: '38px', fontSize: '14px', fontWeight: 600 }}>{montantTTC.toFixed(2)}</div>
                                </div>
                                <div className="form-group">
                                  <label>Part de l'agence (MAD)</label>
                                  {(() => {
                                    const totalDemandProfiles = partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0);
                                    const calculatedOneshotShare = Math.max(0, roundMoney(montantTTC - totalDemandProfiles));
                                    const effectivePartAgence = (editFormData.statut_paiement_ui === 'intervention_gratuite' || 
                                      editFormData.statut_paiement_ui === 'facturation_annulee' || 
                                      Boolean(editFormData.facturation_annulee))
                                        ? 0
                                        : isAbonnement
                                          ? Math.max(0, roundMoney(remainingAgencyShare))
                                          : (toNumber(editFormData.part_agence) > 0 && Math.abs(toNumber(editFormData.part_agence) - calculatedOneshotShare) < 0.01
                                              ? toNumber(editFormData.part_agence)
                                              : calculatedOneshotShare);

                                    return (
                                      <>
                                        <input 
                                          type="number" 
                                          value={effectivePartAgence} 
                                          onChange={e => setEditFormData({ ...editFormData, part_agence: Math.max(0, toNumber(e.target.value)) })} 
                                          className="edit-input" 
                                          disabled={true}
                                          style={{ background: '#F1F5F9', color: '#64748B', cursor: 'not-allowed', fontWeight: 600 }}
                                        />
                                        {isAbonnement ? (
                                          <span style={{ fontSize: '11px', color: '#0d9488', marginTop: '4px', display: 'block' }}>
                                            🔒 Part agence restante calculée automatiquement sur l'abonnement.
                                          </span>
                                        ) : (
                                          <span style={{ fontSize: '11px', color: '#0d9488', marginTop: '4px', display: 'block' }}>
                                            🔒 Part agence calculée automatiquement (Montant total TTC - Parts intervenantes).
                                          </span>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>

                          {/* ── Supplément d'heures : Nouvelle interface exécutive & Message Déléguée ── */}
                          {(() => {
                            const cleanerCount = Math.max(1, Number(editFormData.nb_intervenants || editFormData.nb_personnel || 1));
                            const hasSupplement = Boolean(editFormData.has_supplement_heures);
                            const suppHours = toNumber(editFormData.supplement_heures_nombre ?? 0);
                            const baseServiceRate = getServiceBaseHourlyRate(editFormData.service, selectedDemande);
                            const suppRate = toNumber(editFormData.supplement_heures_tarif_horaire) || baseServiceRate;
                            const suppMontant = hasSupplement ? roundMoney(suppHours * suppRate * cleanerCount) : 0;
                            const encaissePar = editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence');
                            const currentStatutUi = editFormData.statut_paiement_ui || '';

                            const parts = asArray<PartRepartitionItem>(editFormData.parts_repartition, []);
                            const totalParts = parts.reduce((sum, p) => sum + toNumber(p.amount), 0);
                            const isFreeOrCancelled = currentStatutUi === 'intervention_gratuite' || currentStatutUi === 'facturation_annulee' || Boolean(editFormData.facturation_annulee);
                            const calculatedAgencyShare = isFreeOrCancelled ? 0 : Math.max(0, roundMoney(montantTTC - totalParts));
                            const effectivePartAgence = isFreeOrCancelled ? 0 : (toNumber(editFormData.part_agence) > 0 ? toNumber(editFormData.part_agence) : calculatedAgencyShare);

                            // Delegate identification
                            const delegatePart = parts.find((p: any) => p.is_delegate) || parts[0];
                            const delegateId = delegatePart?.profile_id;
                            const delegateObj = allProfils.find((a: any) => a.id === Number(delegateId)) || 
                                                selectedDemande?.profils_envoyes?.find((a: any) => a.id === Number(delegateId));
                            const delegateName = delegateObj?.full_name || (delegatePart as any)?.profile_name || (delegateId ? `Intervenante #${delegateId}` : 'la déléguée');

                            const isProfilPaye = currentStatutUi === 'profil_paye_client' || currentStatutUi === 'Profil payé / Client';
                            const isAgencePayee = currentStatutUi === 'agence_payee_client' || currentStatutUi === 'Agence payée / Client';
                            const encaisseParFdm = encaissePar === 'femme_de_menage';

                            const baseCA = Math.max(0, roundMoney(montantTTC - (hasSupplement ? suppMontant : 0)));

                            let recuAgence = 0;
                            let chezFdm = 0;

                            if (isFreeOrCancelled) {
                              recuAgence = 0;
                              chezFdm = 0;
                            } else if (isAgencePayee) {
                              if (hasSupplement && encaisseParFdm && suppMontant > 0) {
                                recuAgence = baseCA;
                                chezFdm = suppMontant;
                              } else {
                                recuAgence = montantTTC;
                                chezFdm = 0;
                              }
                            } else if (isProfilPaye) {
                              if (hasSupplement && encaissePar === 'agence' && suppMontant > 0) {
                                recuAgence = suppMontant;
                                chezFdm = baseCA;
                              } else {
                                recuAgence = 0;
                                chezFdm = montantTTC;
                              }
                            } else if (currentStatutUi === 'paye' || currentStatutUi === 'A jour' || editFormData.paiement === 'paye') {
                              recuAgence = montantTTC;
                              chezFdm = 0;
                            } else {
                              if (hasSupplement && encaissePar === 'agence' && suppMontant > 0) {
                                recuAgence = suppMontant;
                                chezFdm = 0;
                              } else if (hasSupplement && encaisseParFdm && suppMontant > 0) {
                                recuAgence = 0;
                                chezFdm = suppMontant;
                              } else {
                                recuAgence = 0;
                                chezFdm = 0;
                              }
                            }

                            const dues = computeDuesForPaymentAndSupplement(
                              currentStatutUi,
                              effectivePartAgence,
                              totalParts,
                              hasSupplement,
                              suppMontant,
                              encaissePar,
                              isFreeOrCancelled,
                              editFormData.profil_sera_paye,
                              editFormData.montant_profil_annulation
                            );
                            const totalARecuperer = dues.montant_profil_doit_agence;

                            let messageTitle = '';
                            let messageDetail = '';
                            let statusTag = '';

                            if (isProfilPaye) {
                              statusTag = "Profil payé / Client";
                              if (hasSupplement && encaissePar === 'agence' && suppMontant > 0) {
                                messageTitle = "Somme totale à récupérer chez la déléguée";
                                messageDetail = `Le client a réglé la prestation de base (${baseCA.toFixed(0)} DH) sur place à la déléguée (${delegateName}), et le supplément d'heures (${suppMontant.toFixed(0)} DH) a été encaissé directement par l'agence. L'agence doit donc récupérer le solde de sa part (${totalARecuperer.toFixed(0)} DH) auprès de la déléguée.`;
                              } else {
                                messageTitle = "Somme totale à récupérer chez la déléguée";
                                messageDetail = `Le client a réglé la totalité de la mission (${montantTTC.toFixed(0)} DH${hasSupplement ? ', supplément compris' : ''}) directement sur place à la déléguée (${delegateName}). L'agence doit récupérer sa part (${effectivePartAgence.toFixed(0)} DH) auprès d'elle.`;
                              }
                            } else if (isAgencePayee) {
                              statusTag = "Agence payée / Client";
                              if (hasSupplement && encaisseParFdm && suppMontant > 0) {
                                messageTitle = "Somme totale à récupérer chez la déléguée";
                                messageDetail = `Le client a payé la prestation de base (${baseCA.toFixed(0)} DH) à l'agence, mais a réglé le supplément d'heures (${suppMontant.toFixed(0)} DH) en espèces sur place à la déléguée (${delegateName}). L'agence doit récupérer ces ${suppMontant.toFixed(0)} DH auprès d'elle. Les parts des intervenantes (${totalParts.toFixed(0)} DH) restent dues par l'agence selon la procédure habituelle.`;
                              } else {
                                messageTitle = "Règlement déléguée";
                                messageDetail = `La totalité de la prestation (${montantTTC.toFixed(0)} DH${hasSupplement ? ', supplément inclus' : ''}) a été encaissée directement par l'agence. Rien à récupérer auprès de la déléguée (0 DH). Les parts des intervenantes (${totalParts.toFixed(0)} DH) restent dues par l'agence selon la procédure habituelle.`;
                              }
                            } else {
                              if (hasSupplement && encaisseParFdm && suppMontant > 0) {
                                messageTitle = "Somme totale à récupérer chez la déléguée";
                                statusTag = currentStatutUi || "Paiement en attente";
                                messageDetail = `Le supplément d'heures (${suppMontant.toFixed(0)} DH) a été encaissé en espèces sur place par la déléguée (${delegateName}).`;
                              } else {
                                messageTitle = "Règlement déléguée";
                                statusTag = currentStatutUi || "En attente";
                                messageDetail = `Aucune somme en espèces n'est à récupérer auprès de la déléguée pour le moment.`;
                              }
                            }

                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
                                {/* ── Bloc principal noir : Toggle et saisie ── */}
                                <div
                                  style={{
                                    background: '#0B111E',
                                    borderRadius: '14px',
                                    padding: '16px 20px',
                                    border: '1px solid #1E293B',
                                    color: '#FFFFFF'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div>
                                      <div style={{ fontSize: '15px', fontWeight: 700, color: '#FFFFFF', letterSpacing: '-0.2px' }}>
                                        Y a-t-il un supplément d'heures ?
                                      </div>
                                      <div style={{ fontSize: '12px', color: '#94A3B8', marginTop: '2px' }}>
                                        Heures ajoutées sur place par le client
                                      </div>
                                    </div>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', background: '#172033', padding: '3px', borderRadius: '8px', border: '1px solid #334155' }}>
                                      <button
                                        type="button"
                                        onClick={() => handleSupplementToggle(false)}
                                        style={{
                                          padding: '6px 16px',
                                          borderRadius: '6px',
                                          border: 'none',
                                          background: !hasSupplement ? '#334155' : 'transparent',
                                          color: !hasSupplement ? '#FFFFFF' : '#94A3B8',
                                          fontWeight: !hasSupplement ? 700 : 500,
                                          fontSize: '13px',
                                          cursor: 'pointer',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        Non
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSupplementToggle(true)}
                                        style={{
                                          padding: '6px 16px',
                                          borderRadius: '6px',
                                          border: 'none',
                                          background: hasSupplement ? '#00C853' : 'transparent',
                                          color: '#FFFFFF',
                                          fontWeight: hasSupplement ? 700 : 500,
                                          fontSize: '13px',
                                          cursor: 'pointer',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        Oui
                                      </button>
                                    </div>
                                  </div>

                                  {hasSupplement && (
                                    <div
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: '1fr 1fr 1.2fr',
                                        gap: '14px',
                                        marginTop: '16px',
                                        paddingTop: '16px',
                                        borderTop: '1px solid #1E293B'
                                      }}
                                    >
                                      <div>
                                        <label style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                                          HEURES SUPPL.
                                        </label>
                                        <input
                                          type="number"
                                          min={0.5}
                                          step={0.5}
                                          value={suppHours || ''}
                                          onChange={e => handleSupplementChange(toNumber(e.target.value), suppRate)}
                                          placeholder="0"
                                          style={{
                                            width: '100%',
                                            height: '42px',
                                            background: '#141E33',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#FFFFFF',
                                            textAlign: 'center',
                                            fontSize: '15px',
                                            fontWeight: 700,
                                            outline: 'none'
                                          }}
                                        />
                                      </div>

                                      <div>
                                        <label style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                                          PRIX / HEURE
                                        </label>
                                        <input
                                          type="number"
                                          min={0}
                                          step="any"
                                          value={suppRate || ''}
                                          onChange={e => handleSupplementChange(suppHours, toNumber(e.target.value))}
                                          placeholder="60"
                                          style={{
                                            width: '100%',
                                            height: '42px',
                                            background: '#141E33',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#FFFFFF',
                                            textAlign: 'center',
                                            fontSize: '15px',
                                            fontWeight: 700,
                                            outline: 'none'
                                          }}
                                        />
                                      </div>

                                      <div>
                                        <label style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                                          MONTANT SUPPL.
                                        </label>
                                        <div
                                          style={{
                                            height: '42px',
                                            background: 'rgba(5, 150, 105, 0.12)',
                                            border: '1.5px solid #059669',
                                            borderRadius: '8px',
                                            color: '#10B981',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: '15px',
                                            fontWeight: 800,
                                            gap: '4px'
                                          }}
                                        >
                                          <span>{suppMontant.toFixed(0)} DH</span>
                                          {cleanerCount > 1 && (
                                            <span style={{ fontSize: '11px', color: '#6EE7B7', fontWeight: 600 }}>
                                              ({cleanerCount} pers.)
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* ── Bloc secondaire noir : Qui encaisse ? ── */}
                                {hasSupplement && (
                                  <div
                                    style={{
                                      background: '#0B111E',
                                      borderRadius: '14px',
                                      padding: '16px 20px',
                                      border: '1px solid #1E293B',
                                      maxWidth: '560px',
                                      margin: '0 auto',
                                      width: '100%'
                                    }}
                                  >
                                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#FFFFFF', textAlign: 'center', marginBottom: '14px' }}>
                                      Qui encaisse les {suppMontant.toFixed(0)} DH en espèces ?
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                      <button
                                        type="button"
                                        onClick={() => handleSupplementEncaissementChange('femme_de_menage')}
                                        style={{
                                          padding: '12px 14px',
                                          borderRadius: '10px',
                                          background: encaissePar === 'femme_de_menage' ? '#0F2744' : '#141E33',
                                          border: encaissePar === 'femme_de_menage' ? '2px solid #0284C7' : '1px solid #334155',
                                          cursor: 'pointer',
                                          textAlign: 'left',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '4px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <UserIcon size={16} color={encaissePar === 'femme_de_menage' ? '#38BDF8' : '#94A3B8'} />
                                          <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#FFFFFF' }}>
                                            Femme de ménage
                                          </span>
                                        </div>
                                        <span style={{ fontSize: '11px', color: encaissePar === 'femme_de_menage' ? '#93C5FD' : '#64748B', lineHeight: '1.3' }}>
                                          Elle garde le cash → créance à réclamer
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleSupplementEncaissementChange('agence')}
                                        style={{
                                          padding: '12px 14px',
                                          borderRadius: '10px',
                                          background: encaissePar === 'agence' ? '#0F2744' : '#141E33',
                                          border: encaissePar === 'agence' ? '2px solid #0284C7' : '1px solid #334155',
                                          cursor: 'pointer',
                                          textAlign: 'left',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '4px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <Building2 size={16} color={encaissePar === 'agence' ? '#38BDF8' : '#94A3B8'} />
                                          <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#FFFFFF' }}>
                                            Agence
                                          </span>
                                        </div>
                                        <span style={{ fontSize: '11px', color: encaissePar === 'agence' ? '#93C5FD' : '#64748B', lineHeight: '1.3' }}>
                                          Cash direct en caisse → rien à réclamer
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* ── Bandeau récapitulatif 3 métriques : Total CA | Reçu agence | Chez la FDM ── */}
                                {hasSupplement && (
                                  <div
                                    style={{
                                      background: '#0B192C',
                                      border: '1px solid #1E3A5F',
                                      borderRadius: '12px',
                                      padding: '12px 24px',
                                      display: 'flex',
                                      justifyContent: 'space-around',
                                      alignItems: 'center',
                                      maxWidth: '460px',
                                      margin: '4px auto 0 auto',
                                      width: '100%',
                                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)'
                                    }}
                                  >
                                    <div style={{ textAlign: 'center' }}>
                                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', marginBottom: '2px' }}>Total CA</div>
                                      <div style={{ fontSize: '16px', fontWeight: 800, color: '#FFFFFF' }}>{montantTTC.toFixed(0)} DH</div>
                                    </div>
                                    <div style={{ width: '1px', height: '24px', background: '#1E3A5F' }} />
                                    <div style={{ textAlign: 'center' }}>
                                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', marginBottom: '2px' }}>Reçu agence</div>
                                      <div style={{ fontSize: '16px', fontWeight: 800, color: '#FFFFFF' }}>{recuAgence.toFixed(0)} DH</div>
                                    </div>
                                    <div style={{ width: '1px', height: '24px', background: '#1E3A5F' }} />
                                    <div style={{ textAlign: 'center' }}>
                                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', marginBottom: '2px' }}>Chez la FDM</div>
                                      <div style={{ fontSize: '16px', fontWeight: 800, color: '#FFFFFF' }}>{chezFdm.toFixed(0)} DH</div>
                                    </div>
                                  </div>
                                )}

                                {/* ── Message exécutif : Somme totale à récupérer chez la déléguée ── */}
                                {(hasSupplement || isProfilPaye || isAgencePayee) && (
                                  <div
                                    style={{
                                      background: totalARecuperer > 0 ? '#0B1528' : '#0B192C',
                                      border: totalARecuperer > 0 ? '1.5px solid #0284C7' : '1px solid #1E3A5F',
                                      borderRadius: '12px',
                                      padding: '14px 18px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '16px',
                                      flexWrap: 'wrap',
                                      boxShadow: totalARecuperer > 0 ? '0 4px 16px rgba(2, 132, 199, 0.15)' : 'none'
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: '240px' }}>
                                      <div
                                        style={{
                                          width: '38px',
                                          height: '38px',
                                          borderRadius: '10px',
                                          background: totalARecuperer > 0 ? 'rgba(2, 132, 199, 0.2)' : 'rgba(16, 185, 129, 0.15)',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          flexShrink: 0,
                                          marginTop: '2px'
                                        }}
                                      >
                                        {totalARecuperer > 0 ? (
                                          <Coins size={20} color="#38BDF8" />
                                        ) : (
                                          <CheckCircle size={20} color="#10B981" />
                                        )}
                                      </div>
                                      <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                          <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.2px' }}>
                                            {messageTitle}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: '11px',
                                              fontWeight: 700,
                                              padding: '2px 8px',
                                              borderRadius: '6px',
                                              background: '#1E293B',
                                              color: '#F1F5F9',
                                              border: '1px solid #334155',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '4px'
                                            }}
                                          >
                                            👑 {delegateName}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: '10.5px',
                                              fontWeight: 600,
                                              padding: '2px 7px',
                                              borderRadius: '5px',
                                              background: isProfilPaye ? 'rgba(245, 158, 11, 0.15)' : 'rgba(56, 189, 248, 0.15)',
                                              color: isProfilPaye ? '#FBBF24' : '#38BDF8',
                                            }}
                                          >
                                            {statusTag}
                                          </span>
                                        </div>
                                        <div style={{ fontSize: '12px', color: '#94A3B8', lineHeight: '1.4' }}>
                                          {messageDetail}
                                        </div>
                                      </div>
                                    </div>

                                    <div
                                      style={{
                                        textAlign: 'right',
                                        background: totalARecuperer > 0 ? 'rgba(2, 132, 199, 0.12)' : 'rgba(16, 185, 129, 0.1)',
                                        border: totalARecuperer > 0 ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(16, 185, 129, 0.25)',
                                        padding: '8px 16px',
                                        borderRadius: '10px',
                                        minWidth: '130px',
                                        flexShrink: 0
                                      }}
                                    >
                                      <div style={{ fontSize: '10.5px', fontWeight: 700, color: totalARecuperer > 0 ? '#38BDF8' : '#10B981', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        {totalARecuperer > 0 ? 'À récupérer' : 'Solde déléguée'}
                                      </div>
                                      <div style={{ fontSize: '20px', fontWeight: 800, color: totalARecuperer > 0 ? '#38BDF8' : '#10B981' }}>
                                        {totalARecuperer.toFixed(0)} DH
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>Profils intervenants</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const defaultRateType = getDefaultRateTypeForService(editFormData.service);
                                  const defaultHours = defaultRateType !== 'taux_forfaitaire' ? Number(editFormData.nb_heures || editFormData.duree || 4) : undefined;
                                  const defaultDays = defaultRateType === 'taux_forfaitaire' ? Number(editFormData.nb_jours || 1) : undefined;
                                  const defaultRateVal = defaultRateType === 'taux_horaire_standard'
                                    ? getServiceDefaultRate(editFormData.service, defaultRateType, defaultHours).rate
                                    : undefined;
                                  const defaultAmount = defaultRateVal !== undefined
                                    ? roundMoney((defaultRateType === 'taux_forfaitaire' ? defaultDays! : defaultHours!) * defaultRateVal)
                                    : 0;

                                  const nextParts: PartRepartitionItem[] = [
                                    ...partsRepartition,
                                    {
                                      profile_id: '',
                                      rate_type: defaultRateType,
                                      hours: defaultHours,
                                      days: defaultDays,
                                      rate_value: defaultRateVal,
                                      amount: defaultAmount,
                                      is_delegate: partsRepartition.length === 0
                                    }
                                  ];
                                  updatePartsAndAgency(nextParts);
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 14px', borderRadius: '8px', border: '1px solid #E2E8F0', background: 'white', fontSize: '12px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}
                              >
                                <Plus size={14} /> Ajouter un autre profil
                              </button>
                            </div>

                            {partsRepartition.map((line, idx) => {
                              const currentAgent = allProfils.find(p => p.id === Number(line.profile_id)) || (selectedDemande.profils_envoyes?.find((p: any) => p.id === Number(line.profile_id)));
                              const isCurrentInterne = currentAgent?.categorie === 'interne';

                              return (
                                <div key={`${line.profile_id}-${idx}`} style={{ padding: '16px', border: '1px solid #E2E8F0', borderRadius: '10px', backgroundColor: '#F8FAFC', marginBottom: '16px' }}>
                                  {/* First row of fields: Nom du profil, Déléguée, Type de taux, buttons */}
                                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', marginBottom: '12px' }}>
                                    <div style={{ flex: 2 }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                        Nom du profil
                                        {line.profile_id ? (
                                          isCurrentInterne ? (
                                            <span style={{ fontSize: '10px', fontWeight: 600, color: '#0369A1', background: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: '4px', padding: '1px 6px' }}>
                                              Interne
                                            </span>
                                          ) : (
                                            <span style={{ fontSize: '10px', fontWeight: 600, color: '#475569', background: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '4px', padding: '1px 6px' }}>
                                              Externe
                                            </span>
                                          )
                                        ) : null}
                                        {(line.is_delegate || partsRepartition.length === 1) && (
                                          <span style={{ fontSize: '10px', fontWeight: 600, color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '4px', padding: '1px 6px', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                            👑 Délégué
                                          </span>
                                        )}
                                      </label>
                                      <select
                                        value={line.profile_id}
                                        onChange={e => {
                                          const nextProfileId: number | '' = e.target.value ? parseInt(e.target.value, 10) : '';
                                          const newAgent = allProfils.find(p => p.id === Number(nextProfileId)) || (selectedDemande.profils_envoyes?.find((p: any) => p.id === Number(nextProfileId)));
                                          const nextIsInterne = newAgent?.categorie === 'interne';

                                          const next = [...partsRepartition];
                                          const updatedLine: PartRepartitionItem = { ...line, profile_id: nextProfileId };

                                          if (nextIsInterne) {
                                            updatedLine.rate_value = 0;
                                            updatedLine.amount = 0;
                                          } else {
                                            if (!updatedLine.rate_value || updatedLine.amount === 0) {
                                              if (updatedLine.rate_type === 'taux_forfaitaire') {
                                                const days = updatedLine.days || Number(editFormData.nb_jours || 1);
                                                updatedLine.days = days;
                                                updatedLine.rate_value = getServiceDefaultRate(editFormData.service, 'taux_forfaitaire').rate;
                                                updatedLine.amount = roundMoney(days * updatedLine.rate_value);
                                              } else {
                                                const hours = updatedLine.hours || Number(editFormData.nb_heures || editFormData.duree || 4);
                                                updatedLine.hours = hours;
                                                updatedLine.rate_value = getServiceDefaultRate(editFormData.service, updatedLine.rate_type || 'taux_horaire_standard', hours).rate;
                                                updatedLine.amount = roundMoney(hours * updatedLine.rate_value);
                                              }
                                            }
                                          }

                                          next[idx] = updatedLine;
                                          updatePartsAndAgency(next);
                                        }}
                                        className="edit-input"
                                        style={{ width: '100%' }}
                                      >
                                        <option value="">Sélectionner un profil...</option>
                                        {allProfils
                                          .filter(p => {
                                            if (p.id === line.profile_id) return true;
                                            if (p.is_blacklisted || p.statut === 'blacklist' || p.statut === 'desactive' || p.is_archived) return false;
                                            return true;
                                          })
                                          .map(p => (
                                            <option key={p.id} value={p.id}>
                                              {p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() || `Profil #${p.id}`} ({p.categorie === 'interne' ? 'Interne' : 'Externe'})
                                            </option>
                                          ))}
                                      </select>
                                      {/* Message sous le nom du profil délégué */}
                                      {(() => {
                                        const isDelegate = Boolean(line.is_delegate) || partsRepartition.length === 1;
                                        if (!isDelegate) return null;

                                        const agent = allProfils.find(p => p.id === Number(line.profile_id)) || (selectedDemande.profils_envoyes?.find((p: any) => p.id === Number(line.profile_id)));
                                        const profileName = agent ? (agent.full_name || `${agent.first_name || ''} ${agent.last_name || ''}`.trim() || `Profil #${line.profile_id}`) : (line.profile_id ? `Profil #${line.profile_id}` : 'Le profil');
                                        const isProfilPayeClient = editFormData.statut_paiement_ui === 'profil_paye_client';
                                        const isAgencePayeeClient = editFormData.statut_paiement_ui === 'agence_payee_client';

                                        const hasSupplement = Boolean(editFormData.has_supplement_heures);
                                        const supplementMontant = hasSupplement ? toNumber(editFormData.supplement_heures_montant) : 0;
                                        const encaissePar = editFormData.supplement_encaisse_par || (editFormData.supplement_heures_recupere_especes ? 'femme_de_menage' : 'agence');

                                        const dues = computeDuesForPaymentAndSupplement(
                                          editFormData.statut_paiement_ui,
                                          toNumber(editFormData.part_agence),
                                          partsRepartition.reduce((sum, p) => sum + toNumber(p.amount), 0),
                                          hasSupplement,
                                          supplementMontant,
                                          encaissePar,
                                          Boolean(editFormData.facturation_annulee || editFormData.statut_paiement_ui === 'facturation_annulee' || editFormData.statut_paiement_ui === 'intervention_gratuite'),
                                          editFormData.profil_sera_paye,
                                          editFormData.montant_profil_annulation
                                        );

                                        const aRecuperer = dues.montant_profil_doit_agence;

                                        if (!isProfilPayeClient && (!isAgencePayeeClient || aRecuperer <= 0)) {
                                          return null;
                                        }

                                        const baseMontantInitial = toNumber(editFormData.montant_initial) > 0
                                          ? toNumber(editFormData.montant_initial)
                                          : (hasSupplement && supplementMontant > 0 ? Math.max(0, roundMoney(montantTTC - supplementMontant)) : montantTTC);

                                        let montantEncaisseSurPlace = 0;
                                        if (isProfilPayeClient) {
                                          montantEncaisseSurPlace = (hasSupplement && encaissePar === 'agence') ? baseMontantInitial : montantTTC;
                                        } else if (isAgencePayeeClient) {
                                          montantEncaisseSurPlace = aRecuperer;
                                        }

                                        return (
                                          <div style={{ marginTop: '8px', padding: '8px 12px', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', fontSize: '12px', color: '#166534', lineHeight: '1.4' }}>
                                            {isProfilPayeClient ? (
                                              hasSupplement && encaissePar === 'agence' && supplementMontant > 0 ? (
                                                <>
                                                  <div>
                                                    <strong>{profileName}</strong> a encaissé la prestation de base sur place (<strong>{montantEncaisseSurPlace.toFixed(2).replace('.', ',')} DH</strong>).
                                                  </div>
                                                  <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#15803D' }}>
                                                    Solde part agence à reverser : <strong>{aRecuperer.toFixed(2).replace('.', ',')} DH</strong> (déduction faite des {supplementMontant.toFixed(0)} DH de supplément encaissés par l'agence).
                                                  </div>
                                                </>
                                              ) : (
                                                <>
                                                  <div>
                                                    <strong>{profileName}</strong> a le montant de <strong>{aRecuperer.toFixed(2).replace('.', ',')} DH</strong> comme part de l’agence.
                                                  </div>
                                                  <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#15803D' }}>
                                                    Montant récupéré sur place : <strong>{montantEncaisseSurPlace.toFixed(2).replace('.', ',')} DH</strong>
                                                  </div>
                                                </>
                                              )
                                            ) : (
                                              <>
                                                <div>
                                                  <strong>{profileName}</strong> a encaissé le supplément d'heures en espèces sur place (<strong>{supplementMontant.toFixed(2).replace('.', ',')} DH</strong>).
                                                </div>
                                                <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#15803D' }}>
                                                  Montant à reverser à l'agence : <strong>{aRecuperer.toFixed(2).replace('.', ',')} DH</strong>
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        );
                                      })()}
                                    </div>

                                    <div style={{ flex: 1 }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px', display: 'block' }}>
                                        Déléguée
                                      </label>
                                      {(() => {
                                        const isSingle = partsRepartition.length === 1;
                                        const hasOtherDelegate = partsRepartition.some((p, i) => i !== idx && p.is_delegate);
                                        const isChecked = Boolean(line.is_delegate) || isSingle;
                                        const isDisabled = isSingle || (!isChecked && hasOtherDelegate);

                                        return (
                                          <label
                                            style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '8px',
                                              padding: '0 12px',
                                              height: '38px',
                                              background: isChecked ? '#F0FDF4' : (isDisabled ? '#F1F5F9' : '#FFFFFF'),
                                              border: `1px solid ${isChecked ? '#86EFAC' : (isDisabled ? '#E2E8F0' : '#CBD5E1')}`,
                                              borderRadius: '8px',
                                              cursor: isDisabled ? 'not-allowed' : 'pointer',
                                              opacity: isDisabled && !isChecked ? 0.6 : 1,
                                              userSelect: 'none'
                                            }}
                                            title={
                                              isSingle
                                                ? "Délégué unique par défaut"
                                                : isDisabled
                                                  ? "Un autre profil est déjà désigné comme délégué"
                                                  : "Désigner ce profil comme délégué"
                                            }
                                          >
                                            <input
                                              type="checkbox"
                                              checked={isChecked}
                                              disabled={isDisabled}
                                              onChange={(e) => {
                                                if (isSingle) return;
                                                const willBeDelegate = e.target.checked;
                                                const next = partsRepartition.map((p, i) => ({
                                                  ...p,
                                                  is_delegate: i === idx ? willBeDelegate : false
                                                }));
                                                updatePartsAndAgency(next);
                                              }}
                                              style={{ width: '16px', height: '16px', cursor: isDisabled ? 'not-allowed' : 'pointer', accentColor: '#059669' }}
                                            />
                                            <span style={{ fontSize: '13px', fontWeight: 600, color: isChecked ? '#166534' : '#475569' }}>
                                              Déléguée
                                            </span>
                                          </label>
                                        );
                                      })()}
                                    </div>

                                    <div style={{ flex: 2 }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px', display: 'block' }}>Type de taux</label>
                                      <select
                                        value={line.rate_type || 'taux_horaire_standard'}
                                        disabled={isCurrentInterne}
                                        onChange={e => {
                                          if (isCurrentInterne) return;
                                          const nextType = e.target.value as any;
                                          const next = [...partsRepartition];
                                          const updatedLine = { ...line, rate_type: nextType };

                                          if (nextType === 'taux_forfaitaire') {
                                            updatedLine.days = updatedLine.days || Number(editFormData.nb_jours || 1);
                                            updatedLine.hours = undefined;
                                            updatedLine.rate_value = undefined;
                                            updatedLine.amount = 0;
                                          } else if (nextType === 'taux_horaire_standard') {
                                            updatedLine.hours = updatedLine.hours || Number(editFormData.nb_heures || editFormData.duree || 4);
                                            updatedLine.days = undefined;
                                            updatedLine.rate_value = getServiceDefaultRate(editFormData.service, nextType, updatedLine.hours).rate;
                                            updatedLine.amount = roundMoney((updatedLine.hours || 0) * updatedLine.rate_value);
                                          } else if (nextType === 'taux_horaire_exceptionnel') {
                                            updatedLine.hours = updatedLine.hours || Number(editFormData.nb_heures || editFormData.duree || 4);
                                            updatedLine.days = undefined;
                                            updatedLine.rate_value = undefined;
                                            updatedLine.amount = 0;
                                          }

                                          next[idx] = updatedLine;
                                          updatePartsAndAgency(next);
                                        }}
                                        className="edit-input"
                                        style={{
                                          width: '100%',
                                          ...(isCurrentInterne ? { background: '#E2E8F0', color: '#64748B', cursor: 'not-allowed' } : {})
                                        }}
                                      >
                                        <option value="taux_horaire_standard" disabled={!hasPermission(user, 'application_taux_horaire_standard')}>
                                          Taux horaire standard {!hasPermission(user, 'application_taux_horaire_standard') && '🔒'}
                                        </option>
                                        <option value="taux_horaire_exceptionnel" disabled={!hasPermission(user, 'taux_horaire_exceptionnel')}>
                                          Taux horaire exceptionnel {!hasPermission(user, 'taux_horaire_exceptionnel') && '🔒'}
                                        </option>
                                        <option value="taux_forfaitaire" disabled={!hasPermission(user, 'taux_forfaitaire')}>
                                          Taux forfaitaire {!hasPermission(user, 'taux_forfaitaire') && '🔒'}
                                        </option>
                                      </select>
                                    </div>

                                    {partsRepartition.length > 1 && (
                                      <div style={{ display: 'flex', alignItems: 'flex-end', height: '38px', marginTop: '19px' }}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const f = partsRepartition.filter((_, i) => i !== idx);
                                            if (f.length === 1) f[0] = { ...f[0], is_delegate: true };
                                            updatePartsAndAgency(f);
                                          }}
                                          style={{
                                            height: '38px',
                                            width: '38px',
                                            borderRadius: '8px',
                                            border: '1px solid #FCA5A5',
                                            background: 'white',
                                            color: '#DC2626',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            transition: 'all 0.2s'
                                          }}
                                          title="Supprimer ce profil"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {/* Second row of fields: duration, unit price, total */}
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', alignItems: 'flex-end' }}>
                                    {line.rate_type === 'taux_forfaitaire' ? (
                                      <>
                                        <div>
                                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', marginBottom: '4px' }}>Nombre de jours</label>
                                          <input
                                            type="number"
                                            min={1}
                                            value={line.days || ''}
                                            onChange={e => {
                                              const val = Number(e.target.value);
                                              const next = [...partsRepartition];
                                              const updatedLine = { ...line, days: val };
                                              if (isCurrentInterne) {
                                                updatedLine.rate_value = 0;
                                                updatedLine.amount = 0;
                                              } else {
                                                updatedLine.amount = roundMoney(val * (updatedLine.rate_value || 0));
                                              }
                                              next[idx] = updatedLine;
                                              updatePartsAndAgency(next);
                                            }}
                                            className="edit-input"
                                            style={{ width: '100%' }}
                                          />
                                        </div>
                                        <div>
                                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', marginBottom: '4px' }}>Prix forfaitaire (MAD)</label>
                                          <input
                                            type="number"
                                            value={isCurrentInterne ? 0 : (line.rate_value || '')}
                                            disabled={isCurrentInterne}
                                            onChange={e => {
                                              if (isCurrentInterne) return;
                                              const val = Number(e.target.value);
                                              const next = [...partsRepartition];
                                              const updatedLine = { ...line, rate_value: val };
                                              updatedLine.amount = roundMoney((updatedLine.days || 1) * val);
                                              next[idx] = updatedLine;
                                              updatePartsAndAgency(next);
                                            }}
                                            className="edit-input"
                                            style={{
                                              width: '100%',
                                              ...(isCurrentInterne ? { background: '#E2E8F0', color: '#64748B', cursor: 'not-allowed' } : {})
                                            }}
                                            required={!isCurrentInterne}
                                          />
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div>
                                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', marginBottom: '4px' }}>Nombre d'heures</label>
                                          <input
                                            type="number"
                                            min={0.5}
                                            step={0.5}
                                            value={line.hours || ''}
                                            onChange={e => {
                                              const val = Number(e.target.value);
                                              const next = [...partsRepartition];
                                              const updatedLine = { ...line, hours: val };

                                              if (isCurrentInterne) {
                                                updatedLine.rate_value = 0;
                                                updatedLine.amount = 0;
                                                next[idx] = updatedLine;
                                                updatePartsAndAgency(next);
                                              } else {
                                                if (updatedLine.rate_type === 'taux_horaire_standard') {
                                                  updatedLine.rate_value = getServiceDefaultRate(editFormData.service, 'taux_horaire_standard', val).rate;
                                                }

                                                updatedLine.amount = roundMoney(val * (updatedLine.rate_value || 0));
                                                next[idx] = updatedLine;

                                                if (partsRepartition.length === 1 && val > 0) {
                                                  lastRecalculatedDurationRef.current = val;
                                                  recalculatePriceAndSharesForDuration(val, editFormData, next);
                                                } else {
                                                  updatePartsAndAgency(next);
                                                }
                                              }
                                            }}
                                            className="edit-input"
                                            style={{ width: '100%' }}
                                          />
                                        </div>
                                        <div>
                                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', marginBottom: '4px' }}>
                                            Prix par heure (MAD) {!isCurrentInterne && line.rate_type === 'taux_horaire_exceptionnel' && <span style={{ color: '#dc2626' }}>*</span>}
                                          </label>
                                          <input
                                            type="number"
                                            value={isCurrentInterne ? 0 : (line.rate_value || '')}
                                            onChange={e => {
                                              if (isCurrentInterne) return;
                                              const val = Number(e.target.value);
                                              const next = [...partsRepartition];
                                              const updatedLine = { ...line, rate_value: val };
                                              updatedLine.amount = roundMoney((updatedLine.hours || 0) * val);
                                              next[idx] = updatedLine;
                                              updatePartsAndAgency(next);
                                            }}
                                            disabled={isCurrentInterne || line.rate_type === 'taux_horaire_standard'}
                                            className="edit-input"
                                            style={{
                                              width: '100%',
                                              ...((isCurrentInterne || line.rate_type === 'taux_horaire_standard') ? { background: '#E2E8F0', color: '#64748B', cursor: 'not-allowed' } : {})
                                            }}
                                            required={!isCurrentInterne && line.rate_type === 'taux_horaire_exceptionnel'}
                                          />
                                        </div>
                                      </>
                                    )}
                                    <div>
                                      <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', marginBottom: '4px' }}>Montant total (MAD)</label>
                                      {(editFormData.statut_paiement_ui === 'intervention_gratuite' || editFormData.statut_paiement_ui === 'facturation_annulee' || Boolean(editFormData.facturation_annulee)) ? (
                                        <input
                                          type="number"
                                          value={line.amount ?? ''}
                                          disabled={!editFormData.profil_sera_paye}
                                          onChange={e => {
                                            const val = e.target.value === '' ? 0 : Number(e.target.value);
                                            const next = [...partsRepartition];
                                            next[idx] = { ...line, amount: val };
                                            updatePartsAndAgency(next);
                                          }}
                                          className="edit-input"
                                          style={{
                                            width: '100%',
                                            ...(!editFormData.profil_sera_paye ? { background: '#E2E8F0', color: '#64748B', cursor: 'not-allowed' } : {})
                                          }}
                                        />
                                      ) : (
                                        <div style={{ padding: '0 12px', background: isCurrentInterne ? '#E2E8F0' : '#F1F5F9', borderRadius: '8px', border: '1px solid #CBD5E1', display: 'flex', alignItems: 'center', height: '38px', fontSize: '14px', fontWeight: 700, color: isCurrentInterne ? '#64748B' : '#0F172A' }}>
                                          {toNumber(line.amount).toFixed(2)}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {isCurrentInterne && (
                                    <div style={{ marginTop: '10px', fontSize: '12px', color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD', padding: '6px 12px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span>ℹ️</span>
                                      <span><strong>Profil interne</strong> : fait partie de l’agence (part profil = <strong>0,00 DH</strong>, l’intégralité revient à l’agence).</span>
                                    </div>
                                  )}

                                  {line.created_at && (
                                    <div style={{ marginTop: '12px', fontSize: '12px', color: '#64748B', paddingTop: '8px', borderTop: '1px dashed #E2E8F0' }}>
                                      Part ajoutée le <strong>{line.created_at}</strong> par <strong>{line.created_by_name || 'Système'}</strong>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {(() => {
                            const isFreeOrCancelled = editFormData.statut_paiement_ui === 'intervention_gratuite' || editFormData.statut_paiement_ui === 'facturation_annulee' || Boolean(editFormData.facturation_annulee);
                            const tp = partsRepartition.reduce((a, p) => a + toNumber(p.amount), 0);
                            
                            const isAbonnement = editFormData.frequency === 'abonnement';
                            if (isAbonnement) {
                              const parentId = editFormData.parent_demande || selectedDemande.parent_demande || selectedDemande.id;
                              const parentDemande = getParentDemande(parentId, selectedDemande!);
                              const parentPrice = (Number(selectedDemande.id) === Number(parentId))
                                ? montantTTC
                                : (parentDemande ? toNumber(parentDemande.prix) : 0);
                                
                              const subscriptionDemandes = getSubscriptionDemandes(parentId);
                              const otherDemandsProfilesTotal = subscriptionDemandes.filter(d => Number(d.id) !== Number(selectedDemande.id)).reduce((sum, d) => {
                                const parts = d.parts_repartition || d.formulaire_data?.facturation?.parts_repartition || [];
                                return sum + parts.reduce((s: number, p: any) => s + toNumber(p.amount), 0);
                              }, 0);
                              
                              const currentDemandProfilesTotal = tp;
                              const totalProfilesTotal = currentDemandProfilesTotal + otherDemandsProfilesTotal;
                              const remainingAgencyShare = parentPrice - totalProfilesTotal;
                              
                              const ok = remainingAgencyShare >= -0.01;
                              
                              if (editFormData.parent_demande) {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', borderRadius: '12px', border: '1px solid #A7F3D0', background: '#ECFDF5' }}>
                                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#065f46', borderBottom: '1px dashed #A7F3D0', paddingBottom: '8px', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <span>Session d'abonnement — Répartition validée</span>
                                      <span style={{ fontSize: '12px', background: '#D1FAE5', color: '#065F46', padding: '2px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                        ✓ Automatique
                                      </span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', fontSize: '13px', color: '#374151' }}>
                                      <div>Montant séance (TTC) : <strong>{montantTTC.toFixed(2)} MAD</strong></div>
                                      <div>Parts profils (cette séance) : <strong>{currentDemandProfilesTotal.toFixed(2)} MAD</strong></div>
                                      <div>Part agence restante (abonnement) : <strong style={{ color: '#059669', fontSize: '14px' }}>{Math.max(0, remainingAgencyShare).toFixed(2)} MAD</strong></div>
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#047857', fontWeight: 500 }}>
                                      ✓ Les parts de cette intervention sont automatiquement équilibrées et validées.
                                    </div>
                                  </div>
                                );
                              }
                              
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', borderRadius: '12px', border: `1px solid ${ok ? '#A7F3D0' : '#FECACA'}`, background: ok ? '#ECFDF5' : '#FEF2F2' }}>
                                  <div style={{ fontSize: '14px', fontWeight: 700, color: ok ? '#065f46' : '#991b1b', borderBottom: `1px dashed ${ok ? '#A7F3D0' : '#FCA5A5'}`, paddingBottom: '8px', marginBottom: '4px' }}>
                                    Contrat d'abonnement — Suivi global de la part agence
                                  </div>
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px', color: '#374151' }}>
                                    <div>Commission initiale (TTC 1ère prest.) : <strong>{parentPrice.toFixed(2)} MAD</strong></div>
                                    <div>Parts profils (autres sessions) : <strong>{otherDemandsProfilesTotal.toFixed(2)} MAD</strong></div>
                                    <div>Parts profils (cette session) : <strong>{currentDemandProfilesTotal.toFixed(2)} MAD</strong></div>
                                    <div>Part agence restante : <strong style={{ color: ok ? '#059669' : '#DC2626', fontSize: '14px' }}>{Math.max(0, remainingAgencyShare).toFixed(2)} MAD</strong></div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 600, color: ok ? '#059669' : '#DC2626' }}>
                                      {ok ? '✓ Répartition validée automatiquement' : '⚠ Répartition incorrecte : les parts des profils dépassent la commission initiale !'}
                                    </span>
                                  </div>
                                </div>
                              );
                            }

                            const target = isFreeOrCancelled
                              ? (editFormData.profil_sera_paye ? toNumber(editFormData.montant_profil_annulation) : 0)
                              : toNumber(montantTTC);
                            const currentPartAgence = isFreeOrCancelled ? 0 : roundMoney(montantTTC - tp);
                            const tr = tp + currentPartAgence;
                            const r = target - tr;
                            const ok = Math.abs(r) < 0.01;
                            return (
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: '10px', border: `1px solid ${ok ? '#A7F3D0' : '#FECACA'}`, background: ok ? '#ECFDF5' : '#FEF2F2' }}>
                                <div style={{ display: 'flex', gap: '24px', fontSize: '13px' }}>
                                  <span>Total profils : <strong>{tp.toFixed(2)} MAD</strong></span>
                                  <span>Part agence : <strong style={{ color: '#059669' }}>{currentPartAgence.toFixed(2)} MAD</strong></span>
                                  <span>Total réparti : <strong>{tr.toFixed(2)} MAD</strong></span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#059669' }}>
                                    ✓ Répartition validée automatiquement
                                  </span>
                                </div>
                              </div>
                            );
                          })()}

                            </div>
                          </div>
                        )}
                      </div>

                      {/* ── Notes ── */}
                      <div className="form-grid-2 gap-4">
                        <div className="form-group">
                          <label>Note commercial</label>
                          <textarea value={editFormData.note_commercial} onChange={e => setEditFormData({ ...editFormData, note_commercial: e.target.value })} className="edit-textarea" rows={3} placeholder="Notes du commercial..." />
                          <button type="button" className="btn btn-outline btn-xs mt-2" style={{ width: 'fit-content', padding: '4px 20px', fontSize: '12px' }} onClick={async () => { try { await updateDemande(selectedDemande.id, { note_commercial: editFormData.note_commercial }); markNoteAsRead(selectedDemande.id, 'commercial', editFormData.note_commercial); addToast('Note commerciale enregistrée', 'success'); fetchData(); } catch { addToast("Erreur lors de l'enregistrement", 'error'); } }}>Entrer</button>
                        </div>
                        <div className="form-group">
                          <label>Note opération</label>
                          <textarea value={editFormData.note_operationnel} onChange={e => setEditFormData({ ...editFormData, note_operationnel: e.target.value })} className="edit-textarea" rows={3} placeholder="Notes opérationnelles..." />
                          <button type="button" className="btn btn-outline btn-xs mt-2" style={{ width: 'fit-content', padding: '4px 20px', fontSize: '12px' }} onClick={async () => { try { await updateDemande(selectedDemande.id, { note_operationnel: editFormData.note_operationnel }); markNoteAsRead(selectedDemande.id, 'operationnel', editFormData.note_operationnel); addToast('Note opérationnelle enregistrée', 'success'); fetchData(); } catch { addToast("Erreur lors de l'enregistrement", 'error'); } }}>Entrer</button>
                        </div>
                      </div>

                      {/* ── WhatsApp ── */}
                      <div className="whatsapp-toggle-card">
                        <div className="flex items-center gap-4">
                          <label className="switch"><input type="checkbox" checked={editFormData.envoyer_whatsapp} onChange={e => setEditFormData({ ...editFormData, envoyer_whatsapp: e.target.checked, regenerer_devis: e.target.checked })} /><span className="slider round" /></label>
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2 text-teal-dark fw-bold"><MessageSquare size={18} />Régénérer le devis et renvoyer au client via WhatsApp</div>
                            <p className="text-xs text-muted">Le devis sera régénéré et envoyé automatiquement au numéro WhatsApp du client.</p>
                          </div>
                        </div>
                      </div>
                        </div>
                      </fieldset>
                    )}
                  </div>

                  <div className="agency-block agency-block-history">
                    <button type="button" className="agency-collapse-btn" onClick={() => setShowHistorySection(!showHistorySection)}>
                      <span>Historique des actions ({auditLogs.length})</span>
                      {showHistorySection ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {showHistorySection && (
                      <div className="history-list">
                        {loadingAuditLogs ? (
                          <p className="text-sm text-muted">Chargement...</p>
                        ) : auditLogs.length === 0 ? (
                          <p className="text-sm text-muted">Aucune action enregistrée.</p>
                        ) : (
                          auditLogs.slice(0, 10).map((log) => {
                            const changedSummary = getAuditChangedFieldsSummary(log);
                            return (
                              <div key={log.id} className="history-item">
                                <div>
                                  <p className="history-title">{auditActionLabel(log.action)}</p>
                                  <div style={{ margin: '4px 0' }}>
                                    <span className={`badge ${log.user_name ? 'badge-teal' : 'badge-gray'}`} style={{ fontSize: '11px' }}>
                                      {log.user_name || 'Système'}
                                    </span>
                                  </div>
                                  {changedSummary && <p className="history-meta">Champs modifies : {changedSummary}</p>}
                                </div>
                                <span className="history-date">{new Date(log.timestamp).toLocaleString('fr-FR')}</span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </form>
              ) : (
                <>
                  <div className="detail-section">
                    <h3>Informations Client</h3>
                    <div className="detail-grid">
                      <div className="detail-item"><span>Nom:</span> {selectedDemande.client_name || selectedDemande.formulaire_data?.nom || '—'}</div>
                      <div className="detail-item">
                        <span>Téléphone:</span> {selectedDemande.client_phone || selectedDemande.formulaire_data?.whatsapp_phone || '—'}
                        {selectedDemande.source === 'backoffice' && <span className="badge badge-orange ms-1" style={{ fontSize: '9px', padding: '0px 4px' }}>BO</span>}
                      </div>
                      <div className="detail-item"><span>Email:</span> {selectedDemande.client_detail?.email || '—'}</div>
                      <div className="detail-item"><span>Ville:</span> {selectedDemande.neighborhood_city}</div>
                      <div className="detail-item"><span>Segment:</span> {selectedDemande.segment.toUpperCase()}</div>
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Détails Prestation</h3>
                    <div className="detail-grid">
                      <div className="detail-item"><span>Service:</span> {selectedDemande.service}</div>
                      <div className="detail-item"><span>Date:</span> {(() => { const sd = getDemandeStartDate(selectedDemande); return sd ? new Date(sd).toLocaleDateString('fr-FR') : '—'; })()}</div>
                      <div className="detail-item"><span>Heures:</span> {selectedDemande.nb_heures || selectedDemande.formulaire_data?.duree || selectedDemande.formulaire_data?.nb_heures || '—'}h</div>
                      <div className="detail-item"><span>Fréquence:</span> {selectedDemande.frequency_label || (selectedDemande.frequency === 'oneshot' ? 'Une fois' : 'Abonnement')}</div>
                      <div className="detail-item"><span>Avec produit:</span> {selectedDemande.service.toLowerCase().includes('bureaux') ? (selectedDemande.avec_produit ? 'Oui' : 'Non') : (selectedDemande.avec_produit ? `Oui (${selectedDemande.tarif_produit} MAD)` : 'Non')}</div>
                    </div>
                  </div>

                  <div className="detail-section">
                    <h3>Paiement & Statut</h3>
                    <div className="detail-grid">
                      <div className="detail-item"><span>Total:</span> {selectedDemande.prix} MAD</div>
                      <div className="detail-item"><span>Mode:</span> {selectedDemande.mode_paiement_label || selectedDemande.mode_paiement}</div>
                      <div className="detail-item"><span>Statut paie:</span> {(() => {
                        const facturation = selectedDemande.formulaire_data?.facturation || {};
                        const statutUi = facturation.statut_paiement_ui || getPaymentUiValue(selectedDemande.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
                        const option = PAYMENT_STATUS_OPTIONS.find(o => o.value === statutUi);
                        return option ? option.label : (selectedDemande.statut_paiement_label || selectedDemande.statut_paiement || 'Non payé');
                      })()}</div>
                      <div className="detail-item"><span>CAO:</span> {selectedDemande.cao === true ? 'Confirmé' : selectedDemande.cao === 'reporte' ? 'Reporté' : 'Non confirmé'}</div>
                    </div>
                  </div>

                  {(selectedDemande.note_commercial || selectedDemande.note_operationnel) && (
                    <div className="detail-section">
                      <h4 className="detail-section-title">Notes Agence</h4>
                      {selectedDemande.note_commercial && (
                        <div className="note-item mb-4">
                          <label className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1 block">Note commerciale</label>
                          <p className="note-text">{selectedDemande.note_commercial}</p>
                        </div>
                      )}
                      {selectedDemande.note_operationnel && (
                        <div className="note-item">
                          <label className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1 block">Note opération</label>
                          <p className="note-text">{selectedDemande.note_operationnel}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="detail-section mt-6 border-t pt-6 mb-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: '#6b7280', letterSpacing: '0.08em' }}>Historique des documents</h3>
                      {selectedDemande.documents && selectedDemande.documents.length > 0 && (
                        <span className="text-xs px-2 py-0.5 bg-teal-50 text-teal-700 rounded-full border border-teal-100 font-medium">{selectedDemande.documents.length} fichier{selectedDemande.documents.length > 1 ? 's' : ''}</span>
                      )}
                    </div>
                    {selectedDemande.documents && selectedDemande.documents.length > 0 ? (
                      <div className="space-y-2">
                        {selectedDemande.documents.map((doc: any) => {
                          const createdAt = doc.created_at ? new Date(doc.created_at.replace(' ', 'T')).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                          const isDevis = doc.type_document === 'devis';
                          const fileName = doc.nom || (isDevis ? 'Devis PDF' : 'Récapitulatif PNG');
                          const handleOpen = async () => {
                            if (!doc.download_url) return;
                            try {
                              addToast('Chargement du document...', 'info');
                              const { blobUrl } = await fetchSecureDocBlob(doc.download_url);
                              setShowPreviewModal({ url: blobUrl, type: isDevis ? 'devis' : 'png', name: fileName, demandeId: selectedDemande.id });
                            } catch { addToast('Erreur lors du chargement', 'error'); }
                          };
                          const handleDownload = async () => {
                            if (!doc.download_url) return;
                            try {
                              const { blobUrl } = await fetchSecureDocBlob(doc.download_url);
                              const a = document.createElement('a');
                              a.href = blobUrl;
                              a.download = fileName;
                              a.click();
                              URL.revokeObjectURL(blobUrl);
                            } catch { addToast('Erreur lors du téléchargement', 'error'); }
                          };
                          return (
                            <div key={doc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: '8px', border: '1px solid #e5e7eb', background: '#f9fafb', gap: '12px', transition: 'background 0.15s' }}
                              onMouseEnter={e => (e.currentTarget.style.background = '#f0fdf4')}
                              onMouseLeave={e => (e.currentTarget.style.background = '#f9fafb')}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                                <div style={{ width: 36, height: 36, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: isDevis ? '#fee2e2' : '#ccfbf1' }}>
                                  {isDevis ? <FileText size={18} style={{ color: '#ef4444' }} /> : <FileText size={18} style={{ color: '#0d9488' }} />}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <p style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>{fileName}</p>
                                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: isDevis ? '#fee2e2' : '#ccfbf1', color: isDevis ? '#ef4444' : '#0d9488', letterSpacing: '0.05em', textTransform: 'uppercase', flexShrink: 0 }}>{isDevis ? 'PDF' : 'PNG'}</span>
                                  </div>
                                  <p style={{ fontSize: 11, color: '#9ca3af', margin: '2px 0 0 0' }}>Généré le {createdAt}</p>
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                                <button onClick={handleOpen} title="Aperçu"
                                  style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, border: '1px solid #d1d5db', background: 'white', color: '#0d9488', cursor: 'pointer', transition: 'all 0.15s' }}
                                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#f0fdf4'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#0d9488'; }}
                                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'white'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#d1d5db'; }}
                                >
                                  <Eye size={15} />
                                </button>
                                <button onClick={handleDownload} title="Télécharger"
                                  style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, border: '1px solid #d1d5db', background: 'white', color: '#475569', cursor: 'pointer', transition: 'all 0.15s' }}
                                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#f8fafc'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#94a3b8'; }}
                                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'white'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#d1d5db'; }}
                                >
                                  <Download size={15} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 14px', borderRadius: 8, border: '1px dashed #e5e7eb', background: '#fafafa' }}>
                        <FileText size={18} style={{ color: '#d1d5db', flexShrink: 0 }} />
                        <p style={{ fontSize: 13, color: '#9ca3af', margin: 0, fontStyle: 'italic' }}>Aucun document généré pour cette demande.</p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="sheet-footer flex justify-between bg-white border-t p-6">
              {selectedDemande.statut === 'en_attente' && isEditing ? (
                <div className="flex justify-between w-full items-center">
                  <button className="btn transition-all" style={{ border: '1px solid #e2e8f0', backgroundColor: 'transparent', color: '#0f766e', fontWeight: 500, padding: '8px 24px', borderRadius: '4px' }} onClick={() => setIsEditing(false)}>
                    Annuler
                  </button>
                  <div className="flex gap-3">
                    <button className="btn transition-all flex items-center gap-2" style={{ backgroundColor: '#f1f5f9', color: '#0f766e', fontWeight: 500, padding: '8px 16px', borderRadius: '4px', border: 'none' }} onClick={() => handlePreviewDocument(isDevisRequired(selectedDemande) ? 'devis' : 'png')}>
                      <Eye size={16} /> Aperçu du {isDevisRequired(selectedDemande) ? 'Devis' : 'Récapitulatif'}
                    </button>
                    <button className="btn flex items-center gap-2" style={{ backgroundColor: '#0f766e', color: 'white', fontWeight: 500, padding: '8px 24px', borderRadius: '4px', border: 'none' }} onClick={handleUpdate}>
                      <Save size={16} /> Enregistrer
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    {isEditing ? (
                      <button className="btn btn-secondary flex items-center gap-2 border bg-white" onClick={() => handlePreviewDocument(isDevisRequired(selectedDemande) ? 'devis' : 'png')}>
                        <Eye size={18} /> Aperçu du {isDevisRequired(selectedDemande) ? 'Devis' : 'Récapitulatif'}
                      </button>
                    ) : (
                      <button className="btn btn-secondary" onClick={() => closeDetailModal()}>Fermer</button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <button className="btn btn-outline bg-white px-6" onClick={() => setIsEditing(false)}>✕ Annuler</button>
                        <button className="btn btn-primary flex items-center gap-2 px-8" onClick={handleUpdate} style={{ backgroundColor: '#175e5c' }}>
                          <Save size={18} /> Enregistrer
                        </button>
                      </>
                    ) : (
                      canEditBesoinForm && (
                        <button className="btn btn-primary" onClick={() => setIsEditing(true)}>Modifier</button>
                      )
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Unified Preview Modal */}
      {showPreviewModal && (
        <div className="modal-overlay z-[100]" onClick={() => setShowPreviewModal(null)}>
          <div className="modal-content max-w-[1200px]" onClick={e => e.stopPropagation()} style={{ width: '95%', height: '90vh', display: 'flex', flexDirection: 'column', backgroundColor: 'white', borderRadius: '8px', padding: '24px' }}>
            <div className="modal-header border-b-0 pb-2 mb-4 flex justify-between items-center">
              <h2 className="text-xl font-bold flex items-center gap-2 text-teal-900">
                <Eye size={24} className="text-teal-700" /> Aperçu — {showPreviewModal.type === 'devis' ? 'Devis' : (showPreviewModal.type === 'facture' ? 'Facture' : 'Récapitulatif')}
              </h2>
              <button className="text-slate-400 hover:text-slate-600 transition-colors" onClick={() => setShowPreviewModal(null)}><XCircle size={20} /></button>
            </div>

            <div className="modal-body bg-slate-800 rounded-md border border-slate-700 shadow-inner" style={{ flex: '1 1 0', minHeight: 0, overflow: 'hidden' }}>
              {showPreviewModal.type === 'devis' || showPreviewModal.type === 'facture' ? (
                <iframe src={showPreviewModal.url} style={{ width: '100%', height: '100%', border: 'none', display: 'block' }} title="Apercu" />
              ) : (
                <div style={{ width: '100%', height: '100%', overflowY: 'auto', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px', backgroundColor: '#ffffff' }}>
                  <img src={showPreviewModal.url} alt="Recapitulatif" style={{ maxWidth: '100%', width: 'auto', height: 'auto', objectFit: 'contain', boxShadow: '0 4px 24px rgba(0,0,0,0.15)', borderRadius: '8px', display: 'block' }} />
                </div>
              )}
            </div>

            <div className="modal-footer border-t-0 pt-0 mt-6 bg-white flex justify-center sm:justify-between items-center gap-3 flex-wrap">
              {showPreviewModal.isReadOnlyDraft ? (
                <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
                  Aperçu lecture seule (non enregistré) — cliquez sur « Enregistrer » dans la fiche pour sauvegarder.
                </span>
              ) : <span />}
              <div className="flex justify-center sm:justify-end gap-3 flex-wrap">
              <button className="btn transition-all" style={{ border: '1px solid #e2e8f0', backgroundColor: 'transparent', color: '#475569', fontWeight: 500, padding: '10px 24px', borderRadius: '6px' }} onClick={() => setShowPreviewModal(null)}>
                Fermer
              </button>
              <a href={showPreviewModal.url} download={showPreviewModal.name} target="_blank" rel="noreferrer" className="btn transition-all flex items-center gap-2" style={{ backgroundColor: '#f1f5f9', color: '#0f766e', fontWeight: 500, padding: '10px 24px', borderRadius: '6px', border: 'none' }}>
                <Download size={18} /> Télécharger
              </a>
              {!showPreviewModal.isReadOnlyDraft && (
                <button
                  className="btn transition-all flex items-center gap-2"
                  style={{ backgroundColor: '#0f766e', color: 'white', fontWeight: 500, padding: '10px 24px', borderRadius: '6px', border: 'none', opacity: sendingWhatsApp ? 0.7 : 1 }}
                  onClick={handleSendWhatsApp}
                  disabled={sendingWhatsApp}
                >
                  {sendingWhatsApp ? <RefreshCw size={18} className="animate-spin" /> : <Send size={18} />}
                  {sendingWhatsApp ? 'Envoi...' : 'Envoyer au client'}
                </button>
              )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assignment Modal */}
      {showAssignmentModal && (
        <div className="modal-overlay z-[110]" onClick={() => setShowAssignmentModal(null)}>
          <div className="modal-content max-w-[500px]" onClick={e => e.stopPropagation()} style={{ backgroundColor: 'white', borderRadius: '16px', padding: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Affectation</h2>
                <p className="text-slate-500 text-sm mt-1">Sélectionnez le collaborateur (commercial, responsable commercial ou admin) pour cette demande</p>
              </div>
              <button className="p-2 hover:bg-slate-100 rounded-full transition-colors" onClick={() => setShowAssignmentModal(null)}>
                <XCircle size={24} className="text-slate-400" />
              </button>
            </div>

            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {commerciaux && commerciaux.length > 0 ? (
                commerciaux.map(comm => {
                  const initials = (comm.full_name || `${comm.first_name} ${comm.last_name}`).split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);
                  return (
                    <button
                      key={comm.id}
                      onClick={() => handleAffecter(showAssignmentModal, comm.id)}
                      className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50 transition-all text-left group"
                    >
                      <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-lg group-hover:bg-teal-600 group-hover:text-white transition-colors">
                        {initials}
                      </div>
                      <div className="flex-1">
                        <div className="font-bold text-slate-700 group-hover:text-teal-900">{comm.full_name || `${comm.first_name} ${comm.last_name}`}</div>
                        <div className="text-xs text-slate-400">{formatUserRole(comm.role)}</div>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="bg-teal-600 text-white text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">Choisir</div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <UserPlus size={40} className="mx-auto text-slate-300 mb-3" />
                  <p className="text-slate-500 font-medium">Aucun collaborateur trouvé</p>
                  <p className="text-slate-400 text-xs mt-1">Veuillez d'abord créer des collaborateurs (commerciaux, responsables ou administrateurs) dans le système.</p>
                </div>
              )}
            </div>

            <div className="mt-8 flex justify-end">
              <button
                className="px-6 py-2.5 text-sm font-bold text-slate-600 hover:text-slate-800 transition-colors"
                onClick={() => setShowAssignmentModal(null)}
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operations Officer Assignment Modal */}
      {showOpsAssignmentModal && (
        <div className="modal-overlay z-[110]" onClick={() => setShowOpsAssignmentModal(null)}>
          <div className="modal-content max-w-[500px]" onClick={e => e.stopPropagation()} style={{ backgroundColor: 'white', borderRadius: '16px', padding: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Affectation Opérations</h2>
                <p className="text-slate-500 text-sm mt-1">Sélectionnez le chargé d'opération pour cette demande</p>
              </div>
              <button className="p-2 hover:bg-slate-100 rounded-full transition-colors" onClick={() => setShowOpsAssignmentModal(null)}>
                <XCircle size={24} className="text-slate-400" />
              </button>
            </div>

            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {operationsOfficers && operationsOfficers.length > 0 ? (
                operationsOfficers.map(ops => {
                  const initials = (ops.full_name || `${ops.first_name} ${ops.last_name}`).split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);
                  return (
                    <button
                      key={ops.id}
                      onClick={() => handleAffecterOperations(showOpsAssignmentModal, ops.id)}
                      className="w-full flex items-center gap-4 p-4 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50 transition-all text-left group"
                    >
                      <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-lg group-hover:bg-teal-600 group-hover:text-white transition-colors">
                        {initials}
                      </div>
                      <div className="flex-1">
                        <div className="font-bold text-slate-700 group-hover:text-teal-900">{ops.full_name || `${ops.first_name} ${ops.last_name}`}</div>
                        <div className="text-xs text-slate-400">Chargé des Opérations</div>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="bg-teal-600 text-white text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">Choisir</div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <UserPlus size={40} className="mx-auto text-slate-300 mb-3" />
                  <p className="text-slate-500 font-medium">Aucun chargé d'opération trouvé</p>
                  <p className="text-slate-400 text-xs mt-1">Veuillez d'abord créer des chargés d'opérations dans le système.</p>
                </div>
              )}
            </div>

            <div className="mt-8 flex justify-end">
              <button
                className="px-6 py-2.5 text-sm font-bold text-slate-600 hover:text-slate-800 transition-colors"
                onClick={() => setShowOpsAssignmentModal(null)}
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CAO Modal */}
      {showCAOModal && (
        <div
          className="modal-overlay z-[120]"
          onClick={closeCAOModal}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              width: '440px',
              maxWidth: '95vw',
              maxHeight: '88vh',
              boxShadow: '0 8px 40px 0 rgba(0,0,0,0.18)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'visible',
            }}
          >
            {/* Header */}
            <div style={{ padding: '22px 24px 0 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1a1a2e', lineHeight: 1.3 }}>
                Confirmation avant opération — #{showCAOModal.id}
              </h3>
              <button
                onClick={closeCAOModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: '2px', lineHeight: 1, marginLeft: '12px', flexShrink: 0, fontSize: '16px' }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '16px 24px 20px 24px', overflowY: 'auto', flex: 1 }}>
              {/* Info card */}
              <div style={{ backgroundColor: '#f1f5f9', borderRadius: '10px', padding: '14px 16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#374151' }}><span style={{ color: '#9ca3af' }}>Client : </span><strong>{showCAOModal.client_name || showCAOModal.formulaire_data?.nom || '—'}</strong></p>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#374151' }}><span style={{ color: '#9ca3af' }}>Date : </span><strong>{(() => { const sd = getDemandeStartDate(showCAOModal); return sd ? new Date(sd).toLocaleDateString('fr-FR') : '—'; })()}</strong></p>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#374151' }}><span style={{ color: '#9ca3af' }}>Heure : </span><strong>{showCAOModal.formulaire_data?.heure || '—'}</strong></p>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#374151' }}><span style={{ color: '#9ca3af' }}>Lieu : </span><strong>{[showCAOModal.formulaire_data?.quartier || showCAOModal.client_neighborhood, showCAOModal.formulaire_data?.ville || showCAOModal.client_city].filter(Boolean).join(', ') || '—'}</strong></p>
                </div>
              </div>

              {/* Décision dropdown */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>Décision</label>

                {/* Trigger */}
                <div
                  onClick={() => setCaoMenuOpen((prev) => !prev)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: '10px',
                    cursor: 'pointer', backgroundColor: '#ffffff', userSelect: 'none',
                  }}
                >
                  <span style={{ fontSize: '14px', color: caoDecision ? '#1a1a2e' : '#9ca3af', fontWeight: caoDecision ? 600 : 400 }}>
                    {caoDecision === 'confirmed' ? 'Confirmé' : caoDecision === 'postponed' ? 'Reporté' : caoDecision === 'cancelled' ? 'Annulé' : 'Choisir...'}
                  </span>
                  <ChevronDown size={18} style={{ color: '#6b7280' }} />
                </div>

                {/* Dropdown options */}
                <div
                  id="cao-decision-menu"
                  style={{
                    display: caoMenuOpen ? 'block' : 'none',
                    marginTop: '8px',
                    backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.10)', overflow: 'hidden', zIndex: 10,
                  }}
                >
                  <button
                    onClick={() => { setCaoDecision('confirmed'); setCaoMenuOpen(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                      padding: '12px 16px', backgroundColor: '#ffffff', border: 'none',
                      cursor: 'pointer', fontSize: '14px', fontWeight: 600, color: '#065f46', textAlign: 'left',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#ecfdf5')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#ffffff')}
                  >
                    <CheckCircle size={18} style={{ color: '#059669' }} /> Confirmé
                  </button>
                  <button
                    onClick={() => { setCaoDecision('postponed'); setCaoMenuOpen(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                      padding: '12px 16px', backgroundColor: '#ffffff', border: 'none', borderTop: '1px solid #f3f4f6',
                      cursor: 'pointer', fontSize: '14px', fontWeight: 500, color: '#374151', textAlign: 'left',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#fff7ed')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#ffffff')}
                  >
                    <AlertTriangle size={18} style={{ color: '#f59e0b' }} /> Reporté
                  </button>
                  <button
                    onClick={() => { setCaoDecision('cancelled'); setCaoMenuOpen(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                      padding: '12px 16px', backgroundColor: '#ffffff', border: 'none', borderTop: '1px solid #f3f4f6',
                      cursor: 'pointer', fontSize: '14px', fontWeight: 500, color: '#374151', textAlign: 'left',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#fef2f2')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#ffffff')}
                  >
                    <XCircle size={18} style={{ color: '#ef4444' }} /> Annulé
                  </button>
                </div>
              </div>

              {caoDecision === 'postponed' && (
                <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>
                      Nouvelle date
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="date"
                        value={caoPostponedDate}
                        onChange={(e) => setCaoPostponedDate(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          border: '1px solid #d1d5db',
                          borderRadius: '10px',
                          fontSize: '14px',
                          color: '#1f2937',
                        }}
                      />
                      <Calendar size={16} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#6b7280', pointerEvents: 'none' }} />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>
                      Nouvelle heure
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="time"
                        value={caoPostponedTime}
                        onChange={(e) => setCaoPostponedTime(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          border: '1px solid #d1d5db',
                          borderRadius: '10px',
                          fontSize: '14px',
                          color: '#1f2937',
                        }}
                      />
                      <Clock size={16} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#6b7280', pointerEvents: 'none' }} />
                    </div>
                  </div>
                  <p style={{ gridColumn: 'span 2', margin: '4px 0 0 0', fontSize: '12px', color: '#6b7280' }}>Le commercial sera alerté du changement de date et heure.</p>
                </div>
              )}

              {caoDecision === 'cancelled' && (
                <div style={{ marginTop: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>
                    Motif d'annulation *
                  </label>
                  <textarea
                    rows={4}
                    value={caoCancelReason}
                    onChange={(e) => setCaoCancelReason(e.target.value)}
                    placeholder="Saisir le motif d'annulation..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1px solid #d1d5db',
                      borderRadius: '10px',
                      fontSize: '14px',
                      color: '#1f2937',
                      resize: 'vertical',
                      minHeight: '84px',
                    }}
                  />
                </div>
              )}

              {caoDecision === 'confirmed' && (
                <>
                  {/* Deuxième validation : Prise de contact pour confirmer avec le client */}
                  <div style={{ marginTop: '16px', marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#374151', marginBottom: '8px', textAlign: 'center' }}>
                      Prise de contact client
                    </label>
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '20px', marginBottom: '12px' }}>
                      <button
                        type="button"
                        onClick={() => setCaoContactConfirmed('oui')}
                        style={{
                          width: '52px',
                          height: '52px',
                          borderRadius: '9999px',
                          backgroundColor: caoContactConfirmed === 'oui' ? '#059669' : '#ffffff',
                          color: caoContactConfirmed === 'oui' ? '#ffffff' : '#059669',
                          border: caoContactConfirmed === 'oui' ? '2.5px solid #059669' : '2px solid #a7f3d0',
                          fontSize: '15px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          boxShadow: caoContactConfirmed === 'oui' ? '0 4px 12px rgba(5, 150, 105, 0.35)' : 'none',
                          transform: caoContactConfirmed === 'oui' ? 'scale(1.05)' : 'scale(1)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        Oui
                      </button>
                      <button
                        type="button"
                        onClick={() => setCaoContactConfirmed('non')}
                        style={{
                          width: '52px',
                          height: '52px',
                          borderRadius: '9999px',
                          backgroundColor: caoContactConfirmed === 'non' ? '#ef4444' : '#ffffff',
                          color: caoContactConfirmed === 'non' ? '#ffffff' : '#ef4444',
                          border: caoContactConfirmed === 'non' ? '2.5px solid #ef4444' : '2px solid #fecaca',
                          fontSize: '15px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          boxShadow: caoContactConfirmed === 'non' ? '0 4px 12px rgba(239, 68, 68, 0.35)' : 'none',
                          transform: caoContactConfirmed === 'non' ? 'scale(1.05)' : 'scale(1)',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        Non
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      value={caoNote}
                      onChange={(e) => setCaoNote(e.target.value)}
                      placeholder="Notez ce qui a été convenu avec le client."
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        border: '1px solid #1e293b',
                        borderRadius: '8px',
                        fontSize: '13.5px',
                        color: '#1f2937',
                        backgroundColor: '#f8fafc',
                        resize: 'vertical',
                        outline: 'none',
                        boxSizing: 'border-box',
                        minHeight: '68px',
                        lineHeight: 1.5,
                      }}
                    />

                    {caoContactConfirmed === 'non' && (
                      <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#ef4444', fontWeight: 600 }}>
                        La prise de contact n'étant pas confirmée, le bouton Valider reste désactivé.
                      </p>
                    )}
                    {caoContactConfirmed === 'oui' && !caoNote.trim() && (
                      <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#d97706', fontWeight: 600 }}>
                        Veuillez obligatoirement noter ce qui a été convenu avec le client pour activer le bouton Valider.
                      </p>
                    )}
                    {caoContactConfirmed === 'oui' && caoNote.trim() && (
                      <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#059669', fontWeight: 600 }}>
                        ✓ Prise de contact confirmée. Vous pouvez maintenant valider l'opération.
                      </p>
                    )}
                  </div>

                  <div style={{ marginTop: '16px', border: '1px solid #bbf7d0', backgroundColor: '#f0fdf4', borderRadius: '10px', padding: '12px' }}>
                    <p style={{ margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: '#065f46' }}>
                      <CheckCircle size={16} /> Opération confirmée avec le client
                    </p>

                    <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #d1d5db', padding: '12px', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <p style={{ margin: 0, fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Femmes de ménage assignées {showCAOModal.profils_envoyes?.length ? `(${showCAOModal.profils_envoyes.length})` : ''}
                        </p>
                      </div>

                      {/* 1. Afficher les femmes de ménage assignées en tête */}
                      {showCAOModal.profils_envoyes?.length ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                          {showCAOModal.profils_envoyes.map((p: any) => {
                            const pName = p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() || `Profil #${p.id}`;
                            return (
                              <div
                                key={p.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '8px 12px',
                                  background: '#f8fafc',
                                  borderRadius: '8px',
                                  border: '1px solid #e2e8f0',
                                }}
                              >
                                <div>
                                  <p style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>{pName}</p>
                                  <p style={{ margin: 0, fontSize: '12.5px', color: '#64748b' }}>Tel : {p.phone || '—'}</p>
                                </div>
                                {hasPermission(user, 'retirer_profil_demande') && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const perm = checkPermission(user, 'retirer_profil_demande');
                                      if (!perm.allowed) {
                                        addToast(perm.message || 'Action non autorisée', 'error');
                                        return;
                                      }
                                      try {
                                        await removeProfilFromDemande(showCAOModal.id, p.id);
                                        addToast(`Femme de ménage (${pName}) retirée de la demande`, 'success');
                                        try {
                                          const freshRes = await getDemande(showCAOModal.id);
                                          if (freshRes.data) {
                                            setShowCAOModal(freshRes.data as Demande);
                                          } else {
                                            setShowCAOModal(prev => {
                                              if (!prev) return null;
                                              return {
                                                ...prev,
                                                profils_envoyes: (prev.profils_envoyes || []).filter((item: any) => item.id !== p.id),
                                                profil_share_links: (prev.profil_share_links || []).filter((item: any) => item.agent_id !== p.id)
                                              };
                                            });
                                          }
                                        } catch {
                                          setShowCAOModal(prev => {
                                            if (!prev) return null;
                                            return {
                                              ...prev,
                                              profils_envoyes: (prev.profils_envoyes || []).filter((item: any) => item.id !== p.id),
                                              profil_share_links: (prev.profil_share_links || []).filter((item: any) => item.agent_id !== p.id)
                                            };
                                          });
                                        }
                                        await fetchData();
                                      } catch (err) {
                                        console.error("Erreur retrait profil CAO:", err);
                                        addToast("Erreur lors du retrait du profil", "error");
                                      }
                                    }}
                                    title="Retirer ce profil de la demande"
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '5px 10px',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      color: '#ef4444',
                                      background: '#fef2f2',
                                      border: '1px solid #fca5a5',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      transition: 'all 0.15s ease'
                                    }}
                                  >
                                    <UserMinus size={14} /> Retirer
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#64748b', fontStyle: 'italic' }}>
                          Aucun candidat assigné. Affectez un profil pour préparer la suite opérationnelle.
                        </p>
                      )}

                      {/* 2. Ajout d'une femme de ménage directement au niveau CAO (en dessous) */}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%', boxSizing: 'border-box' }}>
                        <select
                          value={selectedAgentToAddInCAO}
                          onChange={(e) => setSelectedAgentToAddInCAO(e.target.value)}
                          style={{
                            flex: '1 1 0%',
                            minWidth: 0,
                            width: '100%',
                            padding: '7px 10px',
                            fontSize: '13px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#1e293b',
                            boxSizing: 'border-box',
                            textOverflow: 'ellipsis',
                            overflow: 'hidden'
                          }}
                        >
                          <option value="">Sélectionner une femme de ménage...</option>
                          {allProfils
                            .filter((p: any) => !p.is_blacklisted && p.statut !== 'blacklist' && p.statut !== 'desactive' && !p.is_archived)
                            .filter((p: any) => !(showCAOModal.profils_envoyes || []).some((item: any) => item.id === p.id))
                            .map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() || `Profil #${p.id}`} {p.phone ? `(${p.phone})` : ''}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedAgentToAddInCAO || isAddingAgentInCAO}
                          onClick={handleAddAgentInCAO}
                          style={{
                            flexShrink: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 12px',
                            fontSize: '13px',
                            fontWeight: 600,
                            backgroundColor: (!selectedAgentToAddInCAO || isAddingAgentInCAO) ? '#9ca3af' : '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: (!selectedAgentToAddInCAO || isAddingAgentInCAO) ? 'not-allowed' : 'pointer',
                            whiteSpace: 'nowrap',
                            boxSizing: 'border-box'
                          }}
                        >
                          <UserPlus size={15} /> {isAddingAgentInCAO ? 'Ajout...' : 'Ajouter'}
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const links = getCaoProfileLinks(showCAOModal);

                      if (!links.length) {
                        return (
                          <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px dashed #cbd5e1', padding: '10px 12px', marginBottom: '10px', fontSize: '13px', color: '#6b7280' }}>
                            Aucun lien profil disponible. Assignez au moins un profil à la demande.
                          </div>
                        );
                      }

                      const currentIndex = Math.min(caoPreviewIndex, links.length - 1);
                      const item = links[currentIndex];

                      return (
                        <div style={{ marginBottom: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <button
                              onClick={() => setCaoPreviewIndex((prev) => Math.max(prev - 1, 0))}
                              disabled={currentIndex === 0}
                              style={{
                                border: '1px solid #d1d5db',
                                backgroundColor: currentIndex === 0 ? '#f3f4f6' : '#ffffff',
                                color: '#374151',
                                borderRadius: '8px',
                                width: '34px',
                                height: '34px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: currentIndex === 0 ? 'not-allowed' : 'pointer',
                              }}
                            >
                              <ChevronLeft size={16} />
                            </button>

                            <span style={{ fontSize: '12px', color: '#4b5563', fontWeight: 600 }}>
                              Aperçu {currentIndex + 1}/{links.length}
                            </span>

                            <button
                              onClick={() => setCaoPreviewIndex((prev) => Math.min(prev + 1, links.length - 1))}
                              disabled={currentIndex >= links.length - 1}
                              style={{
                                border: '1px solid #d1d5db',
                                backgroundColor: currentIndex >= links.length - 1 ? '#f3f4f6' : '#ffffff',
                                color: '#374151',
                                borderRadius: '8px',
                                width: '34px',
                                height: '34px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: currentIndex >= links.length - 1 ? 'not-allowed' : 'pointer',
                              }}
                            >
                              <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
                            </button>
                          </div>

                          <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px dashed #cbd5e1', padding: '10px 12px' }}>
                            <p style={{ margin: 0, fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              Aperçu du message - {item.agent_name}
                            </p>
                            <div style={{ marginTop: '8px', fontSize: '13px', color: '#1f2937', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                              {`Bonjour ${showCAOModal.client_name || showCAOModal.formulaire_data?.nom || 'Client'},\n\n`}
                              {`Dans le cadre de votre réservation de ménage, nous avons le plaisir de vous transmettre le profil de ${item.agent_name || 'la candidate'} qui assurera l'intervention chez vous. Nous vous invitons à cliquer sur le lien suivant pour consulter plus de détails.\n\n`}
                              {item.link}
                              {`\n\nCordialement,\nL'équipe Agence Ménage`}
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
                              <button
                                onClick={() => window.open(item.link, '_blank')}
                                style={{
                                  width: '100%',
                                  border: '1px solid #d1d5db',
                                  backgroundColor: '#ffffff',
                                  color: '#065f46',
                                  borderRadius: '8px',
                                  padding: '9px 10px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                Voir la fiche profil en ligne
                              </button>
                              <button
                                onClick={() => copyText(item.link, `Lien profil copié (${item.agent_name})`)}
                                style={{
                                  width: '100%',
                                  border: '1px solid #059669',
                                  backgroundColor: '#059669',
                                  color: '#ffffff',
                                  borderRadius: '8px',
                                  padding: '9px 10px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Copier le lien profil
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    <button
                      disabled={sendingCaoWhatsApp || !showCAOModal.profils_envoyes?.length}
                      onClick={() => handleSendCaoWhatsApp(showCAOModal)}
                      style={{
                        width: '100%',
                        marginTop: '10px',
                        border: '1px solid #059669',
                        backgroundColor: sendingCaoWhatsApp ? '#6ee7b7' : '#059669',
                        color: '#ffffff',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        fontWeight: 700,
                        cursor: sendingCaoWhatsApp || !showCAOModal.profils_envoyes?.length ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {sendingCaoWhatsApp ? 'Envoi en cours...' : 'Envoyer la candidature via WhatsApp'}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '14px 24px 20px 24px', display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #f1f5f9' }}>
              <button
                onClick={closeCAOModal}
                style={{
                  padding: '9px 22px', borderRadius: '8px', border: '1px solid #e5e7eb',
                  backgroundColor: '#ffffff', color: '#374151', fontWeight: 600, fontSize: '14px', cursor: 'pointer',
                }}
              >
                Annuler
              </button>
              {(() => {
                const isCAOConfirmedValid = caoContactConfirmed === 'oui' && caoNote.trim().length > 0;
                const isSubmitDisabled =
                  !caoDecision ||
                  (caoDecision === 'confirmed' && !isCAOConfirmedValid) ||
                  (caoDecision === 'postponed' && !caoPostponedDate) ||
                  (caoDecision === 'cancelled' && !caoCancelReason.trim());

                return (
                  <button
                    disabled={isSubmitDisabled}
                    onClick={() => handleCAOUpdate(showCAOModal, caoDecision!)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '9px 22px', borderRadius: '8px', border: 'none',
                      backgroundColor: isSubmitDisabled ? '#d1d5db' : '#0d9488',
                      color: '#ffffff', fontWeight: 700, fontSize: '14px',
                      cursor: isSubmitDisabled ? 'not-allowed' : 'pointer', transition: 'background 0.2s',
                    }}
                    onMouseEnter={e => {
                      if (!isSubmitDisabled) {
                        e.currentTarget.style.backgroundColor = '#0f766e';
                      }
                    }}
                    onMouseLeave={e => {
                      if (!isSubmitDisabled) {
                        e.currentTarget.style.backgroundColor = '#0d9488';
                      }
                    }}
                  >
                    <Check size={16} /> Valider
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmation Fin de Prestation */}
      {confirmTermineeModal && (
        <div className="modal-overlay z-[110]" onClick={() => !confirmingFin && setConfirmTermineeModal(null)}>
          <div
            className="modal-content max-w-[480px]"
            onClick={e => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: 0, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: 'none' }}
          >
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ecfdf5' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#d1fae5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                  <CheckCircle size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#065f46' }}>
                    Confirmation fin de prestation
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#047857' }}>
                    Besoin #{confirmTermineeModal.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !confirmingFin && setConfirmTermineeModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: '4px' }}
              >
                <XCircle size={20} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px' }}>
              {(() => {
                const partsValid = isPartProfilDefined(confirmTermineeModal);
                const paymentNonConfirme = isPaymentNonConfirme(confirmTermineeModal);
                const isBlocked = !partsValid || paymentNonConfirme;

                if (!isBlocked) {
                  return (
                    <div style={{ padding: '14px', backgroundColor: '#f0fdf4', borderRadius: '10px', border: '1px solid #bbf7d0', marginBottom: '16px' }}>
                      <p style={{ margin: 0, fontSize: '14.5px', fontWeight: 600, color: '#166534', lineHeight: 1.4 }}>
                        Veuillez vérifier si la prestation est réellement terminée.
                      </p>
                    </div>
                  );
                }

                return (
                  <div style={{ padding: '14px 16px', backgroundColor: '#fef2f2', borderRadius: '10px', border: '1px solid #fecaca', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: '#991b1b', fontWeight: 700, fontSize: '14px' }}>
                      <AlertTriangle size={18} color="#dc2626" />
                      <span>Passation bloquée — Conditions requises :</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#b91c1c', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {!partsValid && (
                        <li>
                          <strong>Parts non validées :</strong> La répartition des parts des intervenantes n'a pas été renseignée ou validée.
                        </li>
                      )}
                      {paymentNonConfirme && (
                        <li>
                          <strong>Statut de paiement non confirmé :</strong> Le paiement est sur « Non confirmé ». Un statut confirmé est exigé.
                        </li>
                      )}
                    </ul>
                    <p style={{ margin: '10px 0 0', fontSize: '12px', color: '#7f1d1d', fontWeight: 500 }}>
                      En confirmant, vous serez automatiquement dirigé vers le détail du besoin pour régulariser ces éléments.
                    </p>
                  </div>
                );
              })()}

              <div style={{ fontSize: '13px', color: '#374151', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px', backgroundColor: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div><strong>Client :</strong> {confirmTermineeModal.client_name || confirmTermineeModal.formulaire_data?.nom || (confirmTermineeModal.parent_demande ? getParentDemande(confirmTermineeModal.parent_demande, confirmTermineeModal)?.client_name : '') || '—'}</div>
                <div><strong>Service :</strong> {confirmTermineeModal.service || (confirmTermineeModal.parent_demande ? getParentDemande(confirmTermineeModal.parent_demande, confirmTermineeModal)?.service : '') || '—'}</div>
                <div><strong>Durée :</strong> {confirmTermineeModal.nb_heures || confirmTermineeModal.formulaire_data?.duree_heures || confirmTermineeModal.formulaire_data?.duree || confirmTermineeModal.formulaire_data?.nb_heures || (confirmTermineeModal.parent_demande ? getParentDemande(confirmTermineeModal.parent_demande, confirmTermineeModal)?.nb_heures : '') || '—'} h</div>
                <div>
                  <strong>Femme(s) de ménage :</strong>{' '}
                  {(() => {
                    let profils = confirmTermineeModal.profils_envoyes;
                    if ((!profils || profils.length === 0) && confirmTermineeModal.parent_demande) {
                      const parentD = getParentDemande(confirmTermineeModal.parent_demande, confirmTermineeModal);
                      if (parentD?.profils_envoyes && parentD.profils_envoyes.length > 0) {
                        profils = parentD.profils_envoyes;
                      }
                    }
                    return profils?.length
                      ? profils.map((p: any) => p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim()).join(', ')
                      : 'Aucun profil assigné';
                  })()}
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '12.5px', color: '#64748b' }}>
                Si confirmé, le statut passera à <strong>Prestation terminée</strong>, le besoin quittera le tableau de bord opérationnel, et un message WhatsApp de satisfaction sera envoyé au client.
              </p>
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', backgroundColor: '#f8fafc', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                disabled={confirmingFin}
                onClick={() => {
                  const target = confirmTermineeModal;
                  setConfirmTermineeModal(null);
                  setOvertimeHours(1);
                  setOvertimeMotif('');
                  setOvertimeModal(target);
                }}
                style={{
                  padding: '9px 15px',
                  borderRadius: '8px',
                  border: '1px solid #7c3aed',
                  backgroundColor: '#f5f3ff',
                  color: '#6d28d9',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: confirmingFin ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
                title="Définir des heures supplémentaires pour désactiver l'alerte"
              >
                <Clock size={15} />
                + Heures supplémentaires
              </button>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  disabled={confirmingFin}
                  onClick={() => setConfirmTermineeModal(null)}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    backgroundColor: '#ffffff',
                    color: '#374151',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: confirmingFin ? 'not-allowed' : 'pointer'
                  }}
                >
                  Non
                </button>
                {(() => {
                  const partsValid = isPartProfilDefined(confirmTermineeModal);
                  const paymentNonConfirme = isPaymentNonConfirme(confirmTermineeModal);
                  const isBlocked = !partsValid || paymentNonConfirme;

                  return (
                    <button
                      type="button"
                      disabled={confirmingFin}
                      onClick={() => handleConfirmFinPrestation(confirmTermineeModal)}
                      style={{
                        padding: '9px 20px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: confirmingFin ? '#9ca3af' : (isBlocked ? '#ea580c' : '#059669'),
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: '14px',
                        cursor: confirmingFin ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      {confirmingFin
                        ? 'Validation en cours...'
                        : isBlocked
                          ? 'Régulariser dans le besoin'
                          : 'Oui, confirmer'}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ajout Heures Supplémentaires */}
      {overtimeModal && (
        <div className="modal-overlay z-[120]" onClick={() => !savingOvertime && setOvertimeModal(null)}>
          <div
            className="modal-content max-w-[490px]"
            onClick={e => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: 0, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: 'none' }}
          >
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f5f3ff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7c3aed' }}>
                  <Clock size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#4c1d95' }}>
                    Heures supplémentaires
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#6d28d9' }}>
                    Besoin #{overtimeModal.id} — Prolongation de l'intervention
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !savingOvertime && setOvertimeModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: '4px' }}
              >
                <XCircle size={20} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px' }}>
              <div style={{ padding: '12px 14px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe', marginBottom: '18px', fontSize: '12.5px', color: '#1e40af', lineHeight: 1.45 }}>
                ℹ️ <strong>Désactivation de l'alerte :</strong> L'alerte initiale et les rappels WhatsApp sont <strong>immédiatement désactivés</strong>. L'alerte reprendra uniquement à partir de la nouvelle heure de fin calculée.
              </div>

              {(() => {
                const baseHours = Number(overtimeModal.nb_heures || overtimeModal.formulaire_data?.duree_heures || overtimeModal.formulaire_data?.duree || 4);
                const startTimeStr = String(overtimeModal.heure_intervention || overtimeModal.formulaire_data?.heure || '09:00');
                
                const match = startTimeStr.match(/^(\d{1,2})(?:[:hH](\d{2}))?/);
                const startH = match ? parseInt(match[1], 10) % 24 : 9;
                const startM = match ? parseInt(match[2] || '0', 10) % 60 : 0;
                const newTotalHours = baseHours + overtimeHours;
                const totalMinutes = Math.round(startH * 60 + startM + newTotalHours * 60);
                const endH = Math.floor((totalMinutes / 60) % 24);
                const endM = totalMinutes % 60;
                const newEndStr = `${String(endH).padStart(2, '0')}h${String(endM).padStart(2, '0')}`;

                return (
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#374151', marginBottom: '8px' }}>
                      Heures supplémentaires à ajouter :
                    </label>

                    {/* Presets */}
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
                      {[0.5, 1, 1.5, 2, 3].map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setOvertimeHours(val)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '13px',
                            fontWeight: overtimeHours === val ? 700 : 500,
                            border: overtimeHours === val ? '2px solid #7c3aed' : '1px solid #d1d5db',
                            backgroundColor: overtimeHours === val ? '#ede9fe' : '#ffffff',
                            color: overtimeHours === val ? '#6d28d9' : '#374151',
                            cursor: 'pointer'
                          }}
                        >
                          +{val}h
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={overtimeHours}
                        onChange={e => setOvertimeHours(Math.max(0.5, parseFloat(e.target.value) || 0.5))}
                        style={{
                          width: '100px',
                          padding: '8px 12px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '15px',
                          fontWeight: 700,
                          textAlign: 'center'
                        }}
                      />
                      <span style={{ fontSize: '14px', color: '#64748b' }}>heure(s) supplémentaire(s)</span>
                    </div>

                    <div style={{ backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: '8px', padding: '12px 14px', marginBottom: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#6b21a8', marginBottom: '4px' }}>
                        <span>Heure de début :</span>
                        <strong>{startTimeStr}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#6b21a8', marginBottom: '4px' }}>
                        <span>Durée totale (base {baseHours}h + {overtimeHours}h sup) :</span>
                        <strong>{newTotalHours} h</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#581c87', fontWeight: 700, borderTop: '1px dashed #d8b4fe', paddingTop: '6px', marginTop: '6px' }}>
                        <span>Nouvelle heure de fin prévue :</span>
                        <span style={{ color: '#7c3aed', fontSize: '15px' }}>{newEndStr}</span>
                      </div>
                    </div>

                    <div style={{ marginBottom: '8px' }}>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#4b5563', marginBottom: '4px' }}>
                        Motif / Commentaire (optionnel) :
                      </label>
                      <input
                        type="text"
                        placeholder="Ex : Travaux supplémentaires, salissure, demande client..."
                        value={overtimeMotif}
                        onChange={e => setOvertimeMotif(e.target.value)}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', backgroundColor: '#f8fafc', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={savingOvertime}
                onClick={() => setOvertimeModal(null)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  backgroundColor: '#ffffff',
                  color: '#374151',
                  fontWeight: 600,
                  fontSize: '14px',
                  cursor: savingOvertime ? 'not-allowed' : 'pointer'
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={savingOvertime || overtimeHours <= 0}
                onClick={() => handleAddOvertime(overtimeModal, overtimeHours, overtimeMotif)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: savingOvertime ? '#9ca3af' : '#7c3aed',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: savingOvertime ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {savingOvertime ? 'Enregistrement...' : 'Valider et prolonger'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Annulation Modal */}
      {showAnnulationModal && (
        <div className="modal-overlay z-[110]" onClick={() => setShowAnnulationModal(null)}>
          <div
            className="modal-content max-w-[460px]"
            onClick={e => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: 0, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: 'none' }}
          >
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fef2f2' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                  <XCircle size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                    Rejeté / Annulé — #{showAnnulationModal.demandeId}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setShowAnnulationModal(null)}
                style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px' }}>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                Motif du rejet / annulation <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <textarea
                autoFocus
                style={{ width: '100%', border: '2px solid #0d9488', borderRadius: '10px', padding: '14px 16px', fontSize: '14px', color: '#0f172a', minHeight: '120px', resize: 'vertical', outline: 'none', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                placeholder="Saisissez la raison du rejet ou de l'annulation..."
                value={annulationReason}
                onChange={e => setAnnulationReason(e.target.value)}
                onKeyDown={e => e.stopPropagation()}
              />
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setShowAnnulationModal(null)}
                style={{ padding: '10px 20px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: '#475569', backgroundColor: 'white', border: '1px solid #cbd5e1', cursor: 'pointer' }}
              >
                Annuler
              </button>
              {showAnnulationModal.isSubscription ? (
                <>
                  <button
                    onClick={async () => {
                      if (!annulationReason.trim()) return;
                      try {
                        await annulerDemande(showAnnulationModal.demandeId, annulationReason.trim(), 'intervention');
                        addToast('Intervention annulée', 'success');
                        setShowAnnulationModal(null);
                        setAnnulationReason('');
                        fetchData();
                      } catch (err) {
                        addToast('Erreur lors de l\'annulation', 'error');
                      }
                    }}
                    disabled={!annulationReason.trim()}
                    style={{
                      padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: 'white',
                      backgroundColor: annulationReason.trim() ? '#f97316' : '#fed7aa',
                      border: 'none', cursor: annulationReason.trim() ? 'pointer' : 'not-allowed',
                      transition: 'all 0.2s'
                    }}
                  >
                    Annuler l'intervention
                  </button>
                  <button
                    onClick={async () => {
                      if (!annulationReason.trim()) return;
                      try {
                        await annulerDemande(showAnnulationModal.demandeId, annulationReason.trim(), 'besoin');
                        addToast('Besoin complet annulé', 'success');
                        setShowAnnulationModal(null);
                        setAnnulationReason('');
                        fetchData();
                      } catch (err) {
                        addToast('Erreur lors de l\'annulation', 'error');
                      }
                    }}
                    disabled={!annulationReason.trim()}
                    style={{
                      padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: 'white',
                      backgroundColor: annulationReason.trim() ? '#ef4444' : '#fca5a5',
                      border: 'none', cursor: annulationReason.trim() ? 'pointer' : 'not-allowed',
                      transition: 'all 0.2s'
                    }}
                  >
                    Annuler le besoin
                  </button>
                </>
              ) : (
                <button
                  onClick={async () => {
                    if (!annulationReason.trim()) return;
                    try {
                      await annulerDemande(showAnnulationModal.demandeId, annulationReason.trim(), 'besoin');
                      addToast('Demande rejetée / annulée', 'success');
                      setShowAnnulationModal(null);
                      setAnnulationReason('');
                      fetchData();
                    } catch (err) {
                      addToast('Erreur lors de l\'annulation', 'error');
                    }
                  }}
                  disabled={!annulationReason.trim()}
                  style={{
                    padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: 'white',
                    backgroundColor: annulationReason.trim() ? '#ef4444' : '#fca5a5',
                    border: 'none', cursor: annulationReason.trim() ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s'
                  }}
                >
                  Confirmer
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Facturation Annulee Modal */}
      {showFacturationAnnuleeModal && (() => {
        const isGratuit = showFacturationAnnuleeModal.type === 'intervention_gratuite';
        const titleText = isGratuit
          ? `Intervention gratuite — #${showFacturationAnnuleeModal.demandeId}`
          : `Facturation annulée — #${showFacturationAnnuleeModal.demandeId}`;
        const labelText = isGratuit
          ? "Raison de l'intervention gratuite"
          : "Raison de l'annulation";
        const placeholderText = isGratuit
          ? "Indiquer la raison de l'intervention gratuite..."
          : "Indiquer la raison de l'annulation...";
        const confirmBtnText = isGratuit
          ? "Confirmer l'intervention gratuite"
          : "Confirmer l'annulation";
        
        return (
          <div className="modal-overlay z-[110]" onClick={() => setShowFacturationAnnuleeModal(null)}>
            <div
              className="modal-content max-w-[460px]"
              onClick={e => e.stopPropagation()}
              style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', border: 'none' }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f766e' }}>
                  {titleText}
                </h3>
                <button
                  onClick={() => setShowFacturationAnnuleeModal(null)}
                  style={{ background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#0f766e', fontSize: '18px' }}
                >
                  ✕
                </button>
              </div>

              {/* Body */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: 500, color: '#0f766e', marginBottom: '4px' }}>
                  {labelText}
                </label>
                <textarea
                  autoFocus
                  placeholder={placeholderText}
                  style={{ width: '100%', border: '1.5px solid #0d9488', borderRadius: '8px', padding: '12px', fontSize: '14px', color: '#334155', minHeight: '100px', resize: 'vertical', outline: 'none', backgroundColor: '#ffffff', boxSizing: 'border-box' }}
                  value={facturationAnnuleeReason}
                  onChange={e => setFacturationAnnuleeReason(e.target.value)}
                  onKeyDown={e => e.stopPropagation()}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#1e293b' }}>
                  Le profil sera payé ?
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setFacturationAnnuleeProfilPaye(true);
                    }}
                    style={{
                      padding: '6px 16px', borderRadius: '6px', fontSize: '14px', fontWeight: 500, cursor: 'pointer',
                      background: facturationAnnuleeProfilPaye ? '#0d9488' : '#ffffff',
                      color: facturationAnnuleeProfilPaye ? 'white' : '#0f766e',
                      border: facturationAnnuleeProfilPaye ? '1px solid #0d9488' : '1px solid #e2e8f0',
                      transition: 'all 0.2s'
                    }}
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFacturationAnnuleeProfilPaye(false);
                    }}
                    style={{
                      padding: '6px 16px', borderRadius: '6px', fontSize: '14px', fontWeight: 500, cursor: 'pointer',
                      background: !facturationAnnuleeProfilPaye ? '#0d9488' : '#ffffff',
                      color: !facturationAnnuleeProfilPaye ? 'white' : '#0f766e',
                      border: !facturationAnnuleeProfilPaye ? '1px solid #0d9488' : '1px solid #e2e8f0',
                      transition: 'all 0.2s'
                    }}
                  >
                    Non
                  </button>
                </div>
              </div>

              <hr style={{ borderTop: '1px solid #e2e8f0', borderBottom: 'none', margin: '0 0 20px 0' }} />

              {/* Footer */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
                <button
                  onClick={() => setShowFacturationAnnuleeModal(null)}
                  style={{ padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: '#0f766e', backgroundColor: 'white', border: '1px solid #e2e8f0', cursor: 'pointer' }}
                >
                  Annuler
                </button>
                <button
                  onClick={async () => {
                    if (!facturationAnnuleeReason.trim()) return;
                    try {
                      const d = demandes.find(x => x.id === showFacturationAnnuleeModal.demandeId);
                      if (!d) return;
                      const prevFacturation = d.formulaire_data?.facturation || {};
                      const partsRepartition = prevFacturation.parts_repartition || [];
                      const newParts = facturationAnnuleeProfilPaye 
                        ? partsRepartition 
                        : partsRepartition.map((p: any) => ({ ...p, amount: 0 }));
                      const totalParts = newParts.reduce((sum: number, p: any) => sum + toNumber(p.amount), 0);

                      const prixValue = toNumber(d.prix);
                      const tvaActive = Boolean(prevFacturation.tva_active);
                      const currentHT = toNumber(prevFacturation.montant_ht) || (tvaActive ? roundMoney(prixValue / 1.2) : prixValue);
                      const caInitial = toNumber(prevFacturation.ca_initial) || (currentHT > 0 ? currentHT : (tvaActive ? roundMoney(prixValue / 1.2) : prixValue));
                      const nextHT = totalParts > 0 ? -totalParts : 0;

                      const updateData: any = {
                        formulaire_data: {
                          ...(d.formulaire_data || {}),
                          facturation: {
                            ...prevFacturation,
                            facturation_annulee: true,
                            statut_paiement_ui: showFacturationAnnuleeModal.type,
                            annulation_raison: facturationAnnuleeReason.trim(),
                            profil_sera_paye: facturationAnnuleeProfilPaye,
                            montant_profil_annulation: totalParts,
                            parts_repartition: newParts,
                            montant_ht: nextHT,
                            ca_initial: caInitial
                          }
                        }
                      };
                      if (showFacturationAnnuleeModal.type === 'facturation_annulee') {
                        updateData.statut = 'annule';
                      } else {
                        updateData.statut = d.statut; // Keep original demand status
                      }
                      
                      await updateDemande(d.id, updateData);
                      addToast(isGratuit ? 'Intervention gratuite appliquée' : 'Facturation annulée', 'success');
                      setShowFacturationAnnuleeModal(null);
                      setFacturationAnnuleeReason('');
                      setFacturationAnnuleeProfilPaye(false);
                      fetchData();
                      emitFinanceSync({ source: 'Dashboard', demandeId: d.id });
                    } catch (err) {
                      addToast("Erreur lors de la mise à jour de la demande", 'error');
                    }
                  }}
                  disabled={!facturationAnnuleeReason.trim()}
                  style={{
                    padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 600, color: 'white',
                    backgroundColor: facturationAnnuleeReason.trim() ? '#0d9488' : '#99f6e4',
                    border: 'none', cursor: facturationAnnuleeReason.trim() ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s'
                  }}
                >
                  {confirmBtnText}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Assigner Airbnb (IA Suggestions) */}
      {assignModalCmd && (
        <div
          className="modal-overlay z-[120]"
          onClick={() => !assignSubmitting && setAssignModalCmd(null)}
        >
          <div
            className="modal-content max-w-[740px]"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: 0,
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                  Assignation IA — {assignModalCmd.bien_code || assignModalCmd.numero}
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#64748b' }}>
                  {assignModalCmd.date_prestation} à {assignModalCmd.heure_prestation?.slice(0, 5)} · {assignModalCmd.bien_quartier || assignModalCmd.bien_ville || 'Secteur'} · {assignModalCmd.client_name || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !assignSubmitting && setAssignModalCmd(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', color: '#64748b', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            <div style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {assignModalCmd.bien_details?.typologie === 'villa_riad' && (
                <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#fef3c7', border: '1px solid #fde68a', color: '#92400e', fontSize: '13px', fontWeight: 600 }}>
                  Villa / Riad : 2 intervenantes distinctes sont obligatoires pour ce turnover.
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: assignModalCmd.bien_details?.typologie === 'villa_riad' ? '1fr 1fr' : '1fr', gap: '12px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                    Intervenante 1 (Principale) *
                  </div>
                  <div style={{ fontSize: '13.5px', fontWeight: 700, color: assignIntervenante1 ? '#037265' : '#94a3b8' }}>
                    {assignModalSuggestions.find((s) => s.id === assignIntervenante1)?.full_name ||
                      (assignIntervenante1 === assignModalCmd.intervenante && assignModalCmd.intervenante_name) ||
                      'Aucune sélectionnée'}
                  </div>
                </div>
                {assignModalCmd.bien_details?.typologie === 'villa_riad' && (
                  <div style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                      Intervenante 2 (Binôme obligatoire) *
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: assignIntervenante2 ? '#037265' : '#b45309' }}>
                      {assignModalSuggestions.find((s) => s.id === assignIntervenante2)?.full_name ||
                        (assignIntervenante2 === assignModalCmd.intervenante_2 && assignModalCmd.intervenante_2_name) ||
                        'Sélectionnez une 2ème intervenante'}
                    </div>
                  </div>
                )}
              </div>

              {assignModalCmd.nature_linge !== 'sans_linge' && (
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Runner / Chauffeur linge (optionnel — {AIRBNB_LINGE_LABELS[assignModalCmd.nature_linge] || assignModalCmd.nature_linge})
                  </label>
                  <select
                    value={assignRunnerId ? String(assignRunnerId) : ''}
                    onChange={(e) => setAssignRunnerId(e.target.value ? Number(e.target.value) : null)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  >
                    <option value="">Aucun runner assigné pour le moment</option>
                    {airbnbRunners.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.full_name || `${r.first_name} ${r.last_name}`.trim()} {r.phone ? `(${r.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
                  Suggestions classées ({assignModalSuggestions.length})
                </div>
                {assignModalLoading ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                    Analyse de disponibilité, continuité et conflits en cours...
                  </div>
                ) : assignModalSuggestions.length === 0 ? (
                  <div style={{ padding: '18px', textAlign: 'center', color: '#64748b', backgroundColor: '#f8fafc', borderRadius: '10px' }}>
                    Aucune intervenante suggérée disponible.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {assignModalSuggestions.map((s) => {
                      const isVilla = assignModalCmd.bien_details?.typologie === 'villa_riad';
                      const isSel1 = assignIntervenante1 === s.id;
                      const isSel2 = assignIntervenante2 === s.id;
                      const hasConflict = !s.disponible || (s.conflits && s.conflits.length > 0);
                      return (
                        <div
                          key={s.id}
                          style={{
                            border: isSel1 || isSel2 ? '2px solid #037265' : hasConflict ? '1px solid #fca5a5' : '1px solid #e2e8f0',
                            backgroundColor: isSel1 || isSel2 ? '#f0fdf4' : hasConflict ? '#fef2f2' : '#ffffff',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>{s.full_name}</span>
                              <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                                {[s.neighborhood, s.city].filter(Boolean).join(', ')}
                              </span>
                              <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#e2e8f0', color: '#1e293b' }}>
                                Score {s.score}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isSel1) {
                                    setAssignIntervenante1(null);
                                  } else {
                                    if (assignIntervenante2 === s.id) setAssignIntervenante2(null);
                                    setAssignIntervenante1(s.id);
                                  }
                                }}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  border: isSel1 ? 'none' : '1px solid #037265',
                                  backgroundColor: isSel1 ? '#037265' : '#ffffff',
                                  color: isSel1 ? '#ffffff' : '#037265',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                {isSel1 ? '✓ Interv. 1' : isVilla ? 'Choisir Interv. 1' : 'Sélectionner'}
                              </button>
                              {isVilla && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isSel2) {
                                      setAssignIntervenante2(null);
                                    } else {
                                      if (assignIntervenante1 === s.id) setAssignIntervenante1(null);
                                      setAssignIntervenante2(s.id);
                                    }
                                  }}
                                  style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    border: isSel2 ? 'none' : '1px solid #0284c7',
                                    backgroundColor: isSel2 ? '#0284c7' : '#ffffff',
                                    color: isSel2 ? '#ffffff' : '#0284c7',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {isSel2 ? '✓ Interv. 2' : 'Choisir Interv. 2'}
                                </button>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {s.continuite_bien > 0 && (
                              <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#dcfce7', color: '#15803d' }}>
                                Continuité : {s.continuite_bien} passage{s.continuite_bien > 1 ? 's' : ''}
                              </span>
                            )}
                            {s.same_quartier && (
                              <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#ccfbf1', color: '#0f766e' }}>
                                Même quartier
                              </span>
                            )}
                            {!s.same_quartier && s.zone_recente && (
                              <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#dbeafe', color: '#1d4ed8' }}>
                                Zone récente
                              </span>
                            )}
                            <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 7px', borderRadius: '999px', backgroundColor: '#f1f5f9', color: '#475569' }}>
                              Charge du jour : {s.charge_jour}
                            </span>
                          </div>

                          {hasConflict && (
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <AlertTriangle size={14} />
                              <span>
                                Conflit détecté :
                                {s.conflits?.length
                                  ? s.conflits.map((cf) => ` ${cf.reference} à ${cf.heure?.slice(0, 5)}`).join(' ·')
                                  : ' Créneau déjà occupé'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: '14px 24px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setAssignModalCmd(null)}
                disabled={assignSubmitting}
                style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontWeight: 600, cursor: 'pointer' }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSubmitAssignAirbnb}
                disabled={
                  assignSubmitting ||
                  !assignIntervenante1 ||
                  (assignModalCmd.bien_details?.typologie === 'villa_riad' &&
                    (!assignIntervenante2 || assignIntervenante2 === assignIntervenante1))
                }
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor:
                    assignSubmitting ||
                    !assignIntervenante1 ||
                    (assignModalCmd.bien_details?.typologie === 'villa_riad' &&
                      (!assignIntervenante2 || assignIntervenante2 === assignIntervenante1))
                      ? '#94a3b8'
                      : '#037265',
                  color: '#ffffff',
                  fontWeight: 600,
                  cursor: assignSubmitting ? 'wait' : 'pointer',
                }}
              >
                {assignSubmitting ? 'Assignation...' : "Confirmer l'assignation"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

