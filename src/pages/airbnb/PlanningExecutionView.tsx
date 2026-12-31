import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileWarning,
  Package,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  accordClientSignalement,
  arbitrerSignalement,
  assignerCommandeAirbnb,
  cloreSignalement,
  cloturerCommandeAirbnb,
  createObjetTrouve,
  demarrerCommandeAirbnb,
  downloadFicheMissionPdf,
  extractResults,
  getBiens,
  getCommandeAirbnb,
  getCommandesAirbnb,
  getCurrentAirbnbConfig,
  getObjetsTrouves,
  getPlanningGrid,
  getSignalementsCommande,
  getSuggestionsIntervenantes,
  getTdbInterventions,
  mettreEnSecuriteObjetTrouve,
  notifierClientObjetTrouve,
  remonterTdbCommande,
  resolveAirbnbMediaUrl,
  restituerObjetTrouve,
  transmettreSignalementClient,
  validerSignalement,
} from '../../api/airbnb';
import { getUsers } from '../../api/client';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type { User } from '../../types';
import type {
  Bien,
  CommandeAirbnb,
  ObjetTrouve,
  SignalementCommande,
  SuggestionIntervenante,
  TdbInterventionsResponse,
} from '../../types/airbnb';
import './AirbnbCore.css';
import './AirbnbModule.css';
import './PlanningExecution.css';

type TabKey = 'tdb' | 'planning' | 'signalements' | 'objets';
type TdbSectionKey =
  | 'all'
  | 'sans_demarrage_2h'
  | 'a_assigner'
  | 'assignees'
  | 'en_cours'
  | 'ecarts_linge'
  | 'cloturees';

const STATUT_LABELS: Record<string, string> = {
  proposition: 'Proposition iCal',
  brouillon: 'Brouillon',
  saisie: 'À assigner',
  confirmee: 'Confirmée',
  remontee_tdb: 'Remontée TDB',
  assignee: 'Assignée',
  en_cours: 'En cours',
  cloturee: 'Clôturée',
  ecart_linge: 'Écart linge',
  facturable: 'Facturable',
  facturee: 'Facturée',
  suspendue: 'Suspendue',
  annulee: 'Annulée',
};

const NATURE_LINGE_LABELS: Record<string, string> = {
  depot_ramassage: 'Dépôt + Ramassage',
  depot_seul: 'Dépôt seul',
  ramassage_seul: 'Ramassage seul',
  sans_linge: 'Sans linge',
};

const SIG_MOTIF_LABELS: Record<string, string> = {
  bien_sale: 'Bien anormalement sale',
  objet_oublie: 'Objet oublié',
  acces_impossible: 'Accès impossible',
};

const SIG_STATUT_LABELS: Record<string, string> = {
  ouvert: 'Signalé',
  signale: 'Signalé',
  validee_ops: 'Validé Ops',
  transmis_client: 'Transmis client',
  arbitre: 'Arbitré',
  clos: 'Clos',
};

const OBJ_STATUT_LABELS: Record<string, string> = {
  trouve: 'Trouvé',
  mis_en_securite: 'Mis en sécurité',
  signale_client: 'Client informé',
  restitue: 'Restitué',
  conserve_agence: 'À restituer (en agence)',
};

const DEFAULT_CLOTURE_SLOTS = [
  'Salon / Séjour',
  'Cuisine & Évier',
  'Salle de bain',
  'Chambres & Lits',
];

