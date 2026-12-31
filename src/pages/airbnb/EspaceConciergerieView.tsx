import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Download,
  Home,
  Link2,
  LogOut,
  Mail,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Unlink,
  X,
} from 'lucide-react';
import {
  accordClientSignalement,
  accordRemiseEnEtat,
  annulerCommandeAirbnb,
  calculateCommandePrice,
  confirmerPropositionIcal,
  connecterBienIcal,
  createBien,
  createCommandeAirbnb,
  declarerVirementAirbnb,
  downloadFactureAirbnbPdf,
  extractResults,
  getBiens,
  getCalendrierFacturation,
  getCommandesAirbnb,
  getFacturesAirbnb,
  getFiletsLinge,
  getObjetsTrouves,
  getSignalementsCommande,
  indiquerInstructionObjetTrouve,
  rejeterPropositionIcal,
  resolveAirbnbMediaUrl,
  retirerBienIcal,
  syncBienIcal,
  updateCommandeAirbnb,
} from '../../api/airbnb';
import { getClient, getClients } from '../../api/client';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type { Client } from '../../types';
import type {
  AccesType,
  Bien,
  CalendrierEcheanceItem,
  CommandeAirbnb,
  CreneauCommande,
  FactureAirbnb,
  FiletLinge,
  NatureLinge,
  ObjetTrouve,
  SignalementCommande,
  TypologieBien,
} from '../../types/airbnb';
import './AirbnbCore.css';
import './AirbnbModule.css';
import './EspaceConciergerie.css';

type TabKey =
  | 'propositions'
  | 'interventions'
  | 'demande'
  | 'logements'
  | 'incidents'
  | 'factures';

type ReassortChoice = 'aucun' | 'reassort_essentiel' | 'reassort_confort';

const STATUT_CMD_LABELS: Record<string, string> = {
  proposition: 'Proposition iCal',
  brouillon: 'Brouillon',
  saisie: 'Confirmée (en attente)',
  confirmee: 'Confirmée',
  assignee: 'Équipe planifiée',
  en_cours: 'Intervention en cours',
  cloturee: 'Clôturée',
  ecart_linge: 'Contrôle linge en cours',
  facturable: 'Prête à facturer',
  facturee: 'Facturée',
  suspendue: 'Suspendue',
  annulee: 'Annulée',
};

const NATURE_LINGE_LABELS: Record<NatureLinge, string> = {
  depot_ramassage: 'Dépôt propre + Ramassage sale',
  depot_seul: 'Dépôt propre seul',
  ramassage_seul: 'Ramassage sale seul',
  sans_linge: 'Ménage seul (sans linge)',
};

const ARTICLE_LABELS: Record<string, string> = {
  housses: 'Housse de couette',
  draps: 'Drap plat',
  taies: 'Taie d’oreiller',
  grandes_serviettes: 'Grande serviette',
  petites_serviettes: 'Petite serviette',
  drap_housse: 'Drap housse',
  drap_double: 'Drap double',
  drap_simple: 'Drap simple',
  housse_couette: 'Housse de couette',
  taie_oreiller: 'Taie d’oreiller',
  serviette_grande: 'Grande serviette',
  serviette_petite: 'Petite serviette',
  tapis_bain: 'Tapis de bain',
  peignoir: 'Peignoir',
  peignoirs: 'Peignoir',
  torchon: 'Torchon',
  torchons: 'Torchon',
  autre: 'Autre article',
  autres: 'Autres articles',
  divers: 'Divers',
};

function isNoLinenOrReassortCity(ville?: string | null): boolean {
  const norm = (ville || '').trim().toLowerCase();
  return norm === 'rabat' || norm === 'marrakech';
}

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

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function checkClientCutoff(datePrestation: string, heurePrestation: string): {
  allowed: boolean;
  message: string;
} {
  if (!datePrestation) return { allowed: false, message: 'Date requise.' };
  const isMatin = (heurePrestation || '11:00') < '12:00';
  const [y, m, d] = datePrestation.split('-').map(Number);
  const cutoffDt = new Date(y, (m || 1) - 1, (d || 1) - 1, isMatin ? 21 : 23, isMatin ? 0 : 59, isMatin ? 0 : 59);
  const now = new Date();
  const allowed = now <= cutoffDt;
  const label = isMatin
    ? `Cut-off matin (<12h) : veille à 21h00`
    : `Cut-off après-midi (>=12h) : toute la veille (jusqu'à 23h59)`;
  return {
    allowed,
    message: allowed ? `${label} — Délai respecté` : `${label} — Délai dépassé`,
  };
}