function extractApiError(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: Record<string, unknown> | string };
    message?: string;
  };
  const data = e?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (data && typeof data === 'object') {
    if (typeof data.error === 'string' && data.error) return data.error;
    if (typeof data.detail === 'string' && data.detail) return data.detail;
    if (typeof data.message === 'string' && data.message) return data.message;
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'string') {
        return `${k}: ${v[0]}`;
      }
      if (typeof v === 'string' && v) {
        return `${k}: ${v}`;
      }
    }
  }
  return e?.message || fallback;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatShortFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statutBadgeClass(statut: string): string {
  switch (statut) {
    case 'cloturee':
    case 'facturable':
    case 'facturee':
    case 'restitue':
    case 'clos':
    case 'validee_ops':
      return 'pe-badge--green';
    case 'en_cours':
    case 'assignee':
    case 'mis_en_securite':
      return 'pe-badge--blue';
    case 'ecart_linge':
    case 'suspendue':
    case 'annulee':
    case 'signale':
      return 'pe-badge--red';
    case 'proposition':
    case 'signale_client':
    case 'transmis_client':
      return 'pe-badge--gold';
    case 'saisie':
    case 'confirmee':
    case 'trouve':
      return 'pe-badge--amber';
    default:
      return 'pe-badge--slate';
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function PlanningExecutionView() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const role = user?.role || '';
  const canOpsWrite = ['admin', 'moderateur', 'responsable_operations', 'charge_operations'].includes(role);
  const canAccordClient = [
    'admin',
    'moderateur',
    'responsable_operations',
    'charge_operations',
    'responsable_commercial',
    'commercial',
  ].includes(role);
  const canDownloadPdf = role !== 'client_conciergerie';

  const todayIso = useMemo(() => getTodayIso(), []);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);

  const [activeTab, setActiveTab] = useState<TabKey>('tdb');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [weekStart, setWeekStart] = useState<string>(todayIso);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sectionFilter, setSectionFilter] = useState<TdbSectionKey>('all');

  // Data state
  const [loading, setLoading] = useState<boolean>(false);
  const [tdbData, setTdbData] = useState<TdbInterventionsResponse | null>(null);
  const [planningCommandes, setPlanningCommandes] = useState<CommandeAirbnb[]>([]);
  const [signalements, setSignalements] = useState<SignalementCommande[]>([]);
  const [cmdStatutById, setCmdStatutById] = useState<Record<string, string>>({});
  const [objetsTrouves, setObjetsTrouves] = useState<ObjetTrouve[]>([]);
  const [runners, setRunners] = useState<User[]>([]);
  const [runnersAccessBlocked, setRunnersAccessBlocked] = useState<boolean>(false);
  const [actionBusyId, setActionBusyId] = useState<string | number | null>(null);

  // Filters for tabs 3 & 4
  const [sigMotifFilter, setSigMotifFilter] = useState<string>('all');
  const [sigStatutFilter, setSigStatutFilter] = useState<string>('all');
  const [objStatutFilter, setObjStatutFilter] = useState<string>('all');

  // Assigner Drawer State
  const [assignCmd, setAssignCmd] = useState<CommandeAirbnb | null>(null);
  const [assignDetailCmd, setAssignDetailCmd] = useState<CommandeAirbnb | null>(null);
  const [assignLoading, setAssignLoading] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<SuggestionIntervenante[]>([]);
  const [selectedAgent1, setSelectedAgent1] = useState<number | null>(null);
  const [selectedAgent2, setSelectedAgent2] = useState<number | null>(null);
  const [selectedRunner, setSelectedRunner] = useState<number | ''>('');
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);

  // Cloture Modal State (4+ photos)
  const [clotureCmd, setClotureCmd] = useState<CommandeAirbnb | null>(null);
  const [cloturePhotos, setCloturePhotos] = useState<string[]>(['', '', '', '']);
  const [clotureNotes, setClotureNotes] = useState<string>('');
  const [clotureSubmitting, setClotureSubmitting] = useState<boolean>(false);

  // Signalements Modals
  const [validerSig, setValiderSig] = useState<SignalementCommande | null>(null);
  const [validerHeures, setValiderHeures] = useState<string>('1');
  const [validerMontant, setValiderMontant] = useState<string>('60');

  const [accordSig, setAccordSig] = useState<SignalementCommande | null>(null);
  const [accordDecision, setAccordDecision] = useState<'accepte' | 'refuse'>('accepte');
  const [accordPreuve, setAccordPreuve] = useState<string>('');
  const [accordMontant, setAccordMontant] = useState<string>('');

  const [resolveSig, setResolveSig] = useState<{
    sig: SignalementCommande;
    mode: 'arbitrer' | 'clore';
  } | null>(null);
  const [resolveCommentaire, setResolveCommentaire] = useState<string>('');
  const [resolveDecisionCmd, setResolveDecisionCmd] = useState<string>('');
  const [resolveNouvelleDate, setResolveNouvelleDate] = useState<string>('');
  const [sigSubmitting, setSigSubmitting] = useState<boolean>(false);

  // Objets Trouves Modals
  const [secObj, setSecObj] = useState<ObjetTrouve | null>(null);
  const [secPhoto, setSecPhoto] = useState<string>('');
  const [restituerObj, setRestituerObj] = useState<ObjetTrouve | null>(null);
  const [remisA, setRemisA] = useState<string>('');

  const [createObjOpen, setCreateObjOpen] = useState<boolean>(false);
  const [biensCatalog, setBiensCatalog] = useState<Bien[]>([]);
  const [cmdCatalog, setCmdCatalog] = useState<CommandeAirbnb[]>([]);
  const [newObjBien, setNewObjBien] = useState<string>('');
  const [newObjCmd, setNewObjCmd] = useState<string>('');
  const [newObjPiece, setNewObjPiece] = useState<string>('');
  const [newObjDesc, setNewObjDesc] = useState<string>('');
  const [newObjPhoto, setNewObjPhoto] = useState<string>('');
  const [objSubmitting, setObjSubmitting] = useState<boolean>(false);

  const loadTdb = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getTdbInterventions({ date: selectedDate });
      setTdbData(res.data);
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement du TDB Opérations.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, addToast]);

  const loadPlanning = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPlanningGrid({ start: weekStart, days: 7 });
      setPlanningCommandes(res.data?.commandes || []);
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement du planning hebdomadaire.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [weekStart, addToast]);

  const loadSignalements = useCallback(async () => {
    setLoading(true);
    try {
      const [sigRes, cmdRes] = await Promise.all([
        getSignalementsCommande(),
        getCommandesAirbnb().catch(() => ({ data: [] })),
      ]);
      setSignalements(extractResults<SignalementCommande>(sigRes.data));
      const statutMap: Record<string, string> = {};
      for (const c of extractResults<CommandeAirbnb>(cmdRes.data)) {
        statutMap[String(c.id)] = c.statut;
      }
      setCmdStatutById(statutMap);
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement des signalements.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const loadObjets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getObjetsTrouves();
      setObjetsTrouves(extractResults<ObjetTrouve>(res.data));
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement des objets trouvés.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const refreshActiveTab = useCallback(async () => {
    if (activeTab === 'tdb') return loadTdb();
    if (activeTab === 'planning') return loadPlanning();
    if (activeTab === 'signalements') return loadSignalements();
    return loadObjets();
  }, [activeTab, loadTdb, loadPlanning, loadSignalements, loadObjets]);

  useEffect(() => {
    refreshActiveTab();
  }, [refreshActiveTab]);

  // Also preload signalements & objets counts quietly for tab badges on initial mount
  useEffect(() => {
    getSignalementsCommande()
      .then((res) => setSignalements(extractResults<SignalementCommande>(res.data)))
      .catch(() => {});
    getObjetsTrouves()
      .then((res) => setObjetsTrouves(extractResults<ObjetTrouve>(res.data)))
      .catch(() => {});
  }, []);

  const openAssignDrawer = async (cmd: CommandeAirbnb) => {
    setAssignCmd(cmd);
    setAssignDetailCmd(null);
    setSuggestions([]);
    setSelectedAgent1(cmd.intervenante ?? null);
    setSelectedAgent2(cmd.intervenante_2 ?? null);
    setSelectedRunner(cmd.runner ?? '');
    setAssignLoading(true);

    try {
      const [suggRes, detailRes] = await Promise.all([
        getSuggestionsIntervenantes({ commande_id: cmd.id }),
        getCommandeAirbnb(cmd.id),
      ]);
      setSuggestions(suggRes.data?.suggestions || []);
      setAssignDetailCmd(detailRes.data);

      if (runners.length === 0 && !runnersAccessBlocked) {
        try {
          const usersRes = await getUsers();
          const allUsers = extractResults<User>(usersRes.data);
          setRunners(allUsers.filter((u) => u.role === 'runner'));
        } catch {
          setRunnersAccessBlocked(true);
        }
      }
    } catch (err) {
      addToast(extractApiError(err, 'Impossible de charger les suggestions IA.'), 'error');
    } finally {
      setAssignLoading(false);
    }
  };

  const isVillaRiad = assignDetailCmd?.bien_details?.typologie === 'villa_riad';
  const assignCity = (assignDetailCmd?.bien_details?.ville || '').trim().toLowerCase();
  const assignNeedsRunner =
    assignCmd !== null &&
    assignCmd.nature_linge !== 'sans_linge' &&
    assignCity !== 'rabat' &&
    assignCity !== 'marrakech';

  const [tarifRemiseHeure, setTarifRemiseHeure] = useState<number>(60);
  useEffect(() => {
    getCurrentAirbnbConfig()
      .then((res) => {
        const val = Number(res.data?.tarif_remise_en_etat_heure);
        if (Number.isFinite(val) && val > 0) setTarifRemiseHeure(val);
      })
      .catch(() => {});
  }, []);

  const handleConfirmAssign = async () => {
    if (!assignCmd || !selectedAgent1) {
      addToast('Veuillez sélectionner une intervenante principale.', 'warning');
      return;
    }
    if (isVillaRiad) {
      if (!selectedAgent2) {
        addToast('Villa / Riad : 2 intervenantes obligatoires.', 'warning');
        return;
      }
      if (selectedAgent1 === selectedAgent2) {
        addToast('Les 2 intervenantes doivent être distinctes pour une Villa / Riad.', 'warning');
        return;
      }
    }

    setAssignSubmitting(true);
    try {
      await assignerCommandeAirbnb(assignCmd.id, {
        intervenante_id: selectedAgent1,
        intervenante_2_id: isVillaRiad ? selectedAgent2 : null,
        runner_id: assignNeedsRunner && selectedRunner ? Number(selectedRunner) : null,
      });
      addToast(`Intervention ${assignCmd.numero} assignée avec succès.`, 'success');
      setAssignCmd(null);
      await loadTdb();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'assignation."), 'error');
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleRemonterTdb = async (cmd: CommandeAirbnb) => {
    setActionBusyId(cmd.id);
    try {
      await remonterTdbCommande(cmd.id);
      addToast(`${cmd.numero} remontée dans le TDB Opérations.`, 'success');
      await loadTdb();
    } catch (err) {
      addToast(extractApiError(err, 'Échec de la remontée TDB.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDemarrer = async (cmd: CommandeAirbnb) => {
    setActionBusyId(cmd.id);
    try {
      await demarrerCommandeAirbnb(cmd.id);
      addToast(`Prestation ${cmd.numero} démarrée.`, 'success');
      await loadTdb();
    } catch (err) {
      addToast(extractApiError(err, 'Impossible de démarrer la prestation.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownloadFichePdf = async (cmd: CommandeAirbnb) => {
    setActionBusyId(`pdf-${cmd.id}`);
    try {
      const res = await downloadFicheMissionPdf(cmd.id);
      triggerBlobDownload(res.data, `fiche-mission-${cmd.numero}.pdf`);
      addToast(`Fiche mission ${cmd.numero} téléchargée.`, 'success');
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du téléchargement du PDF.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const openClotureModal = (cmd: CommandeAirbnb) => {
    setClotureCmd(cmd);
    setCloturePhotos(['', '', '', '']);
    setClotureNotes('');
  };

  const handleConfirmCloture = async () => {
    if (!clotureCmd) return;
    const validPhotos = cloturePhotos.map((p) => p.trim()).filter(Boolean);
    if (validPhotos.length < 4) {
      addToast('Au moins 4 photos de clôture sont obligatoires.', 'warning');
      return;
    }
    setClotureSubmitting(true);
    try {
      const res = await cloturerCommandeAirbnb(clotureCmd.id, {
        photos: validPhotos,
        rapport_notes: clotureNotes.trim() || undefined,
      });
      const warn = (res.data as { avertissement?: string })?.avertissement;
      if (warn) {
        addToast(warn, 'warning');
      }
      addToast(`Intervention ${clotureCmd.numero} clôturée.`, 'success');
      setClotureCmd(null);
      await loadTdb();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la clôture.'), 'error');
    } finally {
      setClotureSubmitting(false);
    }
  };

  // Signalements handlers
  const handleValiderSig = async () => {
    if (!validerSig) return;
    setSigSubmitting(true);
    try {
      const payload: { heures_estimees?: number; montant?: number } = {};
      if (validerHeures.trim()) payload.heures_estimees = Number(validerHeures);
      if (validerMontant.trim()) payload.montant = Number(validerMontant);
      await validerSignalement(validerSig.id, payload);
      addToast('Signalement validé par les Opérations.', 'success');
      setValiderSig(null);
      await loadSignalements();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la validation.'), 'error');
    } finally {
      setSigSubmitting(false);
    }
  };

  const handleTransmettreSig = async (sig: SignalementCommande) => {
    setActionBusyId(`sig-tx-${sig.id}`);
    try {
      await transmettreSignalementClient(sig.id);
      addToast('Signalement transmis au client.', 'success');
      await loadSignalements();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la transmission au client.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAccordSig = async () => {
    if (!accordSig) return;
    if (accordDecision === 'accepte' && !accordPreuve.trim()) {
      addToast("Une preuve écrite (référence ou capture) est requise pour accepter le supplément.", 'warning');
      return;
    }
    setSigSubmitting(true);
    try {
      await accordClientSignalement(accordSig.id, {
        accord_client: accordDecision,
        accord_preuve: accordPreuve.trim(),
        montant: accordMontant.trim() ? Number(accordMontant) : undefined,
      });
      addToast('Accord client enregistré.', 'success');
      setAccordSig(null);
      await loadSignalements();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'enregistrement de l'accord."), 'error');
    } finally {
      setSigSubmitting(false);
    }
  };

  const handleResolveSig = async () => {
    if (!resolveSig) return;
    const { sig, mode } = resolveSig;
    const isSuspended = cmdStatutById[sig.commande] === 'suspendue';
    if (isSuspended && !resolveDecisionCmd) {
      addToast('Veuillez choisir une décision pour la commande suspendue.', 'warning');
      return;
    }
    if (resolveDecisionCmd === 'reprogrammer' && !resolveNouvelleDate) {
      addToast('Veuillez indiquer la nouvelle date de prestation.', 'warning');
      return;
    }
    setSigSubmitting(true);
    try {
      const payload = {
        commentaire: resolveCommentaire.trim() || undefined,
        decision_commande: resolveDecisionCmd
          ? (resolveDecisionCmd as 'reprendre' | 'reprogrammer' | 'annuler')
          : undefined,
        nouvelle_date_prestation:
          resolveDecisionCmd === 'reprogrammer' ? resolveNouvelleDate : undefined,
      };
      if (mode === 'arbitrer') {
        await arbitrerSignalement(sig.id, payload);
        addToast('Signalement arbitré.', 'success');
      } else {
        await cloreSignalement(sig.id, payload);
        addToast('Signalement clos.', 'success');
      }
      setResolveSig(null);
      await loadSignalements();
      if (activeTab === 'tdb') await loadTdb();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la résolution du signalement.'), 'error');
    } finally {
      setSigSubmitting(false);
    }
  };

  // Objets trouvés handlers
  const handleMettreEnSecurite = async () => {
    if (!secObj) return;
    if (!secPhoto.trim()) {
      addToast('La photo de mise en sécurité est obligatoire.', 'warning');
      return;
    }
    setObjSubmitting(true);
    try {
      await mettreEnSecuriteObjetTrouve(secObj.id, { photo_mise_en_securite: secPhoto.trim() });
      addToast('Objet mis en sécurité avec preuve photo.', 'success');
      setSecObj(null);
      setSecPhoto('');
      await loadObjets();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la mise en sécurité.'), 'error');
    } finally {
      setObjSubmitting(false);
    }
  };

  const handleNotifierObjet = async (obj: ObjetTrouve) => {
    setActionBusyId(`obj-notif-${obj.id}`);
    try {
      await notifierClientObjetTrouve(obj.id);
      addToast('Client informé de la découverte de l’objet.', 'success');
      await loadObjets();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la notification client.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRestituerObjet = async () => {
    if (!restituerObj) return;
    if (!remisA.trim()) {
      addToast('Veuillez préciser à qui l’objet a été remis.', 'warning');
      return;
    }
    setObjSubmitting(true);
    try {
      await restituerObjetTrouve(restituerObj.id, { remis_a: remisA.trim() });
      addToast('Restitution enregistrée.', 'success');
      setRestituerObj(null);
      setRemisA('');
      await loadObjets();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de l’enregistrement de la restitution.'), 'error');
    } finally {
      setObjSubmitting(false);
    }
  };

  const openCreateObjetModal = async () => {
    setCreateObjOpen(true);
    setNewObjBien('');
    setNewObjCmd('');
    setNewObjPiece('');
    setNewObjDesc('');
    setNewObjPhoto('');
    try {
      const [bRes, cRes] = await Promise.all([getBiens(), getCommandesAirbnb()]);
      setBiensCatalog(extractResults<Bien>(bRes.data));
      setCmdCatalog(extractResults<CommandeAirbnb>(cRes.data));
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement des biens.'), 'error');
    }
  };

  const handleCreateObjet = async () => {
    if (!newObjBien || !newObjDesc.trim()) {
      addToast('Veuillez choisir un bien et décrire l’objet trouvé.', 'warning');
      return;
    }
    setObjSubmitting(true);
    try {
      await createObjetTrouve({
        bien: newObjBien,
        commande: newObjCmd || undefined,
        piece: newObjPiece.trim(),
        description: newObjDesc.trim(),
        photo_url: newObjPhoto.trim(),
      });
      addToast('Objet trouvé enregistré (restitution obligatoire).', 'success');
      setCreateObjOpen(false);
      await loadObjets();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de la création de l'objet trouvé."), 'error');
    } finally {
      setObjSubmitting(false);
    }
  };

  // Filtered TDB helpers
  const filterCommandes = useCallback(
    (list: CommandeAirbnb[]) => {
      const q = searchTerm.trim().toLowerCase();
      if (!q) return list;
      return list.filter(
        (c) =>
          c.numero.toLowerCase().includes(q) ||
          (c.bien_code || '').toLowerCase().includes(q) ||
          (c.bien_nom || '').toLowerCase().includes(q) ||
          (c.client_name || '').toLowerCase().includes(q) ||
          (c.intervenante_name || '').toLowerCase().includes(q)
      );
    },
    [searchTerm]
  );

  const sansDemarrageSet = useMemo(
    () => new Set((tdbData?.sans_demarrage_2h || []).map((c) => c.id)),
    [tdbData]
  );

  // Weekly planning matrix
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addDaysIso(weekStart, idx)),
    [weekStart]
  );

  const planningByBien = useMemo(() => {
    const map = new Map<
      string,
      { bien_id: string; bien_code: string; bien_nom: string; client_name: string; byDay: Record<string, CommandeAirbnb[]> }
    >();
    for (const cmd of planningCommandes) {
      const key = String(cmd.bien);
      if (!map.has(key)) {
        map.set(key, {
          bien_id: cmd.bien,
          bien_code: cmd.bien_code || `BIEN-${cmd.bien}`,
          bien_nom: cmd.bien_nom || '',
          client_name: cmd.client_name || '',
          byDay: {},
        });
      }
      const entry = map.get(key)!;
      if (!entry.byDay[cmd.date_prestation]) entry.byDay[cmd.date_prestation] = [];
      entry.byDay[cmd.date_prestation].push(cmd);
    }
    return Array.from(map.values()).sort((a, b) => a.bien_code.localeCompare(b.bien_code));
  }, [planningCommandes]);

  const filteredSignalements = useMemo(
    () =>
      signalements.filter((s) => {
        if (sigMotifFilter !== 'all' && s.motif !== sigMotifFilter) return false;
        if (sigStatutFilter !== 'all' && s.statut !== sigStatutFilter) return false;
        return true;
      }),
    [signalements, sigMotifFilter, sigStatutFilter]
  );

  const filteredObjets = useMemo(
    () =>
      objetsTrouves.filter((o) => {
        if (objStatutFilter !== 'all' && o.statut !== objStatutFilter) return false;
        return true;
      }),
    [objetsTrouves, objStatutFilter]
  );

  const openSignalementsCount = useMemo(
    () => signalements.filter((s) => s.statut !== 'clos').length,
    [signalements]
  );
  const openObjetsCount = useMemo(
    () => objetsTrouves.filter((o) => o.statut !== 'restitue').length,
    [objetsTrouves]
  );

  const renderTdbTableSection = (
    key: Exclude<TdbSectionKey, 'all'>,
    title: string,
    rows: CommandeAirbnb[],
    urgent = false
  ) => {
    if (sectionFilter !== 'all' && sectionFilter !== key) return null;
    const filtered = filterCommandes(rows);
    if (urgent && filtered.length === 0) return null;

    return (
      <div className={`pe-section ${urgent ? 'pe-section--alert' : ''}`} key={key}>
        <div className="pe-section-head">
          <div className="pe-section-title">
            {urgent && <AlertTriangle size={16} color="#b91c1c" />}
            <span>{title}</span>
            <span className={`pe-badge ${urgent ? 'pe-badge--red' : 'pe-badge--teal'}`}>
              {filtered.length}
            </span>
          </div>
        </div>
        {filtered.length === 0 ? (
          <div style={{ padding: '18px 16px', color: '#64748b', fontSize: 13 }}>
            Aucune intervention dans cette catégorie pour le {formatShortFr(selectedDate)}.
          </div>
        ) : (
          <div className="pe-table-wrap">
            <table className="pe-table">
              <thead>
                <tr>
                  <th>Commande & Bien</th>
                  <th>Client</th>
                  <th>Créneau / Heure</th>
                  <th>Linge</th>
                  <th>Équipe</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cmd) => {
                  const isLate = sansDemarrageSet.has(cmd.id);
                  return (
                    <tr key={cmd.id}>
                      <td>
                        <Link to={`/airbnb/commandes/${cmd.id}`} className="pe-link">
                          {cmd.numero}
                        </Link>
                        <div className="pe-subtext">
                          <strong>{cmd.bien_code}</strong> {cmd.bien_nom ? `— ${cmd.bien_nom}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>{cmd.client_name || '—'}</div>
                        <div className="pe-subtext">{cmd.total_ttc ? `${cmd.total_ttc} DH` : ''}</div>
                      </td>
                      <td>
                        <strong>{cmd.heure_prestation?.slice(0, 5) || '—'}</strong>
                        <div className="pe-subtext">
                          {cmd.creneau === 'matin' ? 'Matin' : 'Après-midi'}
                          {cmd.hors_delai_derogation && (
                            <span className="pe-badge pe-badge--amber" style={{ marginLeft: 6 }}>
                              Dérogation délai
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="pe-badge pe-badge--slate">
                          {NATURE_LINGE_LABELS[cmd.nature_linge] || cmd.nature_linge}
                        </span>
                      </td>
                      <td>
                        {cmd.intervenante_name ? (
                          <div>
                            <strong>{cmd.intervenante_name}</strong>
                            {cmd.intervenante_2_name && <span> + {cmd.intervenante_2_name}</span>}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Non assignée</span>
                        )}
                        {cmd.runner_name && (
                          <div className="pe-subtext">Runner : {cmd.runner_name}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <span className={`pe-badge ${statutBadgeClass(cmd.statut)}`}>
                            {STATUT_LABELS[cmd.statut] || cmd.statut}
                          </span>
                          {isLate && (
                            <span className="pe-badge pe-badge--red">
                              <Clock size={11} /> Sans démarrage +2h
                            </span>
                          )}
                          {cmd.remise_en_etat_statut && cmd.remise_en_etat_statut !== 'aucune' && (
                            <span className="pe-badge pe-badge--gold">
                              Remise état: {cmd.remise_en_etat_statut}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="pe-row-actions">
                          {canOpsWrite &&
                            ['proposition', 'saisie', 'confirmee', 'assignee', 'ecart_linge'].includes(
                              cmd.statut
                            ) && (
                              <button
                                type="button"
                                className="ab-btn ab-btn--primary ab-btn--sm"
                                onClick={() => openAssignDrawer(cmd)}
                              >
                                <Sparkles size={13} /> {cmd.intervenante ? 'Réassigner' : 'Assigner'}
                              </button>
                            )}
                          {canOpsWrite &&
                            ['proposition', 'saisie', 'confirmee'].includes(cmd.statut) && (
                              <button
                                type="button"
                                className="ab-btn ab-btn--ghost ab-btn--sm"
                                disabled={actionBusyId === cmd.id}
                                onClick={() => handleRemonterTdb(cmd)}
                              >
                                Remonter TDB
                              </button>
                            )}
                          {canOpsWrite && cmd.statut === 'assignee' && (
                            <button
                              type="button"
                              className="ab-btn ab-btn--sm"
                              style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                              disabled={actionBusyId === cmd.id}
                              onClick={() => handleDemarrer(cmd)}
                            >
                              <Play size={12} /> Démarrer
                            </button>
                          )}
                          {canOpsWrite && ['en_cours', 'assignee'].includes(cmd.statut) && (
                            <button
                              type="button"
                              className="ab-btn ab-btn--sm"
                              style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}
                              onClick={() => openClotureModal(cmd)}
                            >
                              <CheckCircle2 size={12} /> Clôturer (4+ photos)
                            </button>
                          )}
                          {canDownloadPdf && (
                            <button
                              type="button"
                              className="ab-btn ab-btn--ghost ab-btn--sm"
                              disabled={actionBusyId === `pdf-${cmd.id}`}
                              onClick={() => handleDownloadFichePdf(cmd)}
                              title="Télécharger la fiche mission PDF"
                            >
                              <Download size={12} /> Fiche PDF
                            </button>
                          )}
                          <Link
                            to={`/airbnb/commandes/${cmd.id}`}
                            className="ab-btn ab-btn--ghost ab-btn--sm"
                          >
                            <ExternalLink size={12} /> Dossier
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="ab-page pe-page">
      <div className="ab-header">
        <div>
          <h1 className="ab-title">Planning & Exécution Opérations</h1>
          <p className="ab-subtitle">
            Tableau de bord d'affectation IA, planning hebdomadaire, incidents terrain et suivi obligatoire des objets trouvés.
          </p>
        </div>
        <div className="pe-header-actions">
          {!canOpsWrite && (
            <span className="pe-badge pe-badge--gold">Mode lecture seule ({role || 'utilisateur'})</span>
          )}
          <button
            type="button"
            className="ab-btn ab-btn--ghost"
            onClick={refreshActiveTab}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualiser
          </button>
        </div>
      </div>

      {/* Subtabs */}
      <div className="ab-subtabs">
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'tdb' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('tdb')}
        >
          TDB Opérations
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'planning' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('planning')}
        >
          Planning Hebdomadaire
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'signalements' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('signalements')}
        >
          Signalements & Remises en état ({openSignalementsCount})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'objets' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('objets')}
        >
          Objets Trouvés ({openObjetsCount})
        </button>
      </div>

      {/* TAB 1: TDB Opérations */}
      {activeTab === 'tdb' && (
        <>
          <div className="pe-datebar">
            <div className="pe-date-controls">
              <button
                type="button"
                className={`ab-btn ab-btn--sm ${selectedDate === todayIso ? 'ab-btn--primary' : 'ab-btn--ghost'}`}
                onClick={() => setSelectedDate(todayIso)}
              >
                Aujourd'hui
              </button>
              <button
                type="button"
                className={`ab-btn ab-btn--sm ${selectedDate === tomorrowIso ? 'ab-btn--primary' : 'ab-btn--ghost'}`}
                onClick={() => setSelectedDate(tomorrowIso)}
              >
                Demain J+1 18h
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => setSelectedDate((d) => addDaysIso(d, -1))}
                aria-label="Jour précédent"
              >
                <ChevronLeft size={15} />
              </button>
              <input
                type="date"
                className="pe-date-input"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              />
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => setSelectedDate((d) => addDaysIso(d, 1))}
                aria-label="Jour suivant"
              >
                <ChevronRight size={15} />
              </button>
              <span className="pe-badge pe-badge--teal">
                <Calendar size={12} /> {formatShortFr(selectedDate)}
              </span>
            </div>
            <div className="pe-date-controls">
              <input
                type="search"
                className="pe-filter-input"
                placeholder="Filtrer commande, code bien, client, agent..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {sectionFilter !== 'all' && (
                <button
                  type="button"
                  className="ab-btn ab-btn--ghost ab-btn--sm"
                  onClick={() => setSectionFilter('all')}
                >
                  Afficher toutes les sections
                </button>
              )}
            </div>
          </div>

          <div className="pe-kpi-grid">
            <button
              type="button"
              className={`pe-kpi-card ${sectionFilter === 'a_assigner' ? 'pe-kpi-card--active' : ''}`}
              onClick={() => setSectionFilter((prev) => (prev === 'a_assigner' ? 'all' : 'a_assigner'))}
            >
              <div className="pe-kpi-label">À assigner</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.a_assigner.length : 0}</div>
            </button>
            <button
              type="button"
              className={`pe-kpi-card ${
                (tdbData?.sans_demarrage_2h.length || 0) > 0 ? 'pe-kpi-card--danger' : ''
              } ${sectionFilter === 'sans_demarrage_2h' ? 'pe-kpi-card--active' : ''}`}
              onClick={() =>
                setSectionFilter((prev) => (prev === 'sans_demarrage_2h' ? 'all' : 'sans_demarrage_2h'))
              }
            >
              <div className="pe-kpi-label">Sans démarrage +2h</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.sans_demarrage_2h.length : 0}</div>
            </button>
            <button
              type="button"
              className={`pe-kpi-card ${sectionFilter === 'assignees' ? 'pe-kpi-card--active' : ''}`}
              onClick={() => setSectionFilter((prev) => (prev === 'assignees' ? 'all' : 'assignees'))}
            >
              <div className="pe-kpi-label">Assignées</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.assignees.length : 0}</div>
            </button>
            <button
              type="button"
              className={`pe-kpi-card ${sectionFilter === 'en_cours' ? 'pe-kpi-card--active' : ''}`}
              onClick={() => setSectionFilter((prev) => (prev === 'en_cours' ? 'all' : 'en_cours'))}
            >
              <div className="pe-kpi-label">En cours</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.en_cours.length : 0}</div>
            </button>
            <button
              type="button"
              className={`pe-kpi-card ${sectionFilter === 'cloturees' ? 'pe-kpi-card--active' : ''}`}
              onClick={() => setSectionFilter((prev) => (prev === 'cloturees' ? 'all' : 'cloturees'))}
            >
              <div className="pe-kpi-label">Clôturées</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.cloturees.length : 0}</div>
            </button>
            <button
              type="button"
              className={`pe-kpi-card ${
                (tdbData?.ecarts_linge.length || 0) > 0 ? 'pe-kpi-card--danger' : ''
              } ${sectionFilter === 'ecarts_linge' ? 'pe-kpi-card--active' : ''}`}
              onClick={() =>
                setSectionFilter((prev) => (prev === 'ecarts_linge' ? 'all' : 'ecarts_linge'))
              }
            >
              <div className="pe-kpi-label">Écarts linge</div>
              <div className="pe-kpi-value">{tdbData ? tdbData.ecarts_linge.length : 0}</div>
            </button>
          </div>

          {loading && !tdbData ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Chargement du TDB Opérations...
            </div>
          ) : (
            <>
              {renderTdbTableSection(
                'sans_demarrage_2h',
                'Alerte : Missions assignées sans démarrage (+2h)',
                tdbData?.sans_demarrage_2h || [],
                true
              )}
              {renderTdbTableSection('a_assigner', 'À assigner', tdbData?.a_assigner || [])}
              {renderTdbTableSection('assignees', 'Assignées', tdbData?.assignees || [])}
              {renderTdbTableSection('en_cours', 'En cours', tdbData?.en_cours || [])}
              {renderTdbTableSection('ecarts_linge', 'Écarts linge en attente', tdbData?.ecarts_linge || [], true)}
              {renderTdbTableSection('cloturees', 'Clôturées & Facturables', tdbData?.cloturees || [])}
            </>
          )}
        </>
      )}

      {/* TAB 2: Planning Hebdomadaire */}
      {activeTab === 'planning' && (
        <>
          <div className="pe-datebar">
            <div className="pe-date-controls">
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => setWeekStart((d) => addDaysIso(d, -7))}
              >
                <ChevronLeft size={14} /> Semaine préc.
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => setWeekStart(todayIso)}
              >
                Aujourd'hui (J → J+6)
              </button>
              <input
                type="date"
                className="pe-date-input"
                value={weekStart}
                onChange={(e) => e.target.value && setWeekStart(e.target.value)}
              />
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => setWeekStart((d) => addDaysIso(d, 7))}
              >
                Semaine suiv. <ChevronRight size={14} />
              </button>
            </div>
            <span className="pe-badge pe-badge--teal">
              {planningCommandes.length} intervention{planningCommandes.length > 1 ? 's' : ''} sur 7 jours
            </span>
          </div>

          {loading ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Chargement du planning hebdomadaire...
            </div>
          ) : planningByBien.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucune intervention programmée entre le {formatShortFr(weekStart)} et le{' '}
              {formatShortFr(addDaysIso(weekStart, 6))}.
            </div>
          ) : (
            <div className="pe-week-table-wrap">
              <table className="pe-week-table">
                <thead>
                  <tr>
                    <th>Logement (Bien)</th>
                    {weekDays.map((day) => (
                      <th key={day} className={day === todayIso ? 'pe-today-col' : ''}>
                        {formatShortFr(day)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {planningByBien.map((row) => (
                    <tr key={row.bien_id}>
                      <td>
                        <strong>{row.bien_code}</strong>
                        <div className="pe-subtext">{row.bien_nom}</div>
                        <div className="pe-subtext">{row.client_name}</div>
                      </td>
                      {weekDays.map((day) => {
                        const cmds = row.byDay[day] || [];
                        return (
                          <td key={day}>
                            {cmds.map((cmd) => (
                              <Link
                                key={cmd.id}
                                to={`/airbnb/commandes/${cmd.id}`}
                                className={`pe-week-pill pe-week-pill--${cmd.statut}`}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                                  <span>{cmd.heure_prestation?.slice(0, 5) || '--:--'}</span>
                                  <span>{cmd.numero}</span>
                                </div>
                                <div>{STATUT_LABELS[cmd.statut] || cmd.statut}</div>
                                {cmd.intervenante_name && (
                                  <div style={{ fontSize: 10.5, opacity: 0.9 }}>
                                    {cmd.intervenante_name}
                                    {cmd.intervenante_2_name ? ` + ${cmd.intervenante_2_name}` : ''}
                                  </div>
                                )}
                              </Link>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* TAB 3: Signalements & Remise en état */}
      {activeTab === 'signalements' && (
        <>
          <div className="pe-datebar">
            <div className="pe-date-controls">
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Motif :</label>
              <select
                className="pe-date-input"
                value={sigMotifFilter}
                onChange={(e) => setSigMotifFilter(e.target.value)}
              >
                <option value="all">Tous motifs</option>
                <option value="bien_sale">Bien sale (Remise en état)</option>
                <option value="objet_oublie">Objet oublié</option>
                <option value="acces_impossible">Accès impossible</option>
              </select>

              <label style={{ fontSize: 12.5, fontWeight: 600, marginLeft: 8 }}>Statut :</label>
              <select
                className="pe-date-input"
                value={sigStatutFilter}
                onChange={(e) => setSigStatutFilter(e.target.value)}
              >
                <option value="all">Tous statuts</option>
                <option value="ouvert">Signalé / Ouvert</option>
                <option value="validee_ops">Validé Ops</option>
                <option value="transmis_client">Transmis client</option>
                <option value="arbitre">Arbitré</option>
                <option value="clos">Clos</option>
              </select>
            </div>
            <span className="pe-badge pe-badge--teal">
              {filteredSignalements.length} signalement{filteredSignalements.length > 1 ? 's' : ''}
            </span>
          </div>

          {filteredSignalements.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucun signalement correspondant aux filtres.
            </div>
          ) : (
            <div className="pe-card-grid">
              {filteredSignalements.map((sig) => {
                const isSuspended = cmdStatutById[sig.commande] === 'suspendue';
                const isOuvert = sig.statut === 'ouvert' || (sig.statut as string) === 'signale';
                return (
                  <div className={`pe-card ${isSuspended ? 'pe-card--urgent' : ''}`} key={sig.id}>
                    <div className="pe-card-head">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Link to={`/airbnb/commandes/${sig.commande}`} className="pe-link">
                            {sig.commande_numero || `CMD #${sig.commande}`}
                          </Link>
                          <span className="pe-badge pe-badge--slate">{sig.bien_code}</span>
                          {isSuspended && (
                            <span className="pe-badge pe-badge--red">
                              <FileWarning size={11} /> COMMANDE SUSPENDUE
                            </span>
                          )}
                        </div>
                        <div className="pe-subtext">
                          Signalé le {formatDateTimeFr(sig.created_at)}
                          {sig.signale_par_name ? ` par ${sig.signale_par_name}` : ''}
                        </div>
                      </div>
                      <span className={`pe-badge ${statutBadgeClass(sig.statut)}`}>
                        {SIG_STATUT_LABELS[sig.statut] || sig.statut}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="pe-badge pe-badge--gold">
                        {SIG_MOTIF_LABELS[sig.motif] || sig.motif}
                      </span>
                      {sig.heures_estimees && Number(sig.heures_estimees) > 0 && (
                        <span className="pe-badge pe-badge--teal">
                          Est. {sig.heures_estimees}h
                        </span>
                      )}
                      <span
                        className={`pe-badge ${
                          sig.accord_client === 'accepte'
                            ? 'pe-badge--green'
                            : sig.accord_client === 'refuse'
                            ? 'pe-badge--red'
                            : 'pe-badge--slate'
                        }`}
                      >
                        Accord client : {sig.accord_client}
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: 13, color: '#1e293b', lineHeight: 1.45 }}>
                      {sig.description || 'Aucune description fournie.'}
                    </p>

                    {sig.accord_preuve && (
                      <div className="pe-callout pe-callout--teal">
                        <strong>Preuve d'accord client :</strong> {sig.accord_preuve}
                      </div>
                    )}

                    {sig.photos && sig.photos.length > 0 && (
                      <div className="pe-thumbs">
                        {sig.photos.map((url, idx) => (
                          <a key={`${sig.id}-p-${idx}`} href={resolveAirbnbMediaUrl(url)} target="_blank" rel="noreferrer">
                            <img src={resolveAirbnbMediaUrl(url)} alt={`Signalement ${idx + 1}`} className="pe-thumb" />
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="pe-row-actions" style={{ marginTop: 'auto', paddingTop: 6 }}>
                      {canOpsWrite && isOuvert && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--primary ab-btn--sm"
                          onClick={() => {
                            const h = sig.heures_estimees ? String(sig.heures_estimees) : '1';
                            setValiderSig(sig);
                            setValiderHeures(h);
                            setValiderMontant(String(Math.round(Number(h) * 60)));
                          }}
                        >
                          Valider Ops
                        </button>
                      )}
                      {canOpsWrite && (isOuvert || sig.statut === 'validee_ops') && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost ab-btn--sm"
                          disabled={actionBusyId === `sig-tx-${sig.id}`}
                          onClick={() => handleTransmettreSig(sig)}
                        >
                          Transmettre client
                        </button>
                      )}
                      {canAccordClient && sig.statut !== 'clos' && sig.accord_client === 'en_attente' && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--sm"
                          style={{ background: '#fef9e7', color: '#8c6d1f', border: '1px solid #ecd996' }}
                          onClick={() => {
                            setAccordSig(sig);
                            setAccordDecision('accepte');
                            setAccordPreuve('');
                            setAccordMontant(
                              sig.heures_estimees ? String(Math.round(Number(sig.heures_estimees) * 60)) : ''
                            );
                          }}
                        >
                          Accord client
                        </button>
                      )}
                      {canOpsWrite && !['arbitre', 'clos'].includes(sig.statut) && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost ab-btn--sm"
                          onClick={() => {
                            setResolveSig({ sig, mode: 'arbitrer' });
                            setResolveCommentaire('');
                            setResolveDecisionCmd(isSuspended ? 'reprendre' : '');
                            setResolveNouvelleDate('');
                          }}
                        >
                          Arbitrer
                        </button>
                      )}
                      {canOpsWrite && sig.statut !== 'clos' && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost ab-btn--sm"
                          onClick={() => {
                            setResolveSig({ sig, mode: 'clore' });
                            setResolveCommentaire('');
                            setResolveDecisionCmd(isSuspended ? 'reprendre' : '');
                            setResolveNouvelleDate('');
                          }}
                        >
                          Clore
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 4: Objets Trouvés */}
      {activeTab === 'objets' && (
        <>
          <div className="pe-callout pe-callout--gold" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={18} />
            <div>
              <strong>Restitution obligatoire (Règle métier confirmée) :</strong> aucun objet trouvé ne peut être marqué abandonné ni conservé définitivement par l'agence. Le suivi J+1 / J+7 reste actif jusqu'à la remise effective.
            </div>
          </div>

          <div className="pe-datebar">
            <div className="pe-date-controls">
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Statut :</label>
              <select
                className="pe-date-input"
                value={objStatutFilter}
                onChange={(e) => setObjStatutFilter(e.target.value)}
              >
                <option value="all">Tous statuts</option>
                <option value="trouve">Trouvé</option>
                <option value="mis_en_securite">Mis en sécurité</option>
                <option value="signale_client">Client informé</option>
                <option value="restitue">Restitué</option>
              </select>
            </div>
            <div className="pe-date-controls">
              <span className="pe-badge pe-badge--teal">
                {filteredObjets.length} objet{filteredObjets.length > 1 ? 's' : ''}
              </span>
              {canOpsWrite && (
                <button
                  type="button"
                  className="ab-btn ab-btn--primary ab-btn--sm"
                  onClick={openCreateObjetModal}
                >
                  <Plus size={14} /> Signaler un objet trouvé
                </button>
              )}
            </div>
          </div>

          {filteredObjets.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucun objet trouvé enregistré pour ce filtre.
            </div>
          ) : (
            <div className="pe-card-grid">
              {filteredObjets.map((obj) => (
                <div className="pe-card" key={obj.id}>
                  <div className="pe-card-head">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Package size={15} color="#054a40" />
                        <strong>{obj.bien_code || `Bien #${obj.bien}`}</strong>
                        {obj.commande && (
                          <Link to={`/airbnb/commandes/${obj.commande}`} className="pe-link">
                            {obj.commande_numero || `CMD #${obj.commande}`}
                          </Link>
                        )}
                      </div>
                      <div className="pe-subtext">
                        Signalé le {formatDateTimeFr(obj.signale_le)}
                        {obj.piece ? ` • Pièce : ${obj.piece}` : ''}
                      </div>
                    </div>
                    <span className={`pe-badge ${statutBadgeClass(obj.statut)}`}>
                      {OBJ_STATUT_LABELS[obj.statut] || obj.statut}
                    </span>
                  </div>

                  <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>
                    {obj.description}
                  </p>

                  {/* J+1 & J+7 reminder status badges */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      className={`pe-badge ${obj.relance_j1_le ? 'pe-badge--amber' : 'pe-badge--slate'}`}
                    >
                      {obj.relance_j1_le
                        ? `Relance J+1 : ${formatDateTimeFr(obj.relance_j1_le)}`
                        : 'Relance J+1 : en attente'}
                    </span>
                    <span
                      className={`pe-badge ${obj.relance_j7_le ? 'pe-badge--red' : 'pe-badge--slate'}`}
                    >
                      {obj.relance_j7_le
                        ? `Relance J+7 : ${formatDateTimeFr(obj.relance_j7_le)}`
                        : 'Relance J+7 : en attente'}
                    </span>
                  </div>

                  {obj.instruction_client && (
                    <div className="pe-callout pe-callout--teal">
                      <strong>Instruction client :</strong> {obj.instruction_client}
                    </div>
                  )}

                  {(obj.photo_url || obj.photo_mise_en_securite) && (
                    <div className="pe-thumbs">
                      {obj.photo_url && (
                        <a href={resolveAirbnbMediaUrl(obj.photo_url)} target="_blank" rel="noreferrer" title="Photo découverte">
                          <img src={resolveAirbnbMediaUrl(obj.photo_url)} alt="Objet trouvé" className="pe-thumb" />
                        </a>
                      )}
                      {obj.photo_mise_en_securite && (
                        <a
                          href={resolveAirbnbMediaUrl(obj.photo_mise_en_securite)}
                          target="_blank"
                          rel="noreferrer"
                          title="Photo mise en sécurité"
                        >
                          <img
                            src={resolveAirbnbMediaUrl(obj.photo_mise_en_securite)}
                            alt="Mise en sécurité"
                            className="pe-thumb"
                          />
                        </a>
                      )}
                    </div>
                  )}

                  {obj.statut === 'restitue' && (
                    <div className="pe-callout pe-callout--teal">
                      <strong>Restitué à :</strong> {obj.remis_a || '—'} le{' '}
                      {formatDateTimeFr(obj.date_restitution)}
                    </div>
                  )}

                  {canOpsWrite && obj.statut !== 'restitue' && (
                    <div className="pe-row-actions" style={{ marginTop: 'auto', paddingTop: 6 }}>
                      {obj.statut === 'trouve' && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--primary ab-btn--sm"
                          onClick={() => {
                            setSecObj(obj);
                            setSecPhoto('');
                          }}
                        >
                          Mettre en sécurité (Photo)
                        </button>
                      )}
                      {['trouve', 'mis_en_securite'].includes(obj.statut) && (
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost ab-btn--sm"
                          disabled={actionBusyId === `obj-notif-${obj.id}`}
                          onClick={() => handleNotifierObjet(obj)}
                        >
                          Informer le client
                        </button>
                      )}
                      <button
                        type="button"
                        className="ab-btn ab-btn--sm"
                        style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}
                        onClick={() => {
                          setRestituerObj(obj);
                          setRemisA('');
                        }}
                      >
                        <UserCheck size={13} /> Enregistrer restitution
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ASSIGNER SUGGESTIONS IA DRAWER */}
      {assignCmd && (
        <div className="pe-drawer-backdrop" onClick={() => setAssignCmd(null)}>
          <div className="pe-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="pe-drawer-head">
              <div>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                  Affectation IA — {assignCmd.numero}
                </h2>
                <div style={{ fontSize: 12.5, opacity: 0.9, marginTop: 3 }}>
                  {assignCmd.bien_code} • {assignCmd.date_prestation} à {assignCmd.heure_prestation?.slice(0, 5)}
                  {assignDetailCmd?.bien_details?.typologie
                    ? ` • ${assignDetailCmd.bien_details.typologie}`
                    : ''}
                  {assignDetailCmd?.bien_details?.ville
                    ? ` (${assignDetailCmd.bien_details.ville})`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}
                onClick={() => setAssignCmd(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pe-drawer-body">
              {isVillaRiad && (
                <div className="pe-callout pe-callout--gold">
                  <strong>Règle Villa / Riad :</strong> 2 intervenantes distinctes sont obligatoires pour cette typologie.
                </div>
              )}

              {assignLoading ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>
                  Analyse des disponibilités, conflits classiques/Airbnb et scores de continuité...
                </div>
              ) : (
                <>
                  <div className="pe-sugg-list">
                    {suggestions.length === 0 && (
                      <div style={{ padding: 16, color: '#64748b', textAlign: 'center' }}>
                        Aucune intervenante disponible trouvée.
                      </div>
                    )}
                    {suggestions.map((s) => {
                      const isA1 = selectedAgent1 === s.id;
                      const isA2 = selectedAgent2 === s.id;
                      const hasConflicts = s.conflits && s.conflits.length > 0;
                      return (
                        <div
                          key={s.id}
                          className={`pe-sugg-card ${isA1 || isA2 ? 'pe-sugg-card--selected' : ''} ${
                            hasConflicts ? 'pe-sugg-card--conflict' : ''
                          }`}
                        >
                          <div className="pe-sugg-top">
                            <div>
                              <strong style={{ fontSize: 14 }}>{s.full_name}</strong>
                              <div className="pe-subtext">
                                {s.city || 'Ville N/R'}
                                {s.neighborhood ? ` • ${s.neighborhood}` : ''}
                                {s.phone ? ` • ${s.phone}` : ''}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <span className="pe-badge pe-badge--teal">Score {s.score}</span>
                              {!isVillaRiad ? (
                                <button
                                  type="button"
                                  className={`ab-btn ab-btn--sm ${
                                    isA1 ? 'ab-btn--primary' : 'ab-btn--ghost'
                                  }`}
                                  onClick={() => setSelectedAgent1(isA1 ? null : s.id)}
                                >
                                  {isA1 ? 'Sélectionnée' : 'Sélectionner'}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className={`ab-btn ab-btn--sm ${
                                      isA1 ? 'ab-btn--primary' : 'ab-btn--ghost'
                                    }`}
                                    onClick={() => {
                                      if (selectedAgent2 === s.id) setSelectedAgent2(null);
                                      setSelectedAgent1(isA1 ? null : s.id);
                                    }}
                                  >
                                    {isA1 ? 'Agent 1 ✓' : 'Agent 1'}
                                  </button>
                                  <button
                                    type="button"
                                    className={`ab-btn ab-btn--sm ${
                                      isA2 ? 'ab-btn--primary' : 'ab-btn--ghost'
                                    }`}
                                    onClick={() => {
                                      if (selectedAgent1 === s.id) setSelectedAgent1(null);
                                      setSelectedAgent2(isA2 ? null : s.id);
                                    }}
                                  >
                                    {isA2 ? 'Agent 2 ✓' : 'Agent 2'}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="pe-sugg-badges">
                            <span className={`pe-badge ${s.disponible ? 'pe-badge--green' : 'pe-badge--red'}`}>
                              {s.disponible ? 'Disponible' : 'Conflit horaire'}
                            </span>
                            {s.continuite_bien > 0 && (
                              <span className="pe-badge pe-badge--gold">
                                Continuité bien : {s.continuite_bien}x
                              </span>
                            )}
                            {s.same_quartier && (
                              <span className="pe-badge pe-badge--teal">Même quartier</span>
                            )}
                            {!s.same_quartier && s.same_city && (
                              <span className="pe-badge pe-badge--blue">Même ville</span>
                            )}
                            {s.zone_recente && (
                              <span className="pe-badge pe-badge--teal">Zone récente (30j)</span>
                            )}
                            <span className="pe-badge pe-badge--slate">
                              Charge jour : {s.charge_jour} mission(s)
                            </span>
                          </div>

                          {hasConflicts && (
                            <div className="pe-sugg-conflicts">
                              <strong>Conflits détectés (classique & Airbnb) :</strong>
                              {s.conflits.map((c, idx) => (
                                <span key={`${s.id}-c-${idx}`}>
                                  • [{c.source}] {c.reference}
                                  {c.bien_code ? ` (${c.bien_code})` : ''} à {c.heure}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {assignNeedsRunner && (
                    <div className="ab-field" style={{ marginTop: 8 }}>
                      <label className="ab-label">Runner Linge (optionnel)</label>
                      {runnersAccessBlocked ? (
                        <div className="pe-subtext">
                          Liste complète des runners restreinte pour votre rôle — laissez inchangé ou confiez l'assignation runner à un Responsable Opérations / Admin.
                        </div>
                      ) : (
                        <select
                          className="ab-input"
                          value={selectedRunner}
                          onChange={(e) => setSelectedRunner(e.target.value ? Number(e.target.value) : '')}
                        >
                          <option value="">-- Aucun / Non modifié --</option>
                          {runners.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.full_name} {r.city ? `(${r.city})` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pe-drawer-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setAssignCmd(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={
                  assignSubmitting ||
                  !selectedAgent1 ||
                  (isVillaRiad && (!selectedAgent2 || selectedAgent1 === selectedAgent2))
                }
                onClick={handleConfirmAssign}
              >
                {assignSubmitting ? 'Assignation...' : 'Confirmer assignation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CLOTURE 4+ PHOTOS MODAL */}
      {clotureCmd && (
        <div className="ab-modal-overlay" onClick={() => setClotureCmd(null)}>
          <div className="ab-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Clôture prestation — {clotureCmd.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setClotureCmd(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="pe-callout pe-callout--teal">
                <strong>4 photos minimum obligatoires :</strong> veuillez uploader au moins 4 justificatifs visuels avant la clôture définitive (
                {cloturePhotos.filter((p) => p.trim()).length} / 4 fournies).
              </div>
              <div className="pe-photo-grid">
                {cloturePhotos.map((url, idx) => (
                  <AirbnbPhotoUploader
                    key={`cloture-slot-${idx}`}
                    label={DEFAULT_CLOTURE_SLOTS[idx] || `Photo supplémentaire ${idx + 1}`}
                    value={url}
                    category="cloture"
                    required={idx < 4}
                    onChange={(newUrl) =>
                      setCloturePhotos((prev) => prev.map((v, i) => (i === idx ? newUrl : v)))
                    }
                  />
                ))}
              </div>
              <div>
                <button
                  type="button"
                  className="ab-btn ab-btn--ghost ab-btn--sm"
                  onClick={() => setCloturePhotos((prev) => [...prev, ''])}
                >
                  <Plus size={14} /> Ajouter un emplacement photo
                </button>
              </div>
              <div className="ab-field">
                <label className="ab-label">Notes / Rapport de fin de mission (optionnel)</label>
                <textarea
                  className="ab-input"
                  rows={3}
                  value={clotureNotes}
                  onChange={(e) => setClotureNotes(e.target.value)}
                  placeholder="Observations sur l'état du bien, consommables ou linge..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setClotureCmd(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={clotureSubmitting || cloturePhotos.filter((p) => p.trim()).length < 4}
                onClick={handleConfirmCloture}
              >
                {clotureSubmitting ? 'Clôture...' : 'Clôturer la prestation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VALIDER SIGNALEMENT MODAL */}
      {validerSig && (
        <div className="ab-modal-overlay" onClick={() => setValiderSig(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Validation Ops — {validerSig.commande_numero || `CMD #${validerSig.commande}`}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setValiderSig(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Heures estimées (remise en état)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="ab-input"
                  value={validerHeures}
                  onChange={(e) => {
                    const h = e.target.value;
                    setValiderHeures(h);
                    if (validerSig.motif === 'bien_sale' && h) {
                      setValiderMontant(String(Math.round(Number(h) * 60)));
                    }
                  }}
                />
              </div>
              {validerSig.motif === 'bien_sale' && (
                <div className="ab-field">
                  <label className="ab-label">Montant remise en état proposé (DH — défaut {tarifRemiseHeure} DH/h)</label>
                  <input
                    type="number"
                    min="0"
                    className="ab-input"
                    value={validerMontant}
                    onChange={(e) => setValiderMontant(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setValiderSig(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={sigSubmitting}
                onClick={handleValiderSig}
              >
                {sigSubmitting ? 'Validation...' : 'Valider Ops'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACCORD CLIENT SIGNALEMENT MODAL */}
      {accordSig && (
        <div className="ab-modal-overlay" onClick={() => setAccordSig(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Accord client — {accordSig.commande_numero || `CMD #${accordSig.commande}`}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setAccordSig(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Décision du client</label>
                <select
                  className="ab-input"
                  value={accordDecision}
                  onChange={(e) => setAccordDecision(e.target.value as 'accepte' | 'refuse')}
                >
                  <option value="accepte">Accepté (avec preuve écrite obligatoire)</option>
                  <option value="refuse">Refusé</option>
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Preuve écrite (message WhatsApp / e-mail ou URL)</label>
                <input
                  type="text"
                  className="ab-input"
                  value={accordPreuve}
                  onChange={(e) => setAccordPreuve(e.target.value)}
                  placeholder="Ex: WhatsApp client du 14/05 11:20 validant 2h de remise en état..."
                />
              </div>
              {accordDecision === 'accepte' && accordSig.motif === 'bien_sale' && (
                <div className="ab-field">
                  <label className="ab-label">Montant validé (DH)</label>
                  <input
                    type="number"
                    min="0"
                    className="ab-input"
                    value={accordMontant}
                    onChange={(e) => setAccordMontant(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setAccordSig(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={sigSubmitting}
                onClick={handleAccordSig}
              >
                {sigSubmitting ? 'Enregistrement...' : 'Enregistrer accord'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARBITRER / CLORE SIGNALEMENT MODAL */}
      {resolveSig && (
        <div className="ab-modal-overlay" onClick={() => setResolveSig(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>
                {resolveSig.mode === 'arbitrer' ? 'Arbitrer' : 'Clore'} le signalement —{' '}
                {resolveSig.sig.commande_numero || `CMD #${resolveSig.sig.commande}`}
              </h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setResolveSig(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {cmdStatutById[resolveSig.sig.commande] === 'suspendue' && (
                <div className="pe-callout pe-callout--red">
                  <strong>Commande actuellement suspendue :</strong> choisissez l'issue opérationnelle de la commande ({resolveSig.sig.commande_numero}).
                </div>
              )}

              {(cmdStatutById[resolveSig.sig.commande] === 'suspendue' ||
                resolveSig.sig.motif === 'acces_impossible') && (
                <div className="ab-field">
                  <label className="ab-label">Décision sur la commande</label>
                  <select
                    className="ab-input"
                    value={resolveDecisionCmd}
                    onChange={(e) => setResolveDecisionCmd(e.target.value)}
                  >
                    <option value="">-- Ne pas modifier le statut de la commande --</option>
                    <option value="reprendre">Reprendre la commande (même date)</option>
                    <option value="reprogrammer">Reprogrammer à une nouvelle date</option>
                    <option value="annuler">Annuler la commande</option>
                  </select>
                </div>
              )}

              {resolveDecisionCmd === 'reprogrammer' && (
                <div className="ab-field">
                  <label className="ab-label">Nouvelle date de prestation *</label>
                  <input
                    type="date"
                    className="ab-input"
                    value={resolveNouvelleDate}
                    onChange={(e) => setResolveNouvelleDate(e.target.value)}
                  />
                </div>
              )}

              <div className="ab-field">
                <label className="ab-label">Commentaire / Motif d'arbitrage</label>
                <textarea
                  className="ab-input"
                  rows={3}
                  value={resolveCommentaire}
                  onChange={(e) => setResolveCommentaire(e.target.value)}
                  placeholder="Précisions pour le journal d'audit..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setResolveSig(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={sigSubmitting}
                onClick={handleResolveSig}
              >
                {sigSubmitting
                  ? 'Traitement...'
                  : resolveSig.mode === 'arbitrer'
                  ? 'Confirmer arbitrage'
                  : 'Clore le signalement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OBJET TROUVE: METTRE EN SECURITE MODAL */}
      {secObj && (
        <div className="ab-modal-overlay" onClick={() => setSecObj(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Mettre en sécurité — {secObj.bien_code}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setSecObj(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13 }}>{secObj.description}</p>
              <AirbnbPhotoUploader
                label="Photo obligatoire de mise en sécurité (coffre / bureau)"
                value={secPhoto}
                onChange={setSecPhoto}
                category="objet_trouve"
                required
              />
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setSecObj(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={objSubmitting || !secPhoto.trim()}
                onClick={handleMettreEnSecurite}
              >
                {objSubmitting ? 'Enregistrement...' : 'Confirmer mise en sécurité'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OBJET TROUVE: ENREGISTRER RESTITUTION MODAL */}
      {restituerObj && (
        <div className="ab-modal-overlay" onClick={() => setRestituerObj(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Restitution — {restituerObj.bien_code}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setRestituerObj(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13 }}>{restituerObj.description}</p>
              <div className="ab-field">
                <label className="ab-label">Remis à (Nom complet / Qualité) *</label>
                <input
                  type="text"
                  className="ab-input"
                  value={remisA}
                  onChange={(e) => setRemisA(e.target.value)}
                  placeholder="Ex: Conciergerie Atlas / Voyageur M. Karim B."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setRestituerObj(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={objSubmitting || !remisA.trim()}
                onClick={handleRestituerObjet}
              >
                {objSubmitting ? 'Enregistrement...' : 'Confirmer restitution'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OBJET TROUVE: CREATE MODAL */}
      {createObjOpen && (
        <div className="ab-modal-overlay" onClick={() => setCreateObjOpen(false)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Signaler un objet trouvé</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setCreateObjOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Bien concerné *</label>
                <select
                  className="ab-input"
                  value={newObjBien}
                  onChange={(e) => {
                    setNewObjBien(e.target.value);
                    setNewObjCmd('');
                  }}
                >
                  <option value="">-- Sélectionner un bien --</option>
                  {biensCatalog.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.nom_bien || b.adresse} ({b.client_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Commande liée (optionnel)</label>
                <select
                  className="ab-input"
                  value={newObjCmd}
                  onChange={(e) => setNewObjCmd(e.target.value)}
                  disabled={!newObjBien}
                >
                  <option value="">-- Aucune commande spécifique --</option>
                  {cmdCatalog
                    .filter((c) => String(c.bien) === newObjBien)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.numero} ({c.date_prestation})
                      </option>
                    ))}
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Pièce / Emplacement</label>
                <input
                  type="text"
                  className="ab-input"
                  value={newObjPiece}
                  onChange={(e) => setNewObjPiece(e.target.value)}
                  placeholder="Ex: Chambre principale, Table de nuit..."
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Description précise de l'objet *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={newObjDesc}
                  onChange={(e) => setNewObjDesc(e.target.value)}
                  placeholder="Ex: Chargeur MacBook blanc + adaptateur..."
                />
              </div>
              <AirbnbPhotoUploader
                label="Photo de l'objet trouvé"
                value={newObjPhoto}
                onChange={setNewObjPhoto}
                category="objet_trouve"
              />
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setCreateObjOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={objSubmitting || !newObjBien || !newObjDesc.trim()}
                onClick={handleCreateObjet}
              >
                {objSubmitting ? 'Enregistrement...' : 'Enregistrer objet trouvé'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default PlanningExecutionView;