function formatDh(val?: string | number | null): string {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return '0,00 DH';
  return `${num.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;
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

interface PropDraft {
  heure_prestation: string;
  nature_linge: NatureLinge;
  reassort: ReassortChoice;
  video: boolean;
  materiel: boolean;
  consigne_ponctuelle: string;
}

export function EspaceConciergerieView() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const role = user?.role || '';
  const isNativePortalClient = role === 'client_conciergerie';
  const isBackofficePreview = ['admin', 'moderateur', 'commercial', 'responsable_commercial'].includes(role);

  const todayIso = useMemo(() => getTodayIso(), []);
  const defaultOrderDate = useMemo(() => addDaysIso(todayIso, 2), [todayIso]);

  const [activeTab, setActiveTab] = useState<TabKey>('propositions');
  const [loading, setLoading] = useState<boolean>(false);

  // Backoffice preview selector
  const [previewClients, setPreviewClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(
    isNativePortalClient ? user?.client ?? null : null
  );

  // Client & Domain state
  const [clientDetail, setClientDetail] = useState<Client | null>(null);
  const [calendrier, setCalendrier] = useState<CalendrierEcheanceItem[]>([]);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [commandes, setCommandes] = useState<CommandeAirbnb[]>([]);
  const [filets, setFilets] = useState<FiletLinge[]>([]);
  const [signalements, setSignalements] = useState<SignalementCommande[]>([]);
  const [objetsTrouves, setObjetsTrouves] = useState<ObjetTrouve[]>([]);
  const [factures, setFactures] = useState<FactureAirbnb[]>([]);

  // Propositions iCal draft edits keyed by commande.id
  const [propDrafts, setPropDrafts] = useState<Record<string, PropDraft>>({});
  const [propBusyId, setPropBusyId] = useState<string | null>(null);
  const [batchConfirming, setBatchConfirming] = useState<boolean>(false);
  const [rejectTarget, setRejectTarget] = useState<CommandeAirbnb | null>(null);
  const [rejectMotif, setRejectMotif] = useState<string>('');

  // Client edit & cancel intervention modals (F-02)
  const [editCmd, setEditCmd] = useState<CommandeAirbnb | null>(null);
  const [editHeure, setEditHeure] = useState<string>('11:00');
  const [editLinge, setEditLinge] = useState<NatureLinge>('depot_ramassage');
  const [editReassort, setEditReassort] = useState<ReassortChoice>('aucun');
  const [editVideo, setEditVideo] = useState<boolean>(false);
  const [editMateriel, setEditMateriel] = useState<boolean>(false);
  const [editConsigne, setEditConsigne] = useState<string>('');
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);

  const [cancelCmd, setCancelCmd] = useState<CommandeAirbnb | null>(null);
  const [cancelMotif, setCancelMotif] = useState<string>('');
  const [cancelSubmitting, setCancelSubmitting] = useState<boolean>(false);

  // Nouvelle Demande form
  const [orderBienId, setOrderBienId] = useState<string>('');
  const [orderDate, setOrderDate] = useState<string>(defaultOrderDate);
  const [orderHeure, setOrderHeure] = useState<string>('11:00');
  const [orderCreneau, setOrderCreneau] = useState<CreneauCommande>('matin');
  const [orderLinge, setOrderLinge] = useState<NatureLinge>('depot_ramassage');
  const [orderReassort, setOrderReassort] = useState<ReassortChoice>('aucun');
  const [orderVideo, setOrderVideo] = useState<boolean>(false);
  const [orderMateriel, setOrderMateriel] = useState<boolean>(false);
  const [orderConsigne, setOrderConsigne] = useState<string>('');
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [quoteData, setQuoteData] = useState<{
    pricing?: {
      typologie?: string;
      prix_menage: number;
      supplement_zone: number;
      prix_options: number;
      total_ttc_hors_linge: number;
      tarif_repli_applique?: boolean;
      is_zone_eloignee?: boolean;
    };
    cutoff?: { allowed?: boolean; message?: string };
  } | null>(null);
  const [orderSubmitting, setOrderSubmitting] = useState<boolean>(false);

  // Add Bien modal (enters statut_activation: 'en_validation')
  const [addBienOpen, setAddBienOpen] = useState<boolean>(false);
  const [nbNom, setNbNom] = useState<string>('');
  const [nbVille, setNbVille] = useState<string>('Casablanca');
  const [nbQuartier, setNbQuartier] = useState<string>('');
  const [nbAdresse, setNbAdresse] = useState<string>('');
  const [nbTypologie, setNbTypologie] = useState<TypologieBien>('studio');
  const [nbChambres, setNbChambres] = useState<number>(1);
  const [nbSdb, setNbSdb] = useState<number>(1);
  const [nbAccesType, setNbAccesType] = useState<AccesType>('boite_cle');
  const [nbAccesDetail, setNbAccesDetail] = useState<string>('');
  const [nbService, setNbService] = useState<'menage_et_linge' | 'menage_seul'>('menage_et_linge');
  const [nbSetsClient, setNbSetsClient] = useState<number>(3);
  const [bienSubmitting, setBienSubmitting] = useState<boolean>(false);

  // iCal Modal
  const [icalBien, setIcalBien] = useState<Bien | null>(null);
  const [icalUrlInput, setIcalUrlInput] = useState<string>('');
  const [icalBusyId, setIcalBusyId] = useState<string | null>(null);

  // Incidents / Remises / Objets modals
  const [accordRemiseCmd, setAccordRemiseCmd] = useState<CommandeAirbnb | null>(null);
  const [accordRemiseSig, setAccordRemiseSig] = useState<SignalementCommande | null>(null);
  const [accordDecision, setAccordDecision] = useState<'accepte' | 'refuse'>('accepte');
  const [accordPreuveText, setAccordPreuveText] = useState<string>('');
  const [accordPreuvePhoto, setAccordPreuvePhoto] = useState<string>('');
  const [incidentBusy, setIncidentBusy] = useState<boolean>(false);

  const [objInstructions, setObjInstructions] = useState<Record<string, string>>({});
  const [objSavingId, setObjSavingId] = useState<string | null>(null);

  // Virement Modal
  const [virementFacture, setVirementFacture] = useState<FactureAirbnb | null>(null);
  const [virRef, setVirRef] = useState<string>('');
  const [virMontant, setVirMontant] = useState<string>('');
  const [virJustif, setVirJustif] = useState<string>('');
  const [virSubmitting, setVirSubmitting] = useState<boolean>(false);

  // Load backoffice client switcher list once if allowed
  useEffect(() => {
    if (isNativePortalClient) {
      setSelectedClientId(user?.client ?? null);
      return;
    }
    if (!isBackofficePreview) return;
    getClients({ is_airbnb: 'true', page_size: 200 })
      .then((res) => {
        const list = extractResults<Client>(res.data).filter((c) => c.is_airbnb !== false);
        setPreviewClients(list);
        if (list.length > 0) {
          setSelectedClientId((prev) => prev ?? list[0].id);
        }
      })
      .catch((err) => {
        addToast(extractApiError(err, 'Erreur lors du chargement des clients Airbnb.'), 'error');
      });
  }, [isNativePortalClient, isBackofficePreview, user?.client, addToast]);

  const loadClientWorkspace = useCallback(async () => {
    if (!selectedClientId) return;
    setLoading(true);
    try {
      const [cliRes, calRes, biensRes, cmdRes, filetsRes, sigRes, objRes, facRes] = await Promise.all([
        getClient(selectedClientId),
        getCalendrierFacturation(selectedClientId, 5).catch(() => ({ data: { calendrier: [] } })),
        getBiens({ client: selectedClientId }),
        getCommandesAirbnb({ client: selectedClientId }),
        getFiletsLinge(),
        getSignalementsCommande(),
        getObjetsTrouves(),
        getFacturesAirbnb(),
      ]);

      const cli = cliRes.data;
      setClientDetail(cli);
      setCalendrier(calRes.data?.calendrier || []);

      const biensList = extractResults<Bien>(biensRes.data).filter(
        (b) => Number(b.client) === Number(selectedClientId)
      );
      setBiens(biensList);
      const bienIds = new Set(biensList.map((b) => String(b.id)));

      const activeBiens = biensList.filter(
        (b) => b.is_active && b.statut_activation !== 'en_validation'
      );
      setOrderBienId((prev) => (prev && bienIds.has(prev) ? prev : activeBiens[0]?.id || biensList[0]?.id || ''));

      const cmdsList = extractResults<CommandeAirbnb>(cmdRes.data).filter((c) =>
        bienIds.has(String(c.bien))
      );
      setCommandes(cmdsList);
      const cmdIds = new Set(cmdsList.map((c) => String(c.id)));

      const allFilets = extractResults<FiletLinge>(filetsRes.data).filter((f) =>
        bienIds.has(String(f.bien))
      );
      setFilets(allFilets);

      const allSigs = extractResults<SignalementCommande>(sigRes.data).filter((s) =>
        cmdIds.has(String(s.commande))
      );
      setSignalements(allSigs);

      const allObjs = extractResults<ObjetTrouve>(objRes.data).filter((o) =>
        bienIds.has(String(o.bien))
      );
      setObjetsTrouves(allObjs);
      setObjInstructions((prev) => {
        const next = { ...prev };
        for (const o of allObjs) {
          if (next[o.id] === undefined) next[o.id] = o.instruction_client || '';
        }
        return next;
      });

      const allFacs = extractResults<FactureAirbnb>(facRes.data).filter(
        (f) => Number(f.client) === Number(selectedClientId)
      );
      setFactures(allFacs);
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement de votre espace conciergerie.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, addToast]);

  useEffect(() => {
    loadClientWorkspace();
  }, [loadClientWorkspace]);

  const biensById = useMemo(() => {
    const map: Record<string, Bien> = {};
    for (const b of biens) map[String(b.id)] = b;
    return map;
  }, [biens]);

  const isSuspended = clientDetail?.statut_airbnb === 'suspendu';

  const propositions = useMemo(
    () => commandes.filter((c) => c.statut === 'proposition'),
    [commandes]
  );

  const interventions = useMemo(
    () => commandes.filter((c) => c.statut !== 'proposition'),
    [commandes]
  );

  const pendingRemises = useMemo(
    () => interventions.filter((c) => c.remise_en_etat_statut === 'envoyee_client'),
    [interventions]
  );

  const activeBiensCount = useMemo(() => {
    if (typeof clientDetail?.nb_biens_actifs_airbnb === 'number') {
      return clientDetail.nb_biens_actifs_airbnb;
    }
    return biens.filter((b) => b.is_active && b.statut_activation === 'actif').length;
  }, [clientDetail, biens]);

  // Helper to get or initialize proposition draft
  const getPropDraft = (cmd: CommandeAirbnb): PropDraft => {
    if (propDrafts[cmd.id]) return propDrafts[cmd.id];
    const bien = biensById[String(cmd.bien)];
    const noLinenOrReassort = isNoLinenOrReassortCity(bien?.ville || cmd.bien_ville);
    const hasEssentiel = (cmd.options || []).some((o) => o.code === 'reassort_essentiel');
    const hasConfort = (cmd.options || []).some((o) => o.code === 'reassort_confort');
    return {
      heure_prestation: cmd.heure_prestation?.slice(0, 5) || '11:00',
      nature_linge: noLinenOrReassort ? 'sans_linge' : cmd.nature_linge || 'depot_ramassage',
      reassort: noLinenOrReassort
        ? 'aucun'
        : hasConfort
          ? 'reassort_confort'
          : hasEssentiel
            ? 'reassort_essentiel'
            : 'aucun',
      video: (cmd.options || []).some((o) => o.code === 'video' || o.code === 'video_cloture'),
      materiel: (cmd.options || []).some((o) => o.code === 'materiel' || o.code === 'materiel_menage'),
      consigne_ponctuelle: cmd.consigne_ponctuelle || '',
    };
  };

  const updatePropDraft = (cmd: CommandeAirbnb, patch: Partial<PropDraft>) => {
    setPropDrafts((prev) => ({
      ...prev,
      [cmd.id]: { ...getPropDraft(cmd), ...patch },
    }));
  };

  const handleConfirmerProp = async (cmd: CommandeAirbnb) => {
    if (isSuspended) {
      addToast('Compte suspendu : impossible de confirmer une réservation.', 'error');
      return;
    }
    const draft = getPropDraft(cmd);
    const bien = biensById[String(cmd.bien)];
    const noLinenOrReassort = isNoLinenOrReassortCity(bien?.ville || cmd.bien_ville);
    setPropBusyId(cmd.id);
    try {
      const res = await confirmerPropositionIcal(cmd.id, {
        heure_prestation: draft.heure_prestation,
        nature_linge: noLinenOrReassort ? 'sans_linge' : draft.nature_linge,
        consigne_ponctuelle: draft.consigne_ponctuelle,
        reassort: noLinenOrReassort || draft.reassort === 'aucun' ? null : draft.reassort,
        video: draft.video,
        materiel: draft.materiel,
      });
      const warn = (res.data as CommandeAirbnb & { avertissement_premier_passage?: string })
        ?.avertissement_premier_passage;
      if (warn) addToast(warn, 'warning');
      addToast(`Check-out ${cmd.numero} confirmé.`, 'success');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la confirmation du check-out iCal.'), 'error');
    } finally {
      setPropBusyId(null);
    }
  };

  const eligiblePropositions = useMemo(
    () =>
      propositions.filter((cmd) => {
        const draft = propDrafts[cmd.id];
        const heure = draft?.heure_prestation || cmd.heure_prestation?.slice(0, 5) || '11:00';
        return checkClientCutoff(cmd.date_prestation, heure).allowed;
      }),
    [propositions, propDrafts]
  );

  const handleConfirmerToutesProps = async () => {
    if (isSuspended) {
      addToast('Compte suspendu : impossible de confirmer des réservations.', 'error');
      return;
    }
    if (eligiblePropositions.length === 0) {
      addToast('Aucune proposition éligible dans les délais de cut-off.', 'warning');
      return;
    }
    setBatchConfirming(true);
    let okCount = 0;
    let errCount = 0;
    for (const cmd of eligiblePropositions) {
      const draft = getPropDraft(cmd);
      const bien = biensById[String(cmd.bien)];
      const noLinenOrReassort = isNoLinenOrReassortCity(bien?.ville || cmd.bien_ville);
      try {
        await confirmerPropositionIcal(cmd.id, {
          heure_prestation: draft.heure_prestation,
          nature_linge: noLinenOrReassort ? 'sans_linge' : draft.nature_linge,
          consigne_ponctuelle: draft.consigne_ponctuelle,
          reassort: noLinenOrReassort || draft.reassort === 'aucun' ? null : draft.reassort,
          video: draft.video,
          materiel: draft.materiel,
        });
        okCount += 1;
      } catch {
        errCount += 1;
      }
    }
    setBatchConfirming(false);
    if (okCount > 0 && errCount === 0) {
      addToast(`${okCount} proposition(s) iCal confirmée(s) en bloc.`, 'success');
    } else if (okCount > 0) {
      addToast(`${okCount} confirmée(s), ${errCount} non confirmée(s) (vérifiez les détails).`, 'warning');
    } else {
      addToast('Aucune proposition n’a pu être confirmée.', 'error');
    }
    await loadClientWorkspace();
  };

  const openEditCommandeModal = (cmd: CommandeAirbnb) => {
    const bien = biensById[String(cmd.bien)];
    const noLinen = isNoLinenOrReassortCity(bien?.ville || cmd.bien_ville);
    const hasEssentiel = (cmd.options || []).some((o) => o.code === 'reassort_essentiel');
    const hasConfort = (cmd.options || []).some((o) => o.code === 'reassort_confort');
    setEditCmd(cmd);
    setEditHeure(cmd.heure_prestation?.slice(0, 5) || '11:00');
    setEditLinge(noLinen ? 'sans_linge' : cmd.nature_linge || 'depot_ramassage');
    setEditReassort(
      noLinen ? 'aucun' : hasConfort ? 'reassort_confort' : hasEssentiel ? 'reassort_essentiel' : 'aucun'
    );
    setEditVideo((cmd.options || []).some((o) => o.code === 'video' || o.code === 'video_cloture'));
    setEditMateriel((cmd.options || []).some((o) => o.code === 'materiel' || o.code === 'materiel_menage'));
    setEditConsigne(cmd.consigne_ponctuelle || '');
  };

  const handleSaveEditCommande = async () => {
    if (!editCmd) return;
    const bien = biensById[String(editCmd.bien)];
    const noLinen = isNoLinenOrReassortCity(bien?.ville || editCmd.bien_ville);
    const cutoff = checkClientCutoff(editCmd.date_prestation, editHeure);
    if (!cutoff.allowed) {
      addToast(cutoff.message, 'error');
      return;
    }
    setEditSubmitting(true);
    try {
      const options: Array<{ code: string; label: string; prix: number }> = [];
      if (!noLinen && editReassort === 'reassort_essentiel') {
        options.push({ code: 'reassort_essentiel', label: 'Réassort Essentiel', prix: 49 });
      } else if (!noLinen && editReassort === 'reassort_confort') {
        options.push({ code: 'reassort_confort', label: 'Réassort Confort', prix: 79 });
      }
      if (editVideo) {
        options.push({ code: 'video', label: 'Vidéo avant / après', prix: 10 });
      }
      if (editMateriel) {
        options.push({ code: 'materiel', label: 'Matériel fourni', prix: 29 });
      }
      await updateCommandeAirbnb(editCmd.id, {
        heure_prestation: editHeure,
        creneau: editHeure < '12:00' ? 'matin' : 'apres_midi',
        nature_linge: noLinen ? 'sans_linge' : editLinge,
        options,
        consigne_ponctuelle: editConsigne.trim(),
      });
      addToast(`Intervention ${editCmd.numero} mise à jour.`, 'success');
      setEditCmd(null);
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de la modification de l'intervention."), 'error');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmCancelCommande = async () => {
    if (!cancelCmd || !cancelMotif.trim()) {
      addToast("Veuillez préciser le motif d'annulation.", 'warning');
      return;
    }
    setCancelSubmitting(true);
    try {
      await annulerCommandeAirbnb(cancelCmd.id, { motif: cancelMotif.trim() });
      addToast(`Intervention ${cancelCmd.numero} annulée.`, 'info');
      setCancelCmd(null);
      setCancelMotif('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, "Impossible d'annuler cette intervention."), 'error');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleRejeterProp = async () => {
    if (!rejectTarget) return;
    setPropBusyId(rejectTarget.id);
    try {
      await rejeterPropositionIcal(rejectTarget.id, { motif: rejectMotif.trim() });
      addToast(`Proposition ${rejectTarget.numero} rejetée.`, 'success');
      setRejectTarget(null);
      setRejectMotif('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du rejet de la proposition.'), 'error');
    } finally {
      setPropBusyId(null);
    }
  };

  // Tab 3: Order calculation & Rabat/Marrakech V6 RC4 enforcement
  const selectedOrderBien = orderBienId ? biensById[orderBienId] : undefined;
  const orderIsRabat = isNoLinenOrReassortCity(selectedOrderBien?.ville);

  useEffect(() => {
    if (orderIsRabat) {
      if (orderLinge !== 'sans_linge') setOrderLinge('sans_linge');
      if (orderReassort !== 'aucun') setOrderReassort('aucun');
    }
  }, [orderIsRabat, orderLinge, orderReassort]);

  useEffect(() => {
    if (orderHeure < '12:00' && orderCreneau !== 'matin') setOrderCreneau('matin');
    if (orderHeure >= '12:00' && orderCreneau !== 'apres_midi') setOrderCreneau('apres_midi');
  }, [orderHeure, orderCreneau]);

  useEffect(() => {
    if (!orderBienId || !orderDate) {
      setQuoteData(null);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    calculateCommandePrice({
      bien_id: orderBienId,
      date_prestation: orderDate,
      heure_prestation: orderHeure,
      creneau: orderCreneau,
      reassort: orderIsRabat || orderReassort === 'aucun' ? null : orderReassort,
      video: orderVideo,
      materiel: orderMateriel,
      ramassage_specifique: false,
      menage_inclus: true,
    })
      .then((res) => {
        if (!cancelled) setQuoteData(res.data);
      })
      .catch(() => {
        if (!cancelled) setQuoteData(null);
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    orderBienId,
    orderDate,
    orderHeure,
    orderCreneau,
    orderLinge,
    orderReassort,
    orderVideo,
    orderMateriel,
    orderIsRabat,
  ]);

  const orderCutoff = useMemo(
    () => checkClientCutoff(orderDate, orderHeure),
    [orderDate, orderHeure]
  );

  const handleSubmitOrder = async () => {
    if (isSuspended) {
      addToast('Compte suspendu : nouvelles réservations bloquées.', 'error');
      return;
    }
    if (!orderBienId || !orderDate) {
      addToast('Veuillez sélectionner un logement et une date.', 'warning');
      return;
    }
    if (!orderCutoff.allowed || quoteData?.cutoff?.allowed === false) {
      addToast(
        quoteData?.cutoff?.message || orderCutoff.message,
        'error'
      );
      return;
    }
    setOrderSubmitting(true);
    try {
      const options: Array<{ code: string; label: string; prix: number }> = [];
      if (!orderIsRabat && orderReassort === 'reassort_essentiel') {
        options.push({ code: 'reassort_essentiel', label: 'Réassort Essentiel', prix: 49 });
      } else if (!orderIsRabat && orderReassort === 'reassort_confort') {
        options.push({ code: 'reassort_confort', label: 'Réassort Confort', prix: 79 });
      }
      if (orderVideo) {
        options.push({ code: 'video', label: 'Vidéo avant / après', prix: 10 });
      }
      if (orderMateriel) {
        options.push({ code: 'materiel', label: 'Matériel fourni', prix: 29 });
      }

      const res = await createCommandeAirbnb({
        bien: orderBienId,
        date_prestation: orderDate,
        heure_prestation: orderHeure,
        creneau: orderCreneau,
        nature_linge: orderIsRabat ? 'sans_linge' : orderLinge,
        options,
        consigne_ponctuelle: orderConsigne.trim(),
        source: 'portail_client',
      });
      if (res.data?.avertissement_premier_passage) {
        addToast(res.data.avertissement_premier_passage, 'warning');
      }
      addToast(`Demande de passage ${res.data?.numero || ''} enregistrée.`, 'success');
      setOrderConsigne('');
      setActiveTab('interventions');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la création de la demande.'), 'error');
    } finally {
      setOrderSubmitting(false);
    }
  };

  // Tab 4: Add Bien & iCal
  useEffect(() => {
    if (isNoLinenOrReassortCity(nbVille) && nbService !== 'menage_seul') {
      setNbService('menage_seul');
    }
  }, [nbVille, nbService]);

  const handleCreateBien = async () => {
    if (!selectedClientId || !nbVille.trim() || !nbQuartier.trim() || !nbAdresse.trim()) {
      addToast('Ville, quartier et adresse sont obligatoires.', 'warning');
      return;
    }
    setBienSubmitting(true);
    try {
      const noLinenCity = isNoLinenOrReassortCity(nbVille);
      await createBien({
        client: selectedClientId,
        nom_bien: nbNom.trim() || undefined,
        ville: nbVille.trim(),
        quartier: nbQuartier.trim(),
        adresse: nbAdresse.trim(),
        typologie: nbTypologie,
        chambres: Number(nbChambres) || 1,
        salles_de_bain: Number(nbSdb) || 1,
        acces_type: nbAccesType,
        acces_detail: nbAccesDetail.trim(),
        services_souscrits: !noLinenCity && nbService === 'menage_et_linge' ? ['menage', 'linge'] : ['menage'],
        sets_rechange_client: noLinenCity ? 0 : Number(nbSetsClient) || 3,
      });
      addToast('Demande de logement envoyée (statut : en attente de validation).', 'success');
      setAddBienOpen(false);
      setNbNom('');
      setNbQuartier('');
      setNbAdresse('');
      setNbAccesDetail('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'ajout du logement."), 'error');
    } finally {
      setBienSubmitting(false);
    }
  };

  const handleConnectIcal = async () => {
    if (!icalBien || !icalUrlInput.trim()) {
      addToast('Veuillez saisir une URL iCal valide.', 'warning');
      return;
    }
    setIcalBusyId(icalBien.id);
    try {
      await connecterBienIcal(icalBien.id, {
        ical_url: icalUrlInput.trim(),
        sync_now: true,
      });
      addToast(`Flux iCal connecté et synchronisé pour ${icalBien.code}.`, 'success');
      setIcalBien(null);
      setIcalUrlInput('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la connexion du flux iCal.'), 'error');
    } finally {
      setIcalBusyId(null);
    }
  };

  const handleSyncIcal = async (bien: Bien) => {
    setIcalBusyId(bien.id);
    try {
      const res = await syncBienIcal(bien.id);
      const created = res.data?.created_turnovers || 0;
      addToast(
        `Synchronisation iCal terminée (${res.data?.events_found ?? 0} événement(s), ${created} nouvelle(s) proposition(s)).`,
        'success'
      );
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Échec de la synchronisation iCal.'), 'error');
    } finally {
      setIcalBusyId(null);
    }
  };

  const handleRetirerIcal = async (bien: Bien) => {
    setIcalBusyId(bien.id);
    try {
      await retirerBienIcal(bien.id);
      addToast(`Flux iCal retiré pour ${bien.code}.`, 'success');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Impossible de retirer le flux iCal.'), 'error');
    } finally {
      setIcalBusyId(null);
    }
  };

  // Tab 5: Accord Remise / Signalement & Instructions Objets
  const handleSubmitAccord = async () => {
    const proof = accordPreuvePhoto.trim() || accordPreuveText.trim();
    if (accordDecision === 'accepte' && !proof) {
      addToast("Une preuve écrite ou capture d'accord est obligatoire pour accepter.", 'warning');
      return;
    }
    setIncidentBusy(true);
    try {
      if (accordRemiseCmd) {
        await accordRemiseEnEtat(accordRemiseCmd.id, {
          decision: accordDecision === 'accepte' ? 'accepte' : 'refusee',
          accord_preuve: proof || 'Refus client depuis le portail',
        });
        addToast('Réponse sur la remise en état enregistrée.', 'success');
        setAccordRemiseCmd(null);
      } else if (accordRemiseSig) {
        await accordClientSignalement(accordRemiseSig.id, {
          accord_client: accordDecision,
          accord_preuve: proof || 'Refus client depuis le portail',
        });
        addToast('Réponse sur le signalement enregistrée.', 'success');
        setAccordRemiseSig(null);
      }
      setAccordPreuveText('');
      setAccordPreuvePhoto('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'envoi de votre décision."), 'error');
    } finally {
      setIncidentBusy(false);
    }
  };

  const handleSaveObjetInstruction = async (obj: ObjetTrouve) => {
    const val = (objInstructions[obj.id] || '').trim();
    if (!val) {
      addToast('Veuillez indiquer une instruction de restitution.', 'warning');
      return;
    }
    setObjSavingId(obj.id);
    try {
      await indiquerInstructionObjetTrouve(obj.id, { instruction_client: val });
      addToast('Instruction transmise à nos équipes.', 'success');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'enregistrement de l'instruction."), 'error');
    } finally {
      setObjSavingId(null);
    }
  };

  // Tab 6: Virement
  const handleDeclarerVirement = async () => {
    if (!virementFacture || !virRef.trim()) {
      addToast('La référence du virement est obligatoire.', 'warning');
      return;
    }
    setVirSubmitting(true);
    try {
      await declarerVirementAirbnb(virementFacture.id, {
        reference: virRef.trim(),
        montant_declare: virMontant ? Number(virMontant) : undefined,
        justificatif_url: virJustif.trim() || undefined,
      });
      addToast('Déclaration de virement enregistrée et transmise à la facturation.', 'success');
      setVirementFacture(null);
      setVirRef('');
      setVirJustif('');
      await loadClientWorkspace();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la déclaration de virement.'), 'error');
    } finally {
      setVirSubmitting(false);
    }
  };

  const renderFiletDetailCard = (filet: FiletLinge) => {
    const runnerMap = filet.comptage_runner || {};
    const laverieMap = filet.comptage_laverie || {};
    const detailsMap = filet.details_articles?.details_articles || {};
    const keys = Array.from(
      new Set([
        ...Object.keys(detailsMap),
        ...Object.keys(laverieMap),
        ...Object.keys(runnerMap),
      ])
    ).filter(
      (k) =>
        Number(detailsMap[k] || 0) > 0 ||
        Number(laverieMap[k] || 0) > 0 ||
        Number(runnerMap[k] || 0) > 0
    );

    return (
      <div className="ec-filet-box" key={filet.id}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong>Filet {filet.code_filet}</strong>
            <span className="ec-badge ec-badge--teal">{filet.statut}</span>
            {filet.est_fige && <span className="ec-badge ec-badge--green">Montant figé : {formatDh(filet.montant)}</span>}
          </div>
          <div style={{ fontSize: 12, color: '#475569' }}>
            {filet.total_pieces} pièce(s) • <strong>{filet.sets_calcules} set(s) complet(s)</strong>
            {filet.pieces_supp_calculees > 0 ? ` + ${filet.pieces_supp_calculees} pièce(s) hors-set` : ''}
          </div>
        </div>

        {filet.details_articles?.article_limitant && (
          <div style={{ fontSize: 12, color: '#0f766e' }}>
            Article limitant le calcul des sets :{' '}
            <strong>
              {ARTICLE_LABELS[filet.details_articles.article_limitant] ||
                filet.details_articles.article_limitant}
            </strong>
          </div>
        )}

        {keys.length > 0 ? (
          <table className="ec-mini-table">
            <thead>
              <tr>
                <th>Article (détail linge)</th>
                <th>Comptage Runner</th>
                <th>Comptage Laverie (référence)</th>
                <th>Retenu / Set</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const rVal = Number(runnerMap[k] ?? 0);
                const lVal = Number(laverieMap[k] ?? 0);
                const dVal = Number(detailsMap[k] ?? lVal ?? rVal ?? 0);
                return (
                  <tr key={`${filet.id}-${k}`}>
                    <td>
                      <strong>{ARTICLE_LABELS[k] || k}</strong>
                    </td>
                    <td>{rVal}</td>
                    <td>{lVal}</td>
                    <td>
                      <strong>{dVal}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Comptage article par article en attente de saisie laverie.
          </div>
        )}

        {filet.observations && filet.observations.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: 12, color: '#991b1b' }}>
              Observations linge (abîmé / taché / manquant) :
            </strong>
            {filet.observations.map((obs) => (
              <div key={obs.id} className="ec-callout ec-callout--red">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <span>
                    <strong>{ARTICLE_LABELS[obs.article] || obs.article}</strong> × {obs.quantite} —{' '}
                    {obs.motif}
                  </span>
                  <span className="ec-badge ec-badge--slate">
                    {obs.facturee
                      ? `Facturé (${formatDh(obs.montant_facture)})`
                      : 'Non facturé (linge restitué)'}
                  </span>
                </div>
                {(obs.message_commercial || obs.note) && (
                  <div style={{ marginTop: 4 }}>{obs.message_commercial || obs.note}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (!isNativePortalClient && !isBackofficePreview) {
    return (
      <div className="ab-page ec-page">
        <div className="ab-card" style={{ padding: 28, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px' }}>Portail Conciergerie</h2>
          <p style={{ margin: 0, color: '#64748b' }}>
            Cet espace est destiné aux comptes Conciergerie (portail client) ainsi qu'à la prévisualisation Commercial / Admin.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ab-page ec-page">
      <div className="ab-header">
        <div>
          <h1 className="ab-title">
            Espace Conciergerie{' '}
            {clientDetail
              ? `— ${clientDetail.full_name || `${clientDetail.first_name} ${clientDetail.last_name}`}`
              : ''}
          </h1>
          <p className="ab-subtitle">
            Validation des check-outs iCal, suivi des passages & détail linge article par article, logements, incidents et factures.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="ab-btn ab-btn--ghost"
            onClick={loadClientWorkspace}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualiser
          </button>
          <button
            type="button"
            className="ab-btn ab-btn--ghost"
            onClick={async () => {
              await useAuthStore.getState().logout();
              window.location.href = '/login';
            }}
          >
            <LogOut size={14} /> Déconnexion
          </button>
        </div>
      </div>

      {/* Backoffice Preview Switcher */}
      {isBackofficePreview && (
        <div className="ec-preview-bar">
          <div style={{ fontSize: 13, fontWeight: 700, color: '#715614' }}>
            Mode prévisualisation back-office ({role}) — Sélectionner un client Conciergerie :
          </div>
          <select
            className="ab-input"
            style={{ maxWidth: 360 }}
            value={selectedClientId ?? ''}
            onChange={(e) => setSelectedClientId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">-- Choisir un client Airbnb --</option>
            {previewClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_name || c.full_name || `${c.first_name} ${c.last_name}`}
                {c.trigramme ? ` (${c.trigramme})` : ''}
                {c.statut_airbnb === 'suspendu' ? ' [SUSPENDU]' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Prominent Suspension Banner */}
      {isSuspended && (
        <div className="ec-suspension-banner">
          <AlertOctagon size={28} color="#dc2626" />
          <div>
            <div className="ec-suspension-title">
              Compte temporairement suspendu pour facture échue — Nouvelles réservations bloquées
            </div>
            <div style={{ fontSize: 13, marginTop: 3 }}>
              Veuillez régler vos factures échues dans l'onglet <strong>Mes Factures</strong> et déclarer votre virement avec justificatif pour rétablir immédiatement vos réservations.
            </div>
          </div>
        </div>
      )}

      {/* Preavis 15j alert */}
      {clientDetail?.reclassement_preavis_envoye_le && (
        <div className="ec-callout ec-callout--red" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertTriangle size={18} />
          <div>
            <strong>Préavis de reclassement (15 jours) envoyé le {formatDateTimeFr(clientDetail.reclassement_preavis_envoye_le)} :</strong>{' '}
            votre portefeuille compte actuellement {activeBiensCount}/3 biens actifs. Passez à 3 biens actifs avant la fin du préavis pour conserver le statut Conciergerie.
          </div>
        </div>
      )}

      {/* Status strip + 5 prochaines echeances */}
      {clientDetail && (
        <div className="ec-status-strip">
          <div className="ec-status-card">
            <div className="ec-status-label">Statut Conciergerie</div>
            <div className="ec-status-main" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{clientDetail.eligible_conciergerie ? 'Conciergerie Éligible' : 'Sous seuil Conciergerie'}</span>
              <span
                className={`ec-badge ${
                  clientDetail.eligible_conciergerie ? 'ec-badge--green' : 'ec-badge--amber'
                }`}
              >
                {activeBiensCount} / 3 biens actifs
              </span>
            </div>
          </div>
          <div className="ec-status-card">
            <div className="ec-status-label">Facturation & Probatoire</div>
            <div className="ec-status-main" style={{ fontSize: 15 }}>
              {clientDetail.mode_paiement_airbnb || 'fin_quinzaine'}
            </div>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {clientDetail.en_periode_probatoire && clientDetail.probatoire_jusqu_au
                ? `Période probatoire jusqu'au ${clientDetail.probatoire_jusqu_au}`
                : 'Cycle standard actif'}
            </div>
          </div>
          <div className="ec-status-card">
            <div className="ec-status-label">Actions en attente</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              <span className="ec-badge ec-badge--gold">{propositions.length} prop. iCal</span>
              <span className="ec-badge ec-badge--red">
                {pendingRemises.length +
                  signalements.filter((s) => s.accord_client === 'en_attente').length}{' '}
                accord(s) requis
              </span>
              <span className="ec-badge ec-badge--teal">
                {factures.filter((f) => ['en_attente', 'partiel'].includes(f.statut)).length} facture(s) à payer
              </span>
            </div>
          </div>
          <div className="ec-status-card">
            <div className="ec-status-label">Mon interlocutrice dédiée</div>
            <div className="ec-status-main" style={{ fontSize: 15 }}>
              {clientDetail.assigned_commercial_name || clientDetail.commercial_name || 'Service Commercial Airbnb'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, fontSize: 12 }}>
              {clientDetail.assigned_commercial_phone && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <a
                    href={`tel:${clientDetail.assigned_commercial_phone}`}
                    style={{ color: '#054a40', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}
                  >
                    <Phone size={12} /> {clientDetail.assigned_commercial_phone}
                  </a>
                  <a
                    href={`https://wa.me/${clientDetail.assigned_commercial_phone.replace(/[^\d]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ec-badge ec-badge--green"
                    style={{ textDecoration: 'none' }}
                  >
                    WhatsApp
                  </a>
                </div>
              )}
              {clientDetail.assigned_commercial_email && (
                <a
                  href={`mailto:${clientDetail.assigned_commercial_email}`}
                  style={{ color: '#475569', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Mail size={12} /> {clientDetail.assigned_commercial_email}
                </a>
              )}
              {!clientDetail.assigned_commercial_phone && !clientDetail.assigned_commercial_email && (
                <span style={{ color: '#64748b' }}>Contactez l'agence pour toute demande hors cut-off.</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5 prochaines échéances strip */}
      {calendrier.length > 0 && (
        <div className="ab-card" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#054a40', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} /> Vos 5 prochaines échéances de facturation
          </div>
          <div className="ec-echeances-list">
            {calendrier.map((item, idx) => (
              <div className="ec-echeance-pill" key={`ec-cal-${idx}`}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                  Échéance {item.date_echeance}
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  Période : {item.periode_debut} → {item.periode_fin}
                </div>
                <div style={{ fontSize: 11, color: '#054a40', marginTop: 2 }}>
                  Émis le {item.date_emission}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="ab-subtabs">
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'propositions' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('propositions')}
        >
          Propositions iCal ({propositions.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'interventions' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('interventions')}
        >
          Mes Interventions & Linge Détaillé ({interventions.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'demande' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('demande')}
        >
          + Nouvelle Demande de Passage
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'logements' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('logements')}
        >
          Mes Logements ({biens.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'incidents' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('incidents')}
        >
          Incidents, Remises & Objets ({pendingRemises.length + signalements.length + objetsTrouves.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'factures' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('factures')}
        >
          Mes Factures & Virement ({factures.length})
        </button>
      </div>

      {/* TAB 1: PROPOSITIONS iCal */}
      {activeTab === 'propositions' && (
        <>
          {propositions.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucune proposition iCal en attente de confirmation. Synchronisez vos calendriers dans l'onglet <strong>Mes Logements</strong> ou créez une demande manuelle.
            </div>
          ) : (
            <>
              <div
                className="ab-card"
                style={{
                  padding: '12px 16px',
                  marginBottom: 14,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 13, color: '#334155' }}>
                  <strong>{propositions.length}</strong> proposition(s) iCal en attente —{' '}
                  <strong style={{ color: '#054a40' }}>{eligiblePropositions.length}</strong> éligible(s) au cut-off.
                </div>
                <button
                  type="button"
                  className="ab-btn ab-btn--primary"
                  disabled={isSuspended || batchConfirming || eligiblePropositions.length === 0}
                  onClick={handleConfirmerToutesProps}
                >
                  <CheckCheck size={15} />{' '}
                  {batchConfirming
                    ? 'Confirmation en bloc...'
                    : `Tout confirmer (${eligiblePropositions.length} éligible${eligiblePropositions.length > 1 ? 's' : ''})`}
                </button>
              </div>
              <div className="ec-card-grid">
                {propositions.map((cmd) => {
                  const bien = biensById[String(cmd.bien)];
                  const isNoLinenCity = isNoLinenOrReassortCity(bien?.ville || cmd.bien_ville);
                  const draft = getPropDraft(cmd);
                  const cutoff = checkClientCutoff(cmd.date_prestation, draft.heure_prestation);
                  return (
                    <div className="ec-card" key={cmd.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <strong style={{ fontSize: 15 }}>
                            {cmd.bien_code} {cmd.bien_nom ? `— ${cmd.bien_nom}` : ''}
                          </strong>
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                            Check-out iCal détecté le <strong>{cmd.date_prestation}</strong> • {cmd.numero}
                          </div>
                        </div>
                        <span className="ec-badge ec-badge--gold">iCal à confirmer</span>
                      </div>

                      <div className={`ec-callout ${cutoff.allowed ? 'ec-callout--teal' : 'ec-callout--red'}`}>
                        {cutoff.message}
                      </div>

                      {isNoLinenCity && (
                        <div className="ec-callout ec-callout--gold">
                          <strong>Règle {bien?.ville || cmd.bien_ville} :</strong> prestation ménage seul (service linge & réassort disponibles à Casablanca uniquement).
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div className="ab-field">
                          <label className="ab-label">Heure souhaitée</label>
                          <input
                            type="time"
                            className="ab-input"
                            value={draft.heure_prestation}
                            onChange={(e) =>
                              updatePropDraft(cmd, { heure_prestation: e.target.value })
                            }
                          />
                        </div>
                        <div className="ab-field">
                          <label className="ab-label">Nature linge</label>
                          <select
                            className="ab-input"
                            disabled={isNoLinenCity}
                            value={isNoLinenCity ? 'sans_linge' : draft.nature_linge}
                            onChange={(e) =>
                              updatePropDraft(cmd, { nature_linge: e.target.value as NatureLinge })
                            }
                          >
                            <option value="depot_ramassage">Dépôt + Ramassage</option>
                            <option value="depot_seul">Dépôt seul</option>
                            <option value="ramassage_seul">Ramassage seul</option>
                            <option value="sans_linge">Ménage seul (sans linge)</option>
                          </select>
                        </div>
                      </div>

                      <div className="ab-field">
                        <label className="ab-label">Réassort exclusif</label>
                        <select
                          className="ab-input"
                          disabled={isNoLinenCity}
                          value={isNoLinenCity ? 'aucun' : draft.reassort}
                          onChange={(e) =>
                            updatePropDraft(cmd, { reassort: e.target.value as ReassortChoice })
                          }
                        >
                          <option value="aucun">Aucun réassort</option>
                          <option value="reassort_essentiel">Réassort Essentiel (+49 DH)</option>
                          <option value="reassort_confort">Réassort Confort (+79 DH)</option>
                        </select>
                      </div>

                      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={draft.video}
                            onChange={(e) => updatePropDraft(cmd, { video: e.target.checked })}
                          />
                          Vidéo clôture (+10 DH)
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={draft.materiel}
                            onChange={(e) => updatePropDraft(cmd, { materiel: e.target.checked })}
                          />
                          Matériel ménage (+29 DH)
                        </label>
                      </div>

                      <div className="ab-field">
                        <label className="ab-label">Consigne ponctuelle</label>
                        <input
                          type="text"
                          className="ab-input"
                          value={draft.consigne_ponctuelle}
                          onChange={(e) =>
                            updatePropDraft(cmd, { consigne_ponctuelle: e.target.value })
                          }
                          placeholder="Ex: Voyageurs sortis tôt, code boîte inchangé..."
                        />
                      </div>

                      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                        <button
                          type="button"
                          className="ab-btn ab-btn--primary"
                          style={{ flex: 1 }}
                          disabled={isSuspended || !cutoff.allowed || propBusyId === cmd.id}
                          onClick={() => handleConfirmerProp(cmd)}
                        >
                          <Check size={14} />{' '}
                          {propBusyId === cmd.id ? 'Confirmation...' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost"
                          disabled={propBusyId === cmd.id}
                          onClick={() => {
                            setRejectTarget(cmd);
                            setRejectMotif('');
                          }}
                        >
                          Rejeter
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: MES INTERVENTIONS & LINGE DETAILLE (ZERO AGENT/RUNNER IDENTITY) */}
      {activeTab === 'interventions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {interventions.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucune intervention confirmée ou passée pour le moment.
            </div>
          ) : (
            interventions.map((cmd) => {
              const linkedFilets = filets.filter(
                (f) => f.commande_ramassage === cmd.id || f.commande_depot === cmd.id
              );
              const isModifiableStatut = ['saisie', 'confirmee', 'remontee_tdb', 'assignee'].includes(cmd.statut);
              const cmdCutoff = checkClientCutoff(cmd.date_prestation, cmd.heure_prestation?.slice(0, 5) || '11:00');
              return (
                <div className="ec-card" key={cmd.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 15 }}>{cmd.numero}</strong>
                        <span className="ec-badge ec-badge--teal">{cmd.bien_code}</span>
                        {cmd.bien_nom && <span style={{ fontSize: 13, color: '#475569' }}>{cmd.bien_nom}</span>}
                      </div>
                      <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 3 }}>
                        Prévue le <strong>{cmd.date_prestation}</strong> à{' '}
                        <strong>{cmd.heure_prestation?.slice(0, 5)}</strong> •{' '}
                        {NATURE_LINGE_LABELS[cmd.nature_linge] || cmd.nature_linge}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ color: '#054a40', fontSize: 15 }}>
                        {formatDh(cmd.total_ttc)}
                      </strong>
                      <span
                        className={`ec-badge ${
                          ['cloturee', 'facturable', 'facturee'].includes(cmd.statut)
                            ? 'ec-badge--green'
                            : cmd.statut === 'suspendue' || cmd.statut === 'ecart_linge'
                            ? 'ec-badge--red'
                            : 'ec-badge--amber'
                        }`}
                      >
                        {STATUT_CMD_LABELS[cmd.statut] || cmd.statut}
                      </span>
                    </div>
                  </div>

                  {isModifiableStatut && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      {cmdCutoff.allowed && !isSuspended ? (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="ab-btn ab-btn--ghost ab-btn--sm"
                            onClick={() => openEditCommandeModal(cmd)}
                          >
                            <Pencil size={13} /> Modifier
                          </button>
                          <button
                            type="button"
                            className="ab-btn ab-btn--ghost ab-btn--sm"
                            style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                            onClick={() => {
                              setCancelCmd(cmd);
                              setCancelMotif('');
                            }}
                          >
                            <Ban size={13} /> Annuler
                          </button>
                        </div>
                      ) : (
                        <span className="ec-badge ec-badge--slate">
                          Hors délai cut-off — contacter votre interlocutrice
                        </span>
                      )}
                    </div>
                  )}

                  {cmd.options && cmd.options.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {cmd.options.map((o, idx) => (
                        <span key={`${cmd.id}-opt-${idx}`} className="ec-badge ec-badge--slate">
                          {o.label} ({o.prix} DH)
                        </span>
                      ))}
                    </div>
                  )}

                  {cmd.photos_cloture && cmd.photos_cloture.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                        Photos de clôture ({cmd.photos_cloture.length}) :
                      </div>
                      <div className="ec-thumbs">
                        {cmd.photos_cloture.map((url, idx) => (
                          <a key={`${cmd.id}-ph-${idx}`} href={resolveAirbnbMediaUrl(url)} target="_blank" rel="noreferrer">
                            <img src={resolveAirbnbMediaUrl(url)} alt={`Clôture ${idx + 1}`} className="ec-thumb" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {linkedFilets.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#054a40' }}>
                        Suivi linge lié (détail article par article) :
                      </div>
                      {linkedFilets.map((f) => renderFiletDetailCard(f))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Also show client's filets not directly displayed above if any */}
          {filets.length > 0 && (
            <div className="ab-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, color: '#054a40' }}>
                Vue consolidée de tous vos filets de linge ({filets.length})
              </h3>
              {filets.map((f) => renderFiletDetailCard(f))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: NOUVELLE DEMANDE DE PASSAGE */}
      {activeTab === 'demande' && (
        <div className="ec-order-layout">
          <div className="ab-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>Demander un nouveau passage ménage / linge</h3>

            {isSuspended && (
              <div className="ec-callout ec-callout--red">
                <strong>Réservation bloquée :</strong> votre compte est suspendu pour impayé.
              </div>
            )}

            <div className="ab-field">
              <label className="ab-label">Logement *</label>
              <select
                className="ab-input"
                value={orderBienId}
                onChange={(e) => setOrderBienId(e.target.value)}
              >
                <option value="">-- Choisir un logement --</option>
                {biens.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.nom_bien || b.adresse} ({b.ville}
                    {b.statut_activation === 'en_validation' ? ' • En validation' : ''})
                  </option>
                ))}
              </select>
            </div>

            {orderIsRabat && (
              <div className="ec-callout ec-callout--gold">
                <strong>Règle Rabat :</strong> les logements situés à Rabat sont éligibles uniquement au ménage seul (service linge désactivé).
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Date d'intervention *</label>
                <input
                  type="date"
                  className="ab-input"
                  value={orderDate}
                  min={addDaysIso(todayIso, 1)}
                  onChange={(e) => setOrderDate(e.target.value)}
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Heure de passage *</label>
                <input
                  type="time"
                  className="ab-input"
                  value={orderHeure}
                  onChange={(e) => setOrderHeure(e.target.value)}
                />
              </div>
            </div>

            <div className={`ec-callout ${orderCutoff.allowed ? 'ec-callout--teal' : 'ec-callout--red'}`}>
              {quoteData?.cutoff?.message || orderCutoff.message}
            </div>

            <div className="ab-field">
              <label className="ab-label">Prestation linge</label>
              <select
                className="ab-input"
                disabled={orderIsRabat}
                value={orderIsRabat ? 'sans_linge' : orderLinge}
                onChange={(e) => setOrderLinge(e.target.value as NatureLinge)}
              >
                <option value="depot_ramassage">Dépôt linge propre + Ramassage linge sale</option>
                <option value="depot_seul">Dépôt linge propre uniquement</option>
                <option value="ramassage_seul">Ramassage linge sale uniquement</option>
                <option value="sans_linge">Ménage seul (sans linge)</option>
              </select>
            </div>

            <div className="ab-field">
              <label className="ab-label">
                Réassort consommables (exclusif{orderIsRabat ? ' — indisponible hors Casablanca' : ''})
              </label>
              <div className="ec-radio-row">
                <button
                  type="button"
                  className={`ec-radio-card ${orderReassort === 'aucun' ? 'is-active' : ''}`}
                  onClick={() => setOrderReassort('aucun')}
                >
                  <strong>Aucun réassort</strong>
                  <span style={{ fontSize: 12, color: '#64748b' }}>0 DH</span>
                </button>
                <button
                  type="button"
                  disabled={orderIsRabat}
                  className={`ec-radio-card ${orderReassort === 'reassort_essentiel' ? 'is-active' : ''}`}
                  onClick={() => {
                    if (orderIsRabat) return;
                    setOrderReassort((prev) =>
                      prev === 'reassort_essentiel' ? 'aucun' : 'reassort_essentiel'
                    );
                  }}
                >
                  <strong>Réassort Essentiel</strong>
                  <span style={{ fontSize: 12, color: '#054a40' }}>+49 DH</span>
                </button>
                <button
                  type="button"
                  disabled={orderIsRabat}
                  className={`ec-radio-card ${orderReassort === 'reassort_confort' ? 'is-active' : ''}`}
                  onClick={() => {
                    if (orderIsRabat) return;
                    setOrderReassort((prev) =>
                      prev === 'reassort_confort' ? 'aucun' : 'reassort_confort'
                    );
                  }}
                >
                  <strong>Réassort Confort</strong>
                  <span style={{ fontSize: 12, color: '#054a40' }}>+79 DH</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={orderVideo}
                  onChange={(e) => setOrderVideo(e.target.checked)}
                />
                Vidéo de clôture (+10 DH)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={orderMateriel}
                  onChange={(e) => setOrderMateriel(e.target.checked)}
                />
                Matériel & produits ménage (+29 DH)
              </label>
            </div>

            <div className="ab-field">
              <label className="ab-label">Consigne ponctuelle</label>
              <textarea
                className="ab-input"
                rows={2}
                value={orderConsigne}
                onChange={(e) => setOrderConsigne(e.target.value)}
                placeholder="Instructions particulières d'accès ou d'entretien..."
              />
            </div>

            <div>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={
                  isSuspended ||
                  orderSubmitting ||
                  !orderBienId ||
                  !orderCutoff.allowed ||
                  quoteData?.cutoff?.allowed === false
                }
                onClick={handleSubmitOrder}
              >
                <Send size={14} />{' '}
                {orderSubmitting ? 'Envoi en cours...' : 'Envoyer la demande de passage'}
              </button>
            </div>
          </div>

          <div className="ab-card" style={{ padding: 18, height: 'fit-content' }}>
            <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={16} color="#054a40" /> Estimation tarifaire
            </h3>
            {quoteLoading ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>Calcul en cours...</div>
            ) : !quoteData?.pricing ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>
                Sélectionnez un logement et une date pour obtenir le devis instantané.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Ménage ({quoteData.pricing.typologie})</span>
                  <strong>{formatDh(quoteData.pricing.prix_menage)}</strong>
                </div>
                {quoteData.pricing.tarif_repli_applique && (
                  <div className="ec-callout ec-callout--gold">
                    Tarif repli appliqué (&lt;3 biens actifs)
                  </div>
                )}
                {Number(quoteData.pricing.supplement_zone || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Supplément zone éloignée</span>
                    <strong>{formatDh(quoteData.pricing.supplement_zone)}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Options & Réassort</span>
                  <strong>{formatDh(quoteData.pricing.prix_options)}</strong>
                </div>
                <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '4px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800, color: '#054a40' }}>
                  <span>Total TTC (hors linge)</span>
                  <span>{formatDh(quoteData.pricing.total_ttc_hors_linge)}</span>
                </div>
                {!orderIsRabat && orderLinge !== 'sans_linge' && (
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    Le coût linge est calculé au réel après comptage laverie (50 DH / set complet ou forfait minimum 50 DH).
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MES LOGEMENTS */}
      {activeTab === 'logements' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 13, color: '#475569' }}>
              {biens.length} logement(s) enregistré(s) • <strong>{activeBiensCount} actif(s)</strong>
            </div>
            <button
              type="button"
              className="ab-btn ab-btn--primary"
              onClick={() => setAddBienOpen(true)}
            >
              <Plus size={14} /> Demander l'ajout d'un bien
            </button>
          </div>

          {biens.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucun logement rattaché à ce compte.
            </div>
          ) : (
            <div className="ec-card-grid">
              {biens.map((b) => (
                <div className="ec-card" key={b.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Home size={15} color="#054a40" />
                        <strong>{b.code}</strong>
                        {b.nom_bien && <span>— {b.nom_bien}</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {b.typologie} • {b.ville} ({b.quartier}) • {b.adresse}
                      </div>
                    </div>
                    <span
                      className={`ec-badge ${
                        b.statut_activation === 'en_validation'
                          ? 'ec-badge--amber'
                          : b.is_active
                          ? 'ec-badge--green'
                          : 'ec-badge--slate'
                      }`}
                    >
                      {b.statut_activation === 'en_validation'
                        ? 'En validation'
                        : b.is_active
                        ? 'Actif'
                        : 'Inactif'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {b.ville.toLowerCase() === 'rabat' && (
                      <span className="ec-badge ec-badge--gold">Rabat — Ménage seul</span>
                    )}
                    {b.zone_eloignee && (
                      <span className="ec-badge ec-badge--amber">Zone éloignée (+50 DH)</span>
                    )}
                    <span className="ec-badge ec-badge--slate">
                      {b.chambres} ch. • {b.salles_de_bain} SdB
                    </span>
                  </div>

                  {b.ical_url ? (
                    <div className="ec-callout ec-callout--teal">
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Calendrier iCal connecté</div>
                      <div style={{ fontSize: 11.5, wordBreak: 'break-all', opacity: 0.9 }}>
                        {b.ical_url}
                      </div>
                      <div style={{ fontSize: 11, marginTop: 4 }}>
                        Dernière synchro : {formatDateTimeFr(b.ical_derniere_lecture)}
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button
                          type="button"
                          className="ab-btn ab-btn--primary ab-btn--sm"
                          disabled={icalBusyId === b.id}
                          onClick={() => handleSyncIcal(b)}
                        >
                          <RefreshCw size={12} /> Synchroniser iCal
                        </button>
                        <button
                          type="button"
                          className="ab-btn ab-btn--ghost ab-btn--sm"
                          disabled={icalBusyId === b.id}
                          onClick={() => handleRetirerIcal(b)}
                        >
                          <Unlink size={12} /> Déconnecter
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="ab-btn ab-btn--ghost ab-btn--sm"
                        onClick={() => {
                          setIcalBien(b);
                          setIcalUrlInput('');
                        }}
                      >
                        <Link2 size={13} /> Connecter flux iCal (Airbnb / Booking / Smoobu)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: INCIDENTS, REMISES EN ETAT & OBJETS TROUVES */}
      {activeTab === 'incidents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Pending Remise en etat */}
          <div className="ab-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 10px' }}>
              Demandes d'accord Remise en état ({pendingRemises.length})
            </h3>
            {pendingRemises.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>
                Aucune demande de remise en état en attente de votre accord.
              </div>
            ) : (
              <div className="ec-card-grid">
                {pendingRemises.map((cmd) => (
                  <div className="ec-card" key={cmd.id}>
                    <div>
                      <strong>{cmd.numero}</strong> — {cmd.bien_code} ({cmd.date_prestation})
                    </div>
                    <div className="ec-callout ec-callout--gold">
                      Heures estimées : <strong>{cmd.remise_en_etat_heures || '—'}h</strong> • Montant proposé :{' '}
                      <strong>{formatDh(cmd.remise_en_etat)}</strong>
                    </div>
                    {cmd.remise_en_etat_photos && cmd.remise_en_etat_photos.length > 0 && (
                      <div className="ec-thumbs">
                        {cmd.remise_en_etat_photos.map((url, idx) => (
                          <a key={`${cmd.id}-re-${idx}`} href={resolveAirbnbMediaUrl(url)} target="_blank" rel="noreferrer">
                            <img src={resolveAirbnbMediaUrl(url)} alt="Preuve remise état" className="ec-thumb" />
                          </a>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="ab-btn ab-btn--primary ab-btn--sm"
                      onClick={() => {
                        setAccordRemiseCmd(cmd);
                        setAccordRemiseSig(null);
                        setAccordDecision('accepte');
                        setAccordPreuveText('');
                        setAccordPreuvePhoto('');
                      }}
                    >
                      Répondre (Accepter / Refuser)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Signalements */}
          <div className="ab-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 10px' }}>Signalements terrain ({signalements.length})</h3>
            {signalements.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>Aucun signalement sur vos interventions.</div>
            ) : (
              <div className="ec-card-grid">
                {signalements.map((s) => (
                  <div className="ec-card" key={s.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>
                        {s.commande_numero} ({s.bien_code})
                      </strong>
                      <span className="ec-badge ec-badge--gold">{s.motif}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13 }}>{s.description}</p>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="ec-badge ec-badge--slate">Statut : {s.statut}</span>
                      <span className="ec-badge ec-badge--teal">Accord : {s.accord_client}</span>
                    </div>
                    {s.accord_client === 'en_attente' && s.statut === 'transmis_client' && (
                      <button
                        type="button"
                        className="ab-btn ab-btn--primary ab-btn--sm"
                        onClick={() => {
                          setAccordRemiseSig(s);
                          setAccordRemiseCmd(null);
                          setAccordDecision('accepte');
                          setAccordPreuveText('');
                          setAccordPreuvePhoto('');
                        }}
                      >
                        Donner mon accord écrit
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Objets Trouves */}
          <div className="ab-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 10px' }}>Objets trouvés ({objetsTrouves.length})</h3>
            {objetsTrouves.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13 }}>Aucun objet trouvé signalé dans vos logements.</div>
            ) : (
              <div className="ec-card-grid">
                {objetsTrouves.map((obj) => (
                  <div className="ec-card" key={obj.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Package size={15} color="#054a40" />
                        <strong>{obj.bien_code}</strong>
                      </div>
                      <span className="ec-badge ec-badge--teal">{obj.statut}</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{obj.description}</div>
                    {obj.piece && <div style={{ fontSize: 12, color: '#64748b' }}>Pièce : {obj.piece}</div>}
                    {(obj.photo_url || obj.photo_mise_en_securite) && (
                      <div className="ec-thumbs">
                        {obj.photo_url && (
                          <a href={resolveAirbnbMediaUrl(obj.photo_url)} target="_blank" rel="noreferrer">
                            <img src={resolveAirbnbMediaUrl(obj.photo_url)} alt="Objet trouvé" className="ec-thumb" />
                          </a>
                        )}
                        {obj.photo_mise_en_securite && (
                          <a href={resolveAirbnbMediaUrl(obj.photo_mise_en_securite)} target="_blank" rel="noreferrer">
                            <img src={resolveAirbnbMediaUrl(obj.photo_mise_en_securite)} alt="Sécurisé" className="ec-thumb" />
                          </a>
                        )}
                      </div>
                    )}

                    {obj.statut !== 'restitue' ? (
                      <div className="ab-field">
                        <label className="ab-label">Votre instruction pour la restitution</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            type="text"
                            className="ab-input"
                            value={objInstructions[obj.id] ?? ''}
                            onChange={(e) =>
                              setObjInstructions((prev) => ({
                                ...prev,
                                [obj.id]: e.target.value,
                              }))
                            }
                            placeholder="Ex: À remettre au concierge / Envoi coursier..."
                          />
                          <button
                            type="button"
                            className="ab-btn ab-btn--primary ab-btn--sm"
                            disabled={objSavingId === obj.id}
                            onClick={() => handleSaveObjetInstruction(obj)}
                          >
                            {objSavingId === obj.id ? '...' : 'Envoyer'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="ec-callout ec-callout--teal">
                        Restitué à <strong>{obj.remis_a}</strong> le {formatDateTimeFr(obj.date_restitution)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: MES FACTURES & DECLARER VIREMENT */}
      {activeTab === 'factures' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {factures.length === 0 ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              Aucune facture émise sur ce compte.
            </div>
          ) : (
            factures.map((f) => (
              <div className="ec-card" key={f.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 16 }}>{f.numero}</strong>
                      <span
                        className={`ec-badge ${
                          f.statut === 'paye'
                            ? 'ec-badge--green'
                            : f.statut === 'partiel'
                            ? 'ec-badge--amber'
                            : f.statut === 'annule'
                            ? 'ec-badge--slate'
                            : 'ec-badge--red'
                        }`}
                      >
                        {f.statut}
                      </span>
                      {f.est_prorata && <span className="ec-badge ec-badge--gold">Prorata</span>}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 3 }}>
                      Période : {f.periode_debut || '—'} → {f.periode_fin || '—'} • Échéance :{' '}
                      <strong>{f.date_echeance || '—'}</strong>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#054a40' }}>
                      {formatDh(f.montant_total)}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Payé : {formatDh(f.montant_paye)} • Reste : <strong>{formatDh(f.reste_a_payer)}</strong>
                    </div>
                  </div>
                </div>

                {f.lignes_airbnb && f.lignes_airbnb.length > 0 && (
                  <table className="ec-mini-table">
                    <thead>
                      <tr>
                        <th>Désignation</th>
                        <th>Commande</th>
                        <th>Montant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {f.lignes_airbnb.map((l) => (
                        <tr key={l.id}>
                          <td>{l.designation}</td>
                          <td>{l.commande_numero || '—'}</td>
                          <td style={{ fontWeight: 700, color: Number(l.montant) < 0 ? '#b91c1c' : undefined }}>
                            {formatDh(l.montant)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {f.virement_reference && (
                  <div className="ec-callout ec-callout--teal">
                    <CheckCircle2 size={14} style={{ display: 'inline', marginRight: 6 }} />
                    Virement déclaré : <strong>{f.virement_reference}</strong>
                    {f.virement_montant_declare ? ` (${formatDh(f.virement_montant_declare)})` : ''} — En attente de rapprochement bancaire.
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ab-btn ab-btn--ghost ab-btn--sm"
                    onClick={async () => {
                      try {
                        const res = await downloadFactureAirbnbPdf(f.id);
                        triggerBlobDownload(res.data, `facture-${f.numero}.pdf`);
                      } catch (err) {
                        addToast(extractApiError(err, 'Erreur téléchargement PDF.'), 'error');
                      }
                    }}
                  >
                    <Download size={13} /> Télécharger PDF
                  </button>
                  {['en_attente', 'partiel'].includes(f.statut) && (
                    <button
                      type="button"
                      className="ab-btn ab-btn--primary ab-btn--sm"
                      onClick={() => {
                        setVirementFacture(f);
                        setVirRef(f.virement_reference || '');
                        setVirMontant(String(f.reste_a_payer || f.montant_total || ''));
                        setVirJustif(f.virement_justificatif_url || '');
                      }}
                    >
                      <CreditCard size={13} /> Déclarer un virement
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* REJECT PROPOSITION MODAL */}
      {rejectTarget && (
        <div className="ab-modal-overlay" onClick={() => setRejectTarget(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Rejeter la proposition {rejectTarget.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setRejectTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body">
              <div className="ab-field">
                <label className="ab-label">Motif du rejet (optionnel)</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={rejectMotif}
                  onChange={(e) => setRejectMotif(e.target.value)}
                  placeholder="Ex: Réservation annulée / Propriétaire sur place..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setRejectTarget(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={propBusyId === rejectTarget.id}
                onClick={handleRejeterProp}
              >
                Confirmer le rejet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD BIEN MODAL (statut_activation: en_validation) */}
      {addBienOpen && (
        <div className="ab-modal-overlay" onClick={() => setAddBienOpen(false)}>
          <div className="ab-modal" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Demander l'ajout d'un logement</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setAddBienOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ec-callout ec-callout--teal">
                Votre logement sera enregistré au statut <strong>En validation</strong> et activé par votre conseiller après vérification des accès.
              </div>
              <div className="ab-field">
                <label className="ab-label">Nom du logement (ex: Loft Gautier)</label>
                <input
                  type="text"
                  className="ab-input"
                  value={nbNom}
                  onChange={(e) => setNbNom(e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="ab-field">
                  <label className="ab-label">Ville *</label>
                  <input
                    type="text"
                    className="ab-input"
                    value={nbVille}
                    onChange={(e) => setNbVille(e.target.value)}
                  />
                </div>
                <div className="ab-field">
                  <label className="ab-label">Quartier *</label>
                  <input
                    type="text"
                    className="ab-input"
                    value={nbQuartier}
                    onChange={(e) => setNbQuartier(e.target.value)}
                  />
                </div>
              </div>
              <div className="ab-field">
                <label className="ab-label">Adresse complète *</label>
                <input
                  type="text"
                  className="ab-input"
                  value={nbAdresse}
                  onChange={(e) => setNbAdresse(e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="ab-field">
                  <label className="ab-label">Typologie</label>
                  <select
                    className="ab-input"
                    value={nbTypologie}
                    onChange={(e) => setNbTypologie(e.target.value as TypologieBien)}
                  >
                    <option value="studio">Studio</option>
                    <option value="1ch">1 chambre</option>
                    <option value="2ch">2 chambres</option>
                    <option value="3ch">3 chambres</option>
                    <option value="4ch">4 chambres</option>
                    <option value="5ch">5 chambres</option>
                    <option value="villa_riad">Villa / Riad</option>
                  </select>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Chambres</label>
                  <input
                    type="number"
                    min="0"
                    className="ab-input"
                    value={nbChambres}
                    onChange={(e) => setNbChambres(Number(e.target.value))}
                  />
                </div>
                <div className="ab-field">
                  <label className="ab-label">SdB</label>
                  <input
                    type="number"
                    min="1"
                    className="ab-input"
                    value={nbSdb}
                    onChange={(e) => setNbSdb(Number(e.target.value))}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="ab-field">
                  <label className="ab-label">Mode d'accès</label>
                  <select
                    className="ab-input"
                    value={nbAccesType}
                    onChange={(e) => setNbAccesType(e.target.value as AccesType)}
                  >
                    <option value="boite_cle">Boîte à clés</option>
                    <option value="gardien">Gardien / Concierge</option>
                    <option value="serrure_connectee">Serrure connectée</option>
                    <option value="physique">Remise en main propre</option>
                  </select>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Service souhaité</label>
                  <select
                    className="ab-input"
                    disabled={nbVille.trim().toLowerCase() === 'rabat'}
                    value={nbVille.trim().toLowerCase() === 'rabat' ? 'menage_seul' : nbService}
                    onChange={(e) =>
                      setNbService(e.target.value as 'menage_et_linge' | 'menage_seul')
                    }
                  >
                    <option value="menage_et_linge">Ménage + Gestion linge</option>
                    <option value="menage_seul">Ménage seul</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                <div className="ab-field">
                  <label className="ab-label">Détail accès (code / gardien)</label>
                  <input
                    type="text"
                    className="ab-input"
                    value={nbAccesDetail}
                    onChange={(e) => setNbAccesDetail(e.target.value)}
                  />
                </div>
                <div className="ab-field">
                  <label className="ab-label">Sets rechange client</label>
                  <input
                    type="number"
                    min="0"
                    className="ab-input"
                    value={nbSetsClient}
                    onChange={(e) => setNbSetsClient(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setAddBienOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={bienSubmitting}
                onClick={handleCreateBien}
              >
                <Building2 size={14} />{' '}
                {bienSubmitting ? 'Envoi...' : 'Soumettre la demande'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONNECTER iCAL MODAL */}
      {icalBien && (
        <div className="ab-modal-overlay" onClick={() => setIcalBien(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Connecter iCal — {icalBien.code}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setIcalBien(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body">
              <div className="ab-field">
                <label className="ab-label">URL du calendrier iCal (.ics)</label>
                <input
                  type="url"
                  className="ab-input"
                  value={icalUrlInput}
                  onChange={(e) => setIcalUrlInput(e.target.value)}
                  placeholder="https://www.airbnb.com/calendar/ical/..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setIcalBien(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={icalBusyId === icalBien.id}
                onClick={handleConnectIcal}
              >
                {icalBusyId === icalBien.id ? 'Connexion...' : 'Connecter & Synchroniser'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACCORD REMISE EN ETAT / SIGNALEMENT MODAL */}
      {(accordRemiseCmd || accordRemiseSig) && (
        <div
          className="ab-modal-overlay"
          onClick={() => {
            setAccordRemiseCmd(null);
            setAccordRemiseSig(null);
          }}
        >
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>
                Répondre à la demande d'accord —{' '}
                {accordRemiseCmd?.numero || accordRemiseSig?.commande_numero}
              </h3>
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                onClick={() => {
                  setAccordRemiseCmd(null);
                  setAccordRemiseSig(null);
                }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Votre décision</label>
                <select
                  className="ab-input"
                  value={accordDecision}
                  onChange={(e) => setAccordDecision(e.target.value as 'accepte' | 'refuse')}
                >
                  <option value="accepte">Accepter le supplément (preuve requise)</option>
                  <option value="refuse">Refuser le supplément</option>
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Confirmation écrite *</label>
                <input
                  type="text"
                  className="ab-input"
                  value={accordPreuveText}
                  onChange={(e) => setAccordPreuveText(e.target.value)}
                  placeholder="Ex: Bon pour accord sur le supplément de remise en état..."
                />
              </div>
              <AirbnbPhotoUploader
                label="Ou joindre une capture d'accord (optionnel)"
                value={accordPreuvePhoto}
                onChange={setAccordPreuvePhoto}
                category="incident"
              />
            </div>
            <div className="ab-modal-foot">
              <button
                type="button"
                className="ab-btn ab-btn--ghost"
                onClick={() => {
                  setAccordRemiseCmd(null);
                  setAccordRemiseSig(null);
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={incidentBusy}
                onClick={handleSubmitAccord}
              >
                {incidentBusy ? 'Envoi...' : 'Confirmer ma réponse'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODIFIER INTERVENTION MODAL (F-02) */}
      {editCmd && (() => {
        const editBien = biensById[String(editCmd.bien)];
        const editNoLinen = isNoLinenOrReassortCity(editBien?.ville || editCmd.bien_ville);
        const editCutoff = checkClientCutoff(editCmd.date_prestation, editHeure);
        return (
          <div className="ab-modal-overlay" onClick={() => setEditCmd(null)}>
            <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ab-modal-head">
                <h3>Modifier l'intervention — {editCmd.numero}</h3>
                <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setEditCmd(null)}>
                  <X size={16} />
                </button>
              </div>
              <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className={`ec-callout ${editCutoff.allowed ? 'ec-callout--teal' : 'ec-callout--red'}`}>
                  {editCutoff.message}
                </div>
                {editNoLinen && (
                  <div className="ec-callout ec-callout--gold">
                    <strong>Règle {editBien?.ville || editCmd.bien_ville} :</strong> ménage seul (linge & réassort Casablanca uniquement).
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="ab-field">
                    <label className="ab-label">Heure de passage</label>
                    <input
                      type="time"
                      className="ab-input"
                      value={editHeure}
                      onChange={(e) => setEditHeure(e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Prestation linge</label>
                    <select
                      className="ab-input"
                      disabled={editNoLinen}
                      value={editNoLinen ? 'sans_linge' : editLinge}
                      onChange={(e) => setEditLinge(e.target.value as NatureLinge)}
                    >
                      <option value="depot_ramassage">Dépôt + Ramassage</option>
                      <option value="depot_seul">Dépôt seul</option>
                      <option value="ramassage_seul">Ramassage seul</option>
                      <option value="sans_linge">Ménage seul (sans linge)</option>
                    </select>
                  </div>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Réassort consommables</label>
                  <select
                    className="ab-input"
                    disabled={editNoLinen}
                    value={editNoLinen ? 'aucun' : editReassort}
                    onChange={(e) => setEditReassort(e.target.value as ReassortChoice)}
                  >
                    <option value="aucun">Aucun réassort</option>
                    <option value="reassort_essentiel">Réassort Essentiel (+49 DH)</option>
                    <option value="reassort_confort">Réassort Confort (+79 DH)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={editVideo}
                      onChange={(e) => setEditVideo(e.target.checked)}
                    />
                    Vidéo de clôture (+10 DH)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={editMateriel}
                      onChange={(e) => setEditMateriel(e.target.checked)}
                    />
                    Matériel ménage (+29 DH)
                  </label>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Consigne ponctuelle</label>
                  <textarea
                    className="ab-input"
                    rows={2}
                    value={editConsigne}
                    onChange={(e) => setEditConsigne(e.target.value)}
                    placeholder="Instructions d'accès ou d'entretien..."
                  />
                </div>
              </div>
              <div className="ab-modal-foot">
                <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setEditCmd(null)}>
                  Annuler
                </button>
                <button
                  type="button"
                  className="ab-btn ab-btn--primary"
                  disabled={editSubmitting || !editCutoff.allowed}
                  onClick={handleSaveEditCommande}
                >
                  {editSubmitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ANNULER INTERVENTION MODAL (F-02) */}
      {cancelCmd && (
        <div className="ab-modal-overlay" onClick={() => setCancelCmd(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Annuler l'intervention — {cancelCmd.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setCancelCmd(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13, color: '#475569' }}>
                Logement <strong>{cancelCmd.bien_code}</strong> — passage prévu le{' '}
                <strong>{cancelCmd.date_prestation}</strong> à{' '}
                <strong>{cancelCmd.heure_prestation?.slice(0, 5)}</strong>.
              </div>
              <div className="ab-field">
                <label className="ab-label">Motif d'annulation *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={cancelMotif}
                  onChange={(e) => setCancelMotif(e.target.value)}
                  placeholder="Ex: Réservation voyageur annulée, séjour prolongé..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setCancelCmd(null)}>
                Retour
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                style={{ background: '#dc2626', borderColor: '#dc2626' }}
                disabled={cancelSubmitting || !cancelMotif.trim()}
                onClick={handleConfirmCancelCommande}
              >
                {cancelSubmitting ? 'Annulation...' : "Confirmer l'annulation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DECLARER VIREMENT MODAL */}
      {virementFacture && (
        <div className="ab-modal-overlay" onClick={() => setVirementFacture(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Déclarer un virement — {virementFacture.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setVirementFacture(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Référence du virement bancaire *</label>
                <input
                  type="text"
                  className="ab-input"
                  value={virRef}
                  onChange={(e) => setVirRef(e.target.value)}
                  placeholder="Ex: VIR-CIH-2026-8412"
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Montant viré (DH)</label>
                <input
                  type="number"
                  step="0.01"
                  className="ab-input"
                  value={virMontant}
                  onChange={(e) => setVirMontant(e.target.value)}
                />
              </div>
              <AirbnbPhotoUploader
                label="Justificatif de virement (reçu / capture bancaire)"
                value={virJustif}
                onChange={setVirJustif}
                category="general"
              />
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setVirementFacture(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={virSubmitting || !virRef.trim()}
                onClick={handleDeclarerVirement}
              >
                {virSubmitting ? 'Transmission...' : 'Transmettre le justificatif'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default EspaceConciergerieView;
