import { useState, useEffect, useCallback, useMemo, type FormEvent } from 'react';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import {
  getTourneeRunner,
  getFiletsLinge,
  getCommandeAirbnb,
  confirmerRetraitBureau,
  contesterRetraitBureau,
  createFiletLinge,
  compterRunnerFilet,
  deposerFiletLinge,
  downloadFicheMissionPdf,
  createObjetTrouve,
  createSignalementCommande,
  extractResults,
} from '../../api/airbnb';
import type {
  CommandeAirbnb,
  FiletLinge,
  NatureLinge,
  TourneeRunnerResponse,
} from '../../types/airbnb';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import {
  Truck,
  Key,
  Camera,
  LogOut,
  Package,
  ArrowLeft,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Search,
  Info,
  Plus,
  Minus,
  MapPin,
  Clock,
  ShieldAlert,
  Calendar,
  History,
  User as UserIcon,
  Shirt,
  AlertOctagon,
} from 'lucide-react';
import './RunnerApp.css';

// ── Canonical Linen Keys & Conversion Engine (Brief §5.3–5.5) ────────────────
const SET_ITEMS = [
  { key: 'housses', label: 'Housse de couette', req: 1 },
  { key: 'draps', label: 'Drap plat', req: 1 },
  { key: 'taies', label: "Taie d'oreiller", req: 2 },
  { key: 'grandes_serviettes', label: 'Grande serviette', req: 2 },
  { key: 'petites_serviettes', label: 'Petite serviette', req: 2 },
] as const;

const HORS_SET_ITEMS = [
  { key: 'drap_housse', label: 'Drap housse' },
  { key: 'tapis_bain', label: 'Tapis de bain' },
  { key: 'torchons', label: 'Torchon' },
  { key: 'peignoirs', label: 'Peignoir' },
] as const;

const ITEM_ALIASES: Record<string, string> = {
  housse: 'housses',
  housses: 'housses',
  housses_couette: 'housses',
  drap: 'draps',
  draps: 'draps',
  draps_plats: 'draps',
  taie: 'taies',
  taies: 'taies',
  taies_oreiller: 'taies',
  grande_serviette: 'grandes_serviettes',
  grandes_serviettes: 'grandes_serviettes',
  serviette_grande: 'grandes_serviettes',
  serviettes_grandes: 'grandes_serviettes',
  serviettes_gdes: 'grandes_serviettes',
  gdes_serviettes: 'grandes_serviettes',
  petite_serviette: 'petites_serviettes',
  petites_serviettes: 'petites_serviettes',
  serviette_petite: 'petites_serviettes',
  serviettes_petites: 'petites_serviettes',
  serviettes_ptes: 'petites_serviettes',
  ptes_serviettes: 'petites_serviettes',
  tapis: 'tapis_bain',
  tapis_bain: 'tapis_bain',
  torchon: 'torchons',
  torchons: 'torchons',
  peignoir: 'peignoirs',
  peignoirs: 'peignoirs',
  drap_housse: 'drap_housse',
  draps_housse: 'drap_housse',
  autre: 'autres',
  autres: 'autres',
};

const META_KEYS = new Set([
  'total',
  'note',
  'commentaire',
  'hors_set_libelle',
  'libelle_autre',
  'remplissage_pct',
  'necessite_second_filet',
  'photo_ramassage',
  'motif_ecart',
  'notes',
  'filet_id',
  'commande_id',
  'comptage_runner',
  'comptage_laverie',
  'base_retenue',
]);

const KNOWN_STANDARD_KEYS = new Set<string>([
  ...SET_ITEMS.map((i) => i.key),
  ...HORS_SET_ITEMS.map((i) => i.key),
]);

function normalizeCountsDict(raw?: Record<string, number> | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const keyLower = k.trim().toLowerCase();
    if (!keyLower || META_KEYS.has(keyLower)) continue;
    const canon = ITEM_ALIASES[keyLower] || keyLower;
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty > 0) {
      out[canon] = (out[canon] || 0) + qty;
    }
  }
  return out;
}

function sanitizeCustomKey(label: string): string {
  const cleaned = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned || META_KEYS.has(cleaned)) return 'autres';
  return ITEM_ALIASES[cleaned] || cleaned;
}

function formatCustomLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

interface RunnerLinenStats {
  totalPieces: number;
  setsCalcules: number;
  piecesSupp: number;
  limitingArticles: Array<{ key: string; label: string; missingForNext: number }>;
}

function computeRunnerStats(counts: Record<string, number>): RunnerLinenStats {
  let totalPieces = 0;
  for (const val of Object.values(counts)) {
    totalPieces += Math.max(0, Math.floor(Number(val) || 0));
  }
  if (totalPieces === 0) {
    return {
      totalPieces: 0,
      setsCalcules: 0,
      piecesSupp: 0,
      limitingArticles: [],
    };
  }

  const ratios = SET_ITEMS.map((item) => ({
    ...item,
    qty: Math.max(0, Math.floor(Number(counts[item.key]) || 0)),
    ratio: Math.floor(Math.max(0, Math.floor(Number(counts[item.key]) || 0)) / item.req),
  }));

  const setsCalcules = Math.min(...ratios.map((r) => r.ratio));
  const nextSet = setsCalcules + 1;
  const limitingArticles = ratios
    .filter((r) => r.ratio === setsCalcules)
    .map((r) => ({
      key: r.key,
      label: r.label,
      missingForNext: Math.max(0, nextSet * r.req - r.qty),
    }));

  const piecesSupp = Math.max(0, totalPieces - setsCalcules * 8);
  return {
    totalPieces,
    setsCalcules,
    piecesSupp,
    limitingArticles,
  };
}

function getNatureBadge(nature: NatureLinge): { label: string; className: string } {
  switch (nature) {
    case 'depot_ramassage':
      return { label: 'Dépôt + Ramassage', className: 'rm-nature-pill' };
    case 'depot_seul':
      return { label: 'Dépôt seul', className: 'rm-nature-pill depot' };
    case 'ramassage_seul':
      return { label: 'Ramassage seul', className: 'rm-nature-pill ramassage' };
    default:
      return { label: 'Sans linge', className: 'rm-nature-pill' };
  }
}

function formatAccesType(acces?: string): string {
  switch (acces) {
    case 'boite_cle':
      return 'Boîte à clés';
    case 'serrure_connectee':
      return 'Serrure connectée';
    case 'gardien':
      return 'Gardien / Concierge';
    case 'physique':
      return 'Remise en main propre';
    default:
      return acces || 'Accès logement';
  }
}

function formatDateFr(dateStr?: string): string {
  const d = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
  if (Number.isNaN(d.getTime())) return dateStr || "Aujourd'hui";
  return d.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function createInitialCounts(): Record<string, number> {
  return {
    housses: 0,
    draps: 0,
    taies: 0,
    grandes_serviettes: 0,
    petites_serviettes: 0,
    drap_housse: 0,
    tapis_bain: 0,
    torchons: 0,
    peignoirs: 0,
  };
}

function formatFiletStatutLabel(statut: string): string {
  switch (statut) {
    case 'compte_runner':
      return 'Compté Runner';
    case 'en_laverie':
      return 'Reçu Laverie';
    case 'en_traitement':
      return 'En Lavage';
    case 'en_sechage':
      return 'Séchage / Repassage';
    case 'pret':
      return 'Prêt au départ';
    case 'remis_runner':
      return 'Remis au Runner';
    case 'depose':
      return 'Déposé Client';
    default:
      return statut;
  }
}

export default function RunnerApp() {
  const { user, logout } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const [activeTab, setActiveTab] = useState<'bureau' | 'tournee' | 'filets' | 'historique' | 'profil'>('tournee');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [tourneeData, setTourneeData] = useState<TourneeRunnerResponse | null>(null);
  const [filets, setFilets] = useState<FiletLinge[]>([]);
  const [missionDetailsMap, setMissionDetailsMap] = useState<Record<string, CommandeAirbnb>>({});

  // Selected stop inside Tab 2 (null = list view, id = detail stop view)
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);

  // Moment 1 Contestation Modal
  const [contestTarget, setContestTarget] = useState<FiletLinge | null>(null);
  const [contestNb, setContestNb] = useState<number>(0);
  const [contestMotif, setContestMotif] = useState<string>('');
  const [bureauActionId, setBureauActionId] = useState<string | null>(null);

  // Moment 2 Borne de Comptage state
  const [counts, setCounts] = useState<Record<string, number>>(createInitialCounts);
  const [customEntries, setCustomEntries] = useState<Array<{ key: string; label: string; qty: number }>>([]);
  const [newCustomLabel, setNewCustomLabel] = useState('');
  const [remplissagePct, setRemplissagePct] = useState<number>(50);
  const [necessiteSecondFilet, setNecessiteSecondFilet] = useState<boolean>(false);
  const [photoRamassage, setPhotoRamassage] = useState<string>('');
  const [premierPassageNotice, setPremierPassageNotice] = useState<string | null>(null);

  const [depositing, setDepositing] = useState(false);
  const [submittingCount, setSubmittingCount] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  // Objet Trouvé Modal
  const [objetModalOpen, setObjetModalOpen] = useState(false);
  const [objetDescription, setObjetDescription] = useState('');
  const [objetPiece, setObjetPiece] = useState('');
  const [objetPhoto, setObjetPhoto] = useState('');
  const [submittingObjet, setSubmittingObjet] = useState(false);

  // Signaler un problème Modal (F-10)
  const [problemModalOpen, setProblemModalOpen] = useState(false);
  const [problemType, setProblemType] = useState<'acces_impossible' | 'filet_introuvable' | 'autre'>('acces_impossible');
  const [problemDescription, setProblemDescription] = useState('');
  const [problemPhoto, setProblemPhoto] = useState('');
  const [submittingProblem, setSubmittingProblem] = useState(false);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [tourneeRes, filetsRes] = await Promise.all([
        getTourneeRunner(),
        getFiletsLinge(),
      ]);

      const tournee = tourneeRes.data;
      const sortedMissions = [...(tournee?.missions_runner || [])].sort((a, b) =>
        (a.heure_prestation || '').localeCompare(b.heure_prestation || '')
      );
      setTourneeData({ ...tournee, missions_runner: sortedMissions });
      setFilets(extractResults<FiletLinge>(filetsRes.data));

      // Fetch detail projections (bien_details, filets_ramasses, filets_deposes) for today's stops
      if (sortedMissions.length > 0) {
        const detailResults = await Promise.allSettled(
          sortedMissions.map((m) => getCommandeAirbnb(m.id))
        );
        const nextMap: Record<string, CommandeAirbnb> = {};
        detailResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value.data) {
            nextMap[sortedMissions[idx].id] = res.value.data;
          }
        });
        setMissionDetailsMap(nextMap);
      } else {
        setMissionDetailsMap({});
      }
    } catch (err: any) {
      console.error('Erreur chargement tournée runner:', err);
      addToast(
        err?.response?.data?.error || 'Impossible de charger la tournée du jour.',
        'error'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  const missions = tourneeData?.missions_runner || [];
  const alertesFiletsNonPrets = tourneeData?.alertes_filets_non_prets || [];

  // Scope bureau filets to today's deposit missions when admin previews, or use backend runner-scoped list
  const todayDepotMissionIds = useMemo(
    () =>
      new Set(
        missions
          .filter((m) => m.nature_linge === 'depot_ramassage' || m.nature_linge === 'depot_seul')
          .map((m) => m.id)
      ),
    [missions]
  );

  const todayDepotBienIds = useMemo(
    () =>
      new Set(
        missions
          .filter((m) => m.nature_linge === 'depot_ramassage' || m.nature_linge === 'depot_seul')
          .map((m) => m.bien)
      ),
    [missions]
  );

  const pendingRetraitBureau = useMemo(
    () =>
      filets.filter((f) => {
        const readyStatut = f.statut === 'pret' || f.statut === 'remis_runner';
        if (!readyStatut || f.retire_bureau_confirme_le || f.retire_bureau_conteste) {
          return false;
        }
        if (user?.role === 'runner') return true;
        return (
          (f.commande_depot && todayDepotMissionIds.has(f.commande_depot)) ||
          (!f.commande_depot && todayDepotBienIds.has(f.bien))
        );
      }),
    [filets, user?.role, todayDepotMissionIds, todayDepotBienIds]
  );

  const treatedRetraitBureau = useMemo(
    () =>
      filets.filter((f) => {
        const isHandled = Boolean(f.retire_bureau_confirme_le || f.retire_bureau_conteste);
        if (!isHandled) return false;
        if (user?.role === 'runner') return true;
        return (
          (f.commande_depot && todayDepotMissionIds.has(f.commande_depot)) ||
          (!f.commande_depot && todayDepotBienIds.has(f.bien))
        );
      }),
    [filets, user?.role, todayDepotMissionIds, todayDepotBienIds]
  );

  const selectedMission = useMemo(() => {
    if (!selectedMissionId) return null;
    const base = missions.find((m) => m.id === selectedMissionId);
    if (!base) return null;
    return missionDetailsMap[base.id] ? { ...base, ...missionDetailsMap[base.id] } : base;
  }, [selectedMissionId, missions, missionDetailsMap]);

  // Helper to resolve depot / ramassage filets for any mission
  const getMissionFiletState = useCallback(
    (cmd: CommandeAirbnb) => {
      const fullCmd = missionDetailsMap[cmd.id] || cmd;
      const needsDepot =
        cmd.nature_linge === 'depot_ramassage' || cmd.nature_linge === 'depot_seul';
      const needsRamassage =
        cmd.nature_linge === 'depot_ramassage' || cmd.nature_linge === 'ramassage_seul';

      const depositedFilet =
        fullCmd.filets_deposes?.find((f) => f.statut === 'depose') ||
        filets.find((f) => f.commande_depot === cmd.id && f.statut === 'depose') ||
        null;

      const readyDepotFilet =
        fullCmd.filets_deposes?.find(
          (f) => f.statut === 'pret' || f.statut === 'remis_runner'
        ) ||
        filets.find(
          (f) =>
            (f.commande_depot === cmd.id || (!f.commande_depot && f.bien === cmd.bien)) &&
            (f.statut === 'pret' || f.statut === 'remis_runner')
        ) ||
        null;

      const ramassageFilet =
        fullCmd.filets_ramasses?.[0] ||
        filets.find((f) => f.commande_ramassage === cmd.id) ||
        null;

      const depotDone = !needsDepot || Boolean(depositedFilet);
      const ramassageDone =
        !needsRamassage ||
        Boolean(ramassageFilet && (ramassageFilet.total_pieces > 0 || ramassageFilet.statut !== 'compte_runner' || Object.keys(ramassageFilet.comptage_runner || {}).length > 0));

      return {
        needsDepot,
        needsRamassage,
        depositedFilet,
        readyDepotFilet,
        ramassageFilet,
        depotDone,
        ramassageDone,
        allDone: depotDone && ramassageDone,
      };
    },
    [filets, missionDetailsMap]
  );

  // Sync Borne de Comptage inputs when opening a mission
  useEffect(() => {
    if (!selectedMission) return;
    setPremierPassageNotice(null);
    const { ramassageFilet } = getMissionFiletState(selectedMission);
    const nextCounts = createInitialCounts();
    const nextCustom: Array<{ key: string; label: string; qty: number }> = [];

    if (ramassageFilet?.comptage_runner) {
      const normalized = normalizeCountsDict(ramassageFilet.comptage_runner);
      for (const [k, qty] of Object.entries(normalized)) {
        if (KNOWN_STANDARD_KEYS.has(k)) {
          nextCounts[k] = qty;
        } else {
          nextCustom.push({ key: k, label: formatCustomLabel(k), qty });
        }
      }
      setRemplissagePct(ramassageFilet.remplissage_pct ?? 50);
      setNecessiteSecondFilet(Boolean(ramassageFilet.necessite_second_filet));
      setPhotoRamassage(ramassageFilet.photo_ramassage || '');
    } else {
      setRemplissagePct(50);
      setNecessiteSecondFilet(false);
      setPhotoRamassage('');
    }
    setCounts(nextCounts);
    setCustomEntries(nextCustom);
    setNewCustomLabel('');
  }, [selectedMission?.id]);

  // Combined live counts dictionary for calculation & submission
  const combinedCounts = useMemo(() => {
    const map: Record<string, number> = { ...counts };
    for (const c of customEntries) {
      if (c.qty > 0) {
        map[c.key] = (map[c.key] || 0) + c.qty;
      }
    }
    return map;
  }, [counts, customEntries]);

  const liveStats = useMemo(() => computeRunnerStats(combinedCounts), [combinedCounts]);
  const limitingKeys = useMemo(
    () => new Set(liveStats.limitingArticles.map((a) => a.key)),
    [liveStats.limitingArticles]
  );

  // KPIs
  const totalStops = missions.length;
  const doneStops = missions.filter((m) => getMissionFiletState(m).allDone).length;
  const depotStopsCount = missions.filter(
    (m) => m.nature_linge === 'depot_ramassage' || m.nature_linge === 'depot_seul'
  ).length;
  const ramassageStopsCount = missions.filter(
    (m) => m.nature_linge === 'depot_ramassage' || m.nature_linge === 'ramassage_seul'
  ).length;

  // ── Moment 1 Handlers ──────────────────────────────────────────────────────
  const handleConfirmRetrait = async (filet: FiletLinge) => {
    setBureauActionId(filet.id);
    try {
      await confirmerRetraitBureau(filet.id);
      addToast(`Retrait confirmé pour ${filet.code_filet || filet.bien_code || 'le filet'}.`, 'success');
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors de la confirmation du retrait.', 'error');
    } finally {
      setBureauActionId(null);
    }
  };

  const openContestModal = (filet: FiletLinge) => {
    setContestTarget(filet);
    setContestNb(filet.total_pieces || 0);
    setContestMotif('');
  };

  const handleContestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!contestTarget) return;
    if (!contestMotif.trim()) {
      addToast('Le motif de contestation est obligatoire.', 'warning');
      return;
    }
    setBureauActionId(contestTarget.id);
    try {
      await contesterRetraitBureau(contestTarget.id, {
        nb_conteste: Math.max(0, Math.floor(Number(contestNb) || 0)),
        motif: contestMotif.trim(),
      });
      addToast('Écart signalé au bureau — transmis en arbitrage.', 'warning');
      setContestTarget(null);
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors de la contestation.', 'error');
    } finally {
      setBureauActionId(null);
    }
  };

  // ── Moment 2 Handlers ──────────────────────────────────────────────────────
  const handleDownloadPdf = async (cmd: CommandeAirbnb) => {
    setDownloadingPdfId(cmd.id);
    try {
      const res = await downloadFicheMissionPdf(cmd.id);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `fiche-mission-${cmd.numero}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast(`Fiche mission ${cmd.numero} téléchargée.`, 'success');
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors du téléchargement du PDF.', 'error');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const handleDeposerFilet = async (cmd: CommandeAirbnb, filet: FiletLinge) => {
    setDepositing(true);
    try {
      await deposerFiletLinge(filet.id, { commande_depot_id: cmd.id });
      addToast(`Filet ${filet.code_filet || filet.bien_code || ''} déposé chez le client.`, 'success');
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors du dépôt du filet.', 'error');
    } finally {
      setDepositing(false);
    }
  };

  const stepItem = (key: string, delta: number) => {
    setCounts((prev) => ({
      ...prev,
      [key]: Math.max(0, (prev[key] || 0) + delta),
    }));
  };

  const handleAddCustomArticle = () => {
    const label = newCustomLabel.trim();
    const key = label ? sanitizeCustomKey(label) : 'autres';
    if (KNOWN_STANDARD_KEYS.has(key)) {
      stepItem(key, 1);
      setNewCustomLabel('');
      return;
    }
    setCustomEntries((prev) => {
      const existing = prev.find((e) => e.key === key);
      if (existing) {
        return prev.map((e) => (e.key === key ? { ...e, qty: e.qty + 1 } : e));
      }
      return [...prev, { key, label: label || 'Autre article', qty: 1 }];
    });
    setNewCustomLabel('');
  };

  const stepCustomArticle = (key: string, delta: number) => {
    setCustomEntries((prev) =>
      prev
        .map((e) => (e.key === key ? { ...e, qty: Math.max(0, e.qty + delta) } : e))
        .filter((e) => e.qty > 0)
    );
  };

  const handleRemplissageChange = (val: number) => {
    setRemplissagePct(val);
    if (val > 60) {
      setNecessiteSecondFilet(true);
    }
  };

  const handleSubmitComptage = async () => {
    if (!selectedMission) return;
    if (liveStats.totalPieces <= 0) {
      addToast('Veuillez compter au moins 1 pièce avant de valider.', 'warning');
      return;
    }

    // Build clean nested comptage_runner dictionary (ONLY integer piece counts, NO metadata!)
    const cleanComptage: Record<string, number> = {};
    for (const [k, v] of Object.entries(combinedCounts)) {
      const qty = Math.max(0, Math.floor(Number(v) || 0));
      if (qty > 0 && !META_KEYS.has(k)) {
        cleanComptage[k] = qty;
      }
    }

    const payload = {
      comptage_runner: cleanComptage,
      photo_ramassage: photoRamassage || undefined,
      remplissage_pct: remplissagePct,
      necessite_second_filet: necessiteSecondFilet || remplissagePct > 60,
    };

    setSubmittingCount(true);
    try {
      const { ramassageFilet } = getMissionFiletState(selectedMission);
      let targetFiletId = ramassageFilet?.id;

      if (!targetFiletId) {
        const bienCode = selectedMission.bien_code || 'BIEN';
        const createRes = await createFiletLinge({
          bien: selectedMission.bien,
          code_filet: `SAC-${bienCode}-${Date.now().toString().slice(-4)}`,
          commande_ramassage: selectedMission.id,
        });
        targetFiletId = createRes.data.id;
      }

      const res = await compterRunnerFilet(targetFiletId, payload);
      const isPremierPassage = Boolean(res.data?.premier_passage_bien);
      if (isPremierPassage) {
        const msg =
          "Premier passage enregistré pour ce bien : ce filet sera lavé et reviendra propre au prochain turnover.";
        setPremierPassageNotice(msg);
        addToast(msg, 'info');
      }

      addToast(
        `Comptage validé : ${liveStats.totalPieces} pièce(s) (${liveStats.setsCalcules} set(s), ${liveStats.piecesSupp} supp.).`,
        'success'
      );
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors de la validation du comptage.', 'error');
    } finally {
      setSubmittingCount(false);
    }
  };

  // ── Signaler un Problème Handler (F-10) ────────────────────────────────────
  const handleCreateProblemSignalement = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMission) return;
    if (!problemDescription.trim()) {
      addToast('Veuillez décrire le problème rencontré.', 'warning');
      return;
    }
    setSubmittingProblem(true);
    try {
      const motifApi = problemType === 'acces_impossible' ? 'acces_impossible' : 'bien_sale';
      const prefix =
        problemType === 'filet_introuvable'
          ? '[Filet introuvable] '
          : problemType === 'autre'
          ? '[Incident runner] '
          : '';
      await createSignalementCommande({
        commande: selectedMission.id,
        motif: motifApi,
        description: `${prefix}${problemDescription.trim()}`,
        photos: problemPhoto ? [problemPhoto] : [],
      });
      addToast('Problème signalé aux Opérations avec succès.', 'success');
      setProblemModalOpen(false);
      setProblemType('acces_impossible');
      setProblemDescription('');
      setProblemPhoto('');
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors du signalement du problème.', 'error');
    } finally {
      setSubmittingProblem(false);
    }
  };

  // ── Objet Trouvé Handler ───────────────────────────────────────────────────
  const handleCreateObjetTrouve = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMission) return;
    if (!objetDescription.trim()) {
      addToast("La description de l'objet trouvé est obligatoire.", 'warning');
      return;
    }
    setSubmittingObjet(true);
    try {
      await createObjetTrouve({
        commande: selectedMission.id,
        bien: selectedMission.bien,
        description: objetDescription.trim(),
        piece: objetPiece.trim() || undefined,
        photo_url: objetPhoto || undefined,
      });
      addToast('Objet trouvé enregistré et signalé aux opérations.', 'success');
      setObjetModalOpen(false);
      setObjetDescription('');
      setObjetPiece('');
      setObjetPhoto('');
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || "Erreur lors du signalement de l'objet.", 'error');
    } finally {
      setSubmittingObjet(false);
    }
  };

  const runnerDisplayName =
    user?.full_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'Runner';
  const avatarInitial = (runnerDisplayName[0] || 'R').toUpperCase();

  const activeMissionState = selectedMission ? getMissionFiletState(selectedMission) : null;
  const activeMissionAlert = selectedMission
    ? alertesFiletsNonPrets.find((a) => a.commande_id === selectedMission.id)
    : undefined;

  return (
    <div className="rm-app-container">
      <div className="rm-mobile-viewport">
        {/* Sticky Header */}
        <header className="rm-header">
          <div className="rm-user-info">
            <div className="rm-user-avatar">{avatarInitial}</div>
            <div style={{ minWidth: 0 }}>
              <div className="rm-user-role">Agence Ménage · Runner</div>
              <h1 className="rm-user-name">{runnerDisplayName}</h1>
              <div className="rm-date-pill">
                <Calendar size={11} />
                <span>Aujourd&apos;hui uniquement · {formatDateFr(tourneeData?.date)}</span>
              </div>
            </div>
          </div>

          <div className="rm-header-actions">
            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={refreshing || loading}
              className="rm-btn-icon"
              title="Actualiser la tournée"
            >
              <RefreshCw size={16} className={refreshing ? 'rm-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={logout}
              className="rm-btn-logout"
              title="Se déconnecter"
            >
              <LogOut size={14} />
              <span>Sortir</span>
            </button>
          </div>
        </header>

        {/* Tab Navigation (5 tabs — F-10) */}
        <nav className="rm-nav-bar">
          <button
            type="button"
            onClick={() => {
              setSelectedMissionId(null);
              setActiveTab('bureau');
            }}
            className={`rm-nav-btn ${activeTab === 'bureau' ? 'active' : ''}`}
          >
            <Package size={14} />
            <span>Retrait Bureau</span>
            <span className="rm-nav-badge">{pendingRetraitBureau.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tournee')}
            className={`rm-nav-btn ${activeTab === 'tournee' ? 'active' : ''}`}
          >
            <Truck size={14} />
            <span>Ma Tournée</span>
            <span className="rm-nav-badge">
              {doneStops}/{totalStops}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMissionId(null);
              setActiveTab('filets');
            }}
            className={`rm-nav-btn ${activeTab === 'filets' ? 'active' : ''}`}
          >
            <Shirt size={14} />
            <span>Mes Filets</span>
            <span className="rm-nav-badge">{filets.length}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMissionId(null);
              setActiveTab('historique');
            }}
            className={`rm-nav-btn ${activeTab === 'historique' ? 'active' : ''}`}
          >
            <History size={14} />
            <span>Historique</span>
            <span className="rm-nav-badge">{doneStops}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedMissionId(null);
              setActiveTab('profil');
            }}
            className={`rm-nav-btn ${activeTab === 'profil' ? 'active' : ''}`}
          >
            <UserIcon size={14} />
            <span>Profil</span>
          </button>
        </nav>

        {/* Main Content */}
        <main className="rm-content">
          {/* Alert Banner: Filets non prêts pour dépôts du jour */}
          {alertesFiletsNonPrets.length > 0 && (
            <div className="rm-alert-banner danger">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>
                  {alertesFiletsNonPrets.length} filet(s) de dépôt non prêt(s) pour la tournée
                </strong>
                <ul style={{ margin: '0.35rem 0 0 1rem', padding: 0 }}>
                  {alertesFiletsNonPrets.map((al) => (
                    <li key={al.commande_id}>
                      <strong>{al.bien_code}</strong> ({al.commande_numero}) : {al.message}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {loading ? (
            <div className="rm-empty">
              <RefreshCw size={22} className="rm-spin" style={{ margin: '0 auto 0.5rem' }} />
              <div>Chargement de votre tournée du jour...</div>
            </div>
          ) : activeTab === 'bureau' ? (
            /* ================================================================= */
            /* TAB 1 — MOMENT 1 : RETRAIT BUREAU                                 */
            /* ================================================================= */
            <>
              <div className="rm-alert-banner info">
                <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Contrôle contradictoire au bureau</strong>
                  <div>
                    Confirmez le nombre total de pièces annoncé avant départ. En cas de doute,
                    contestez l&apos;écart pour arbitrage immédiat.
                  </div>
                </div>
              </div>

              {pendingRetraitBureau.length === 0 ? (
                <div className="rm-empty">
                  <CheckCircle2
                    size={28}
                    color="#1c7a4d"
                    style={{ margin: '0 auto 0.5rem' }}
                  />
                  <div style={{ fontWeight: 700, color: '#141b1a' }}>
                    Aucun filet en attente de retrait au bureau
                  </div>
                  <div style={{ fontSize: '0.78rem', marginTop: '0.25rem' }}>
                    Tous les filets prêts pour vos dépôts d&apos;aujourd&apos;hui ont été vérifiés.
                  </div>
                </div>
              ) : (
                pendingRetraitBureau.map((filet) => (
                  <div key={filet.id} className="rm-bureau-card">
                    <div className="rm-bureau-head">
                      <span className="rm-code-pill">
                        {filet.bien_code || 'BIEN'} · {filet.code_filet || 'FILET'}
                      </span>
                      {filet.commande_depot_numero && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7671' }}>
                          {filet.commande_depot_numero}
                        </span>
                      )}
                    </div>

                    <div className="rm-bureau-count-box">
                      <div className="rm-bureau-count-big">{filet.total_pieces}</div>
                      <div className="rm-bureau-count-sub">
                        pièces annoncées · {filet.sets_calcules} set(s) +{' '}
                        {filet.pieces_supp_calculees} pièce(s) supp.
                      </div>
                    </div>

                    <div className="rm-btn-row">
                      <button
                        type="button"
                        onClick={() => openContestModal(filet)}
                        disabled={bureauActionId === filet.id}
                        className="rm-btn-danger-outline"
                      >
                        <AlertTriangle size={15} />
                        <span>Contester l&apos;écart</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleConfirmRetrait(filet)}
                        disabled={bureauActionId === filet.id}
                        className="rm-btn-primary"
                        style={{ padding: '0.75rem 0.9rem', fontSize: '0.84rem' }}
                      >
                        <CheckCircle2 size={15} />
                        <span>Confirmer le retrait</span>
                      </button>
                    </div>
                  </div>
                ))
              )}

              {treatedRetraitBureau.length > 0 && (
                <div className="rm-card-box">
                  <div className="rm-card-title">
                    <span>Déjà vérifiés aujourd&apos;hui ({treatedRetraitBureau.length})</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {treatedRetraitBureau.map((f) => (
                      <div
                        key={f.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '0.5rem 0.65rem',
                          background: f.retire_bureau_conteste ? '#fceeed' : '#e8f5ee',
                          borderRadius: '0.5rem',
                          fontSize: '0.8rem',
                        }}
                      >
                        <span>
                          <strong>{f.bien_code}</strong> · {f.code_filet} ({f.total_pieces} pcs)
                        </span>
                        <span
                          style={{
                            fontWeight: 800,
                            color: f.retire_bureau_conteste ? '#b3362b' : '#1c7a4d',
                          }}
                        >
                          {f.retire_bureau_conteste
                            ? `Contesté (${f.retire_bureau_nb_conteste ?? 0} pcs)`
                            : '✓ Retiré'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : activeTab === 'filets' ? (
            /* ================================================================= */
            /* TAB 3 — MES FILETS DU JOUR (ZÉRO PRIX / ZÉRO INTERVENANTE)        */
            /* ================================================================= */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="rm-stepper-section-label">
                Suivi de vos filets du jour ({filets.length})
              </div>
              {filets.length === 0 ? (
                <div className="rm-empty">
                  <Shirt size={28} color="#6b7671" style={{ margin: '0 auto 0.5rem' }} />
                  <div style={{ fontWeight: 700, color: '#141b1a' }}>
                    Aucun filet associé à votre tournée aujourd&apos;hui
                  </div>
                </div>
              ) : (
                filets.map((f) => (
                  <div key={f.id} className="rm-bureau-card">
                    <div className="rm-bureau-head">
                      <span className="rm-code-pill">
                        {f.bien_code || 'BIEN'} · {f.code_filet || 'FILET'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          background: f.statut === 'depose' ? '#dcfce7' : '#e0f2fe',
                          color: f.statut === 'depose' ? '#166534' : '#0369a1',
                        }}
                      >
                        {formatFiletStatutLabel(f.statut)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#334155', fontWeight: 600 }}>
                      <strong>{f.total_pieces}</strong> pièce(s) · {f.sets_calcules} set(s) +{' '}
                      {f.pieces_supp_calculees} supp.
                    </div>
                    {(f.commande_depot_numero || f.commande_ramassage_numero) && (
                      <div style={{ fontSize: '0.74rem', color: '#6b7671' }}>
                        {f.commande_depot_numero ? `Dépôt : ${f.commande_depot_numero}` : ''}
                        {f.commande_depot_numero && f.commande_ramassage_numero ? ' · ' : ''}
                        {f.commande_ramassage_numero ? `Ramassage : ${f.commande_ramassage_numero}` : ''}
                      </div>
                    )}
                    {f.ecart !== 0 && !f.ecart_arbitre && (
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#b3362b' }}>
                        ⚠ Écart de {f.ecart} pièce(s) en attente d&apos;arbitrage
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'historique' ? (
            /* ================================================================= */
            /* TAB 4 — HISTORIQUE DU JOUR (ARRÊTS TERMINÉS & DÉPÔTS)             */
            /* ================================================================= */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="rm-stepper-section-label">
                Arrêts terminés aujourd&apos;hui ({doneStops}/{totalStops})
              </div>
              {missions.filter((m) => getMissionFiletState(m).allDone).length === 0 ? (
                <div className="rm-empty">
                  <History size={28} color="#6b7671" style={{ margin: '0 auto 0.5rem' }} />
                  <div style={{ fontWeight: 700, color: '#141b1a' }}>
                    Aucun arrêt terminé pour le moment
                  </div>
                  <div style={{ fontSize: '0.78rem', marginTop: '0.25rem' }}>
                    Vos dépôts et ramassages validés apparaîtront ici automatiquement.
                  </div>
                </div>
              ) : (
                missions
                  .filter((m) => getMissionFiletState(m).allDone)
                  .map((cmd) => {
                    const st = getMissionFiletState(cmd);
                    return (
                      <div key={cmd.id} className="rm-bureau-card">
                        <div className="rm-bureau-head">
                          <span className="rm-code-pill">
                            {cmd.bien_code || 'BIEN'} · {cmd.numero}
                          </span>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#1c7a4d' }}>
                            ✓ Terminé
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                          {cmd.heure_prestation?.slice(0, 5) || '--:--'} · {getNatureBadge(cmd.nature_linge).label}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#6b7671' }}>
                          {st.depositedFilet ? `Déposé : ${st.depositedFilet.code_filet}` : ''}
                          {st.depositedFilet && st.ramassageFilet ? ' · ' : ''}
                          {st.ramassageFilet
                            ? `Ramassé : ${st.ramassageFilet.total_pieces} pièce(s) (${st.ramassageFilet.sets_calcules} set(s))`
                            : ''}
                        </div>
                      </div>
                    );
                  })
              )}

              {filets.filter((f) => f.statut === 'depose').length > 0 && (
                <div className="rm-card-box">
                  <div className="rm-card-title">
                    <span>Filets déposés ({filets.filter((f) => f.statut === 'depose').length})</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {filets
                      .filter((f) => f.statut === 'depose')
                      .map((f) => (
                        <div
                          key={f.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '0.8rem',
                            padding: '0.45rem 0.6rem',
                            background: '#f8fafc',
                            borderRadius: '0.5rem',
                          }}
                        >
                          <strong>
                            {f.bien_code} · {f.code_filet}
                          </strong>
                          <span style={{ color: '#1c7a4d', fontWeight: 700 }}>
                            {f.total_pieces} pcs ✓
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'profil' ? (
            /* ================================================================= */
            /* TAB 5 — PROFIL RUNNER & RÉCAPITULATIF DU JOUR                     */
            /* ================================================================= */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="rm-card-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div className="rm-user-avatar" style={{ width: 52, height: 52, fontSize: '1.25rem' }}>
                    {avatarInitial}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>
                      {runnerDisplayName}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Rôle : Runner Linge · {user?.city || 'Casablanca'}
                    </div>
                    {user?.email && (
                      <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: 2 }}>
                        {user.email}
                      </div>
                    )}
                    {user?.phone && (
                      <div style={{ fontSize: '0.76rem', color: '#475569' }}>{user.phone}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rm-kpis-grid">
                <div className="rm-kpi-card highlight">
                  <div className="rm-kpi-val">
                    {doneStops}/{totalStops}
                  </div>
                  <div className="rm-kpi-lbl">Arrêts faits</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{filets.length}</div>
                  <div className="rm-kpi-lbl">Filets jour</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{pendingRetraitBureau.length}</div>
                  <div className="rm-kpi-lbl">À retirer</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{alertesFiletsNonPrets.length}</div>
                  <div className="rm-kpi-lbl">Alertes</div>
                </div>
              </div>

              <div className="rm-card-box" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => fetchData(true)}
                  disabled={refreshing}
                  className="rm-btn-secondary"
                >
                  <RefreshCw size={15} className={refreshing ? 'rm-spin' : ''} />
                  <span>Synchroniser ma tournée</span>
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="rm-btn-danger-outline"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <LogOut size={15} />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          ) : !selectedMission ? (
            /* ================================================================= */
            /* TAB 2 (LISTE) — MA TOURNÉE DU JOUR                                */
            /* ================================================================= */
            <>
              <div className="rm-kpis-grid">
                <div className="rm-kpi-card highlight">
                  <div className="rm-kpi-val">{totalStops}</div>
                  <div className="rm-kpi-lbl">Arrêts</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{doneStops}</div>
                  <div className="rm-kpi-lbl">Faits</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{depotStopsCount}</div>
                  <div className="rm-kpi-lbl">Dépôts</div>
                </div>
                <div className="rm-kpi-card">
                  <div className="rm-kpi-val">{ramassageStopsCount}</div>
                  <div className="rm-kpi-lbl">Ramass.</div>
                </div>
              </div>

              <div>
                <div className="rm-stepper-section-label">
                  Arrêts chronologiques — Aujourd&apos;hui
                </div>

                {missions.length === 0 ? (
                  <div className="rm-empty">
                    <Truck size={28} color="#6b7671" style={{ margin: '0 auto 0.5rem' }} />
                    <div style={{ fontWeight: 700, color: '#141b1a' }}>
                      Aucune mission linge assignée aujourd&apos;hui
                    </div>
                    <div style={{ fontSize: '0.78rem', marginTop: '0.25rem' }}>
                      Appuyez sur Actualiser si de nouvelles commandes viennent d&apos;être affectées.
                    </div>
                  </div>
                ) : (
                  missions.map((cmd) => {
                    const st = getMissionFiletState(cmd);
                    const nat = getNatureBadge(cmd.nature_linge);
                    const detail = missionDetailsMap[cmd.id]?.bien_details;

                    return (
                      <div
                        key={cmd.id}
                        className={`rm-stop-item ${st.allDone ? 'done' : ''}`}
                        onClick={() => setSelectedMissionId(cmd.id)}
                      >
                        <div className="rm-stop-top">
                          <span className="rm-stop-code">
                            <Clock size={14} />
                            <span>{(cmd.heure_prestation || '').slice(0, 5)}</span>
                            <span className="rm-code-pill">{cmd.bien_code || 'BIEN'}</span>
                          </span>

                          <span
                            className={`rm-stop-badge ${
                              st.allDone
                                ? 'done'
                                : st.depotDone !== st.ramassageDone
                                ? 'partial'
                                : 'pending'
                            }`}
                          >
                            {st.allDone
                              ? '✓ Terminé'
                              : st.depotDone && !st.ramassageDone
                              ? 'Dépôt OK · À compter'
                              : !st.depotDone && st.ramassageDone
                              ? 'Compté · À déposer'
                              : 'À faire'}
                          </span>
                        </div>

                        <div className="rm-stop-details">
                          <div>
                            <strong>{cmd.bien_quartier || 'Quartier non précisé'}</strong>
                            {cmd.bien_nom ? ` · ${cmd.bien_nom}` : ''}
                            {detail?.adresse ? (
                              <div style={{ fontSize: '0.75rem', color: '#6b7671', marginTop: 2 }}>
                                {detail.adresse}
                              </div>
                            ) : null}
                          </div>
                          <span className={nat.className}>{nat.label}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* ================================================================= */
            /* TAB 2 (DÉTAIL ARRÊT) — DÉPÔT + BORNE DE COMPTAGE                  */
            /* ================================================================= */
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setSelectedMissionId(null)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'none',
                    border: 'none',
                    color: '#00473e',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  <ArrowLeft size={16} />
                  <span>Retour à ma tournée</span>
                </button>

                <span className={getNatureBadge(selectedMission.nature_linge).className}>
                  {getNatureBadge(selectedMission.nature_linge).label}
                </span>
              </div>

              {/* Stop Header Summary */}
              <div className="rm-card-box" style={{ padding: '0.9rem 1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="rm-code-pill" style={{ fontSize: '0.95rem' }}>
                        {selectedMission.bien_code}
                      </span>
                      <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                        {(selectedMission.heure_prestation || '').slice(0, 5)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#6b7671', marginTop: '0.25rem' }}>
                      {selectedMission.numero} · {selectedMission.bien_quartier}
                      {selectedMission.bien_nom ? ` · ${selectedMission.bien_nom}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(selectedMission)}
                    disabled={downloadingPdfId === selectedMission.id}
                    className="rm-btn-secondary"
                    style={{ width: 'auto', padding: '0.45rem 0.7rem', fontSize: '0.75rem' }}
                  >
                    <FileDown size={14} />
                    <span>
                      {downloadingPdfId === selectedMission.id ? 'PDF...' : 'Fiche PDF (sans prix)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Accès Logement (from bien_details — ZERO client financial info or agent identity!) */}
              <div className="rm-access-box">
                <div className="rm-access-title">
                  <Key size={14} />
                  <span>
                    {formatAccesType(selectedMission.bien_details?.acces_type)} · Accès Logement
                  </span>
                </div>

                <div className="rm-access-code">
                  {selectedMission.bien_details?.acces_detail ||
                    'Consulter la fiche mission PDF pour le code d’accès détaillé.'}
                </div>

                {selectedMission.bien_details?.adresse && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.35rem',
                      fontSize: '0.8rem',
                      color: '#475569',
                      marginTop: '0.45rem',
                    }}
                  >
                    <MapPin size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      {selectedMission.bien_details.adresse}
                      {selectedMission.bien_details.complement_adresse
                        ? `, ${selectedMission.bien_details.complement_adresse}`
                        : ''}
                      {selectedMission.bien_details.etage_porte
                        ? ` (${selectedMission.bien_details.etage_porte})`
                        : ''}
                      {selectedMission.bien_quartier ? ` — ${selectedMission.bien_quartier}` : ''}
                    </span>
                  </div>
                )}

                {selectedMission.bien_details?.gardien_nom && (
                  <div style={{ fontSize: '0.78rem', color: '#6b4a0c', marginTop: '0.35rem', fontWeight: 600 }}>
                    Gardien : {selectedMission.bien_details.gardien_nom}
                    {selectedMission.bien_details.gardien_horaires
                      ? ` (${selectedMission.bien_details.gardien_horaires})`
                      : ''}
                  </div>
                )}

                {(selectedMission.consigne_ponctuelle ||
                  (selectedMission.bien_details?.consignes?.length ?? 0) > 0) && (
                  <div
                    style={{
                      marginTop: '0.55rem',
                      paddingTop: '0.5rem',
                      borderTop: '1px solid #ebd9a8',
                      fontSize: '0.78rem',
                      color: '#6b4a0c',
                    }}
                  >
                    {selectedMission.consigne_ponctuelle && (
                      <div style={{ fontWeight: 700 }}>
                        Consigne du jour : {selectedMission.consigne_ponctuelle}
                      </div>
                    )}
                    {selectedMission.bien_details?.consignes?.map((c, idx) => (
                      <div key={idx}>• {c}</div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bloc 1 — Dépôt du Filet Lavé */}
              {activeMissionState?.needsDepot && (
                <div className="rm-card-box">
                  <div className="rm-card-title">
                    <span>1. Dépôt du filet lavé</span>
                    {activeMissionState.depositedFilet && (
                      <span className="rm-stop-badge done">✓ Déposé</span>
                    )}
                  </div>

                  {activeMissionState.depositedFilet ? (
                    <div
                      style={{
                        background: '#e8f5ee',
                        border: '1px solid #bfe0cd',
                        borderRadius: '0.65rem',
                        padding: '0.75rem',
                        fontSize: '0.84rem',
                        color: '#14563a',
                        fontWeight: 700,
                      }}
                    >
                      ✓ Filet {activeMissionState.depositedFilet.code_filet} déposé (
                      {activeMissionState.depositedFilet.total_pieces} pièce(s) ·{' '}
                      {activeMissionState.depositedFilet.sets_calcules} set(s))
                    </div>
                  ) : activeMissionState.readyDepotFilet ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: '#f8fafc',
                          padding: '0.7rem 0.85rem',
                          borderRadius: '0.6rem',
                          border: '1px solid #e3e8e6',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#00473e' }}>
                            {activeMissionState.readyDepotFilet.code_filet || 'Filet prêt'}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#6b7671' }}>
                            {activeMissionState.readyDepotFilet.total_pieces} pièce(s) ·{' '}
                            {activeMissionState.readyDepotFilet.sets_calcules} set(s) +{' '}
                            {activeMissionState.readyDepotFilet.pieces_supp_calculees} supp.
                          </div>
                        </div>
                        <span className="rm-stop-badge pending">
                          {activeMissionState.readyDepotFilet.retire_bureau_confirme_le
                            ? 'Confirmé bureau'
                            : 'Prêt'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleDeposerFilet(selectedMission, activeMissionState.readyDepotFilet!)
                        }
                        disabled={depositing}
                        className="rm-btn-primary"
                      >
                        <CheckCircle2 size={17} />
                        <span>
                          {depositing ? 'Enregistrement du dépôt...' : 'Déposer le filet lavé'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="rm-alert-banner danger" style={{ margin: 0 }}>
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        {activeMissionAlert
                          ? activeMissionAlert.message
                          : 'Aucun filet prêt disponible pour ce dépôt (vérifier avec la laverie ou premier passage).'}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bloc 2 — Borne de Comptage (Pièce par Pièce) */}
              {activeMissionState?.needsRamassage && (
                <>
                  {premierPassageNotice && (
                    <div className="rm-alert-banner info">
                      <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>{premierPassageNotice}</div>
                    </div>
                  )}

                  <div className="rm-card-box">
                    <div className="rm-card-title">
                      <span>
                        {activeMissionState.needsDepot ? '2. ' : ''}Borne de Comptage (Ramassage)
                      </span>
                      {activeMissionState.ramassageFilet?.montant_fige_le ? (
                        <span className="rm-stop-badge done">✓ Figé en laverie</span>
                      ) : activeMissionState.ramassageDone ? (
                        <span className="rm-stop-badge partial">Compté</span>
                      ) : null}
                    </div>

                    {activeMissionState.ramassageFilet?.montant_fige_le ? (
                      <div className="rm-alert-banner info">
                        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                        <div>
                          Ce filet ({activeMissionState.ramassageFilet.code_filet}) a déjà été
                          recompté et figé à la laverie ({activeMissionState.ramassageFilet.total_pieces}{' '}
                          pièces).
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                        {/* 5 Set Articles */}
                        <div>
                          <div className="rm-stepper-section-label">
                            Articles du set standard (8 pièces)
                          </div>
                          <div className="rm-stepper-grid">
                            {SET_ITEMS.map((item) => {
                              const isLimiting =
                                liveStats.totalPieces > 0 && limitingKeys.has(item.key);
                              return (
                                <div
                                  key={item.key}
                                  className={`rm-stepper-box ${isLimiting ? 'limiting' : ''}`}
                                >
                                  <div>
                                    <div className="rm-stepper-lbl">{item.label}</div>
                                    <div className="rm-stepper-req">{item.req} / set</div>
                                  </div>
                                  <div className="rm-stepper-actions">
                                    <button
                                      type="button"
                                      onClick={() => stepItem(item.key, -1)}
                                      className="rm-btn-step"
                                      aria-label={`Retirer ${item.label}`}
                                    >
                                      <Minus size={16} />
                                    </button>
                                    <span className="rm-step-val">{counts[item.key] || 0}</span>
                                    <button
                                      type="button"
                                      onClick={() => stepItem(item.key, 1)}
                                      className="rm-btn-step"
                                      aria-label={`Ajouter ${item.label}`}
                                    >
                                      <Plus size={16} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Hors-Set Articles */}
                        <div>
                          <div className="rm-stepper-section-label">Articles hors-set</div>
                          <div className="rm-stepper-grid">
                            {HORS_SET_ITEMS.map((item) => (
                              <div key={item.key} className="rm-stepper-box">
                                <div>
                                  <div className="rm-stepper-lbl">{item.label}</div>
                                  <div className="rm-stepper-req">Hors set</div>
                                </div>
                                <div className="rm-stepper-actions">
                                  <button
                                    type="button"
                                    onClick={() => stepItem(item.key, -1)}
                                    className="rm-btn-step"
                                    aria-label={`Retirer ${item.label}`}
                                  >
                                    <Minus size={16} />
                                  </button>
                                  <span className="rm-step-val">{counts[item.key] || 0}</span>
                                  <button
                                    type="button"
                                    onClick={() => stepItem(item.key, 1)}
                                    className="rm-btn-step"
                                    aria-label={`Ajouter ${item.label}`}
                                  >
                                    <Plus size={16} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Free-text custom article */}
                        <div
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e3e8e6',
                            borderRadius: '0.75rem',
                            padding: '0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.55rem',
                          }}
                        >
                          <div className="rm-stepper-section-label" style={{ margin: 0 }}>
                            Autre article (libellé libre)
                          </div>
                          <div style={{ display: 'flex', gap: '0.45rem' }}>
                            <input
                              type="text"
                              className="rm-input"
                              placeholder="Ex: Couverture, Nappe, Rideau..."
                              value={newCustomLabel}
                              onChange={(e) => setNewCustomLabel(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={handleAddCustomArticle}
                              className="rm-btn-secondary"
                              style={{ width: 'auto', whiteSpace: 'nowrap', padding: '0 0.9rem' }}
                            >
                              <Plus size={15} />
                              <span>Ajouter</span>
                            </button>
                          </div>

                          {customEntries.map((entry) => (
                            <div
                              key={entry.key}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#ffffff',
                                border: '1px solid #e3e8e6',
                                borderRadius: '0.55rem',
                                padding: '0.45rem 0.7rem',
                              }}
                            >
                              <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                                {entry.label}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <button
                                  type="button"
                                  onClick={() => stepCustomArticle(entry.key, -1)}
                                  className="rm-btn-step"
                                  style={{ width: 32, height: 32 }}
                                >
                                  <Minus size={14} />
                                </button>
                                <span style={{ fontWeight: 800, minWidth: 20, textAlign: 'center' }}>
                                  {entry.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => stepCustomArticle(entry.key, 1)}
                                  className="rm-btn-step"
                                  style={{ width: 32, height: 32 }}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Remplissage Slider (> 60% rule) */}
                        <div
                          className={`rm-slider-box ${remplissagePct > 60 ? 'over-limit' : ''}`}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                              Remplissage du filet
                            </span>
                            <span
                              style={{
                                fontSize: '0.95rem',
                                fontWeight: 900,
                                color: remplissagePct > 60 ? '#c2410c' : '#00473e',
                              }}
                            >
                              {remplissagePct}%
                            </span>
                          </div>

                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={remplissagePct}
                            onChange={(e) => handleRemplissageChange(Number(e.target.value))}
                            className="rm-slider-range"
                          />

                          {remplissagePct > 60 && (
                            <div
                              style={{
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                color: '#c2410c',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                              }}
                            >
                              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                              <span>Remplissage &gt; 60% — Un 2e filet est obligatoire</span>
                            </div>
                          )}

                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              paddingTop: '0.2rem',
                            }}
                          >
                            <span>Nécessite un 2e filet</span>
                            <input
                              type="checkbox"
                              checked={necessiteSecondFilet || remplissagePct > 60}
                              onChange={(e) => setNecessiteSecondFilet(e.target.checked)}
                              style={{ width: 18, height: 18, accentColor: '#ea580c' }}
                            />
                          </label>
                        </div>

                        {/* Photo Ramassage */}
                        <AirbnbPhotoUploader
                          label="Photo du filet au ramassage"
                          category="linge"
                          value={photoRamassage}
                          onChange={setPhotoRamassage}
                          compact
                        />
                      </div>
                    )}
                  </div>

                  {/* Sticky Live Footer Card (ZERO DH/MAD!) */}
                  {!activeMissionState.ramassageFilet?.montant_fige_le && (
                    <div className="rm-sticky-summary">
                      <div className="rm-summary-metrics">
                        <div>
                          <div className="rm-summary-val">{liveStats.totalPieces}</div>
                          <div className="rm-summary-lbl">Total pièces</div>
                        </div>
                        <div>
                          <div className="rm-summary-val">{liveStats.setsCalcules}</div>
                          <div className="rm-summary-lbl">Sets complets</div>
                        </div>
                        <div>
                          <div className="rm-summary-val">{liveStats.piecesSupp}</div>
                          <div className="rm-summary-lbl">Hors-set / Supp</div>
                        </div>
                      </div>

                      {liveStats.totalPieces > 0 && liveStats.limitingArticles.length > 0 && (
                        <div className="rm-limiting-banner">
                          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                          <div>
                            <strong>Article limitant : </strong>
                            {liveStats.limitingArticles
                              .map(
                                (a) =>
                                  `${a.label} (manque ${a.missingForNext} pour le set ${
                                    liveStats.setsCalcules + 1
                                  })`
                              )
                              .join(' · ')}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleSubmitComptage}
                        disabled={submittingCount || liveStats.totalPieces === 0}
                        className="rm-btn-primary"
                        style={{
                          background: '#c9a84c',
                          color: '#053b34',
                          boxShadow: 'none',
                        }}
                      >
                        <Camera size={17} />
                        <span>
                          {submittingCount
                            ? 'Enregistrement en cours...'
                            : activeMissionState.ramassageDone
                            ? 'Mettre à jour le comptage'
                            : 'Valider le comptage ramassage'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Quick Actions: Signaler Objet Trouvé & Signaler un Problème (F-10) */}
              <div className="rm-card-box">
                <div className="rm-card-title">
                  <span>Signalement sur place</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <button
                    type="button"
                    onClick={() => setProblemModalOpen(true)}
                    className="rm-btn-danger-outline"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <AlertOctagon size={16} />
                    <span>Signaler un problème (Accès / Filet)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setObjetModalOpen(true)}
                    className="rm-btn-secondary"
                  >
                    <Search size={16} />
                    <span>Signaler Objet Trouvé</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Modal Contestation Retrait Bureau */}
      {contestTarget && (
        <div className="rm-modal-overlay" onClick={() => setContestTarget(null)}>
          <form
            className="rm-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleContestSubmit}
          >
            <div className="rm-modal-header">
              <h3>Contester l&apos;écart — {contestTarget.bien_code}</h3>
              <button
                type="button"
                onClick={() => setContestTarget(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <div className="rm-modal-body">
              <div style={{ fontSize: '0.82rem', color: '#6b7671' }}>
                Annoncé par la laverie : <strong>{contestTarget.total_pieces} pièce(s)</strong>
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Nombre réellement compté *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={contestNb}
                  onChange={(e) => setContestNb(Number(e.target.value))}
                  className="rm-input"
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Motif de la contestation *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Manque 2 taies d'oreiller dans le filet propre..."
                  value={contestMotif}
                  onChange={(e) => setContestMotif(e.target.value)}
                  className="rm-textarea"
                />
              </div>
            </div>
            <div className="rm-modal-footer">
              <button
                type="button"
                onClick={() => setContestTarget(null)}
                className="rm-btn-secondary"
                style={{ width: 'auto' }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={bureauActionId === contestTarget.id}
                className="rm-btn-primary"
                style={{ width: 'auto' }}
              >
                Envoyer en arbitrage
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Signaler un Problème (F-10) */}
      {problemModalOpen && selectedMission && (
        <div className="rm-modal-overlay" onClick={() => setProblemModalOpen(false)}>
          <form
            className="rm-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateProblemSignalement}
          >
            <div className="rm-modal-header">
              <h3>Signaler un problème — {selectedMission.bien_code}</h3>
              <button
                type="button"
                onClick={() => setProblemModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <div className="rm-modal-body">
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Type de problème *
                </label>
                <select
                  value={problemType}
                  onChange={(e) =>
                    setProblemType(e.target.value as 'acces_impossible' | 'filet_introuvable' | 'autre')
                  }
                  className="rm-input"
                >
                  <option value="acces_impossible">Accès impossible (boîte à clés / gardien / code)</option>
                  <option value="filet_introuvable">Filet / linge introuvable sur place</option>
                  <option value="autre">Autre incident terrain</option>
                </select>
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Description détaillée *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Précisez la situation rencontrée sur place..."
                  value={problemDescription}
                  onChange={(e) => setProblemDescription(e.target.value)}
                  className="rm-textarea"
                />
              </div>
              <AirbnbPhotoUploader
                label="Photo justificative (optionnel)"
                category="incident"
                value={problemPhoto}
                onChange={setProblemPhoto}
                compact
              />
            </div>
            <div className="rm-modal-footer">
              <button
                type="button"
                onClick={() => setProblemModalOpen(false)}
                className="rm-btn-secondary"
                style={{ width: 'auto' }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submittingProblem}
                className="rm-btn-primary"
                style={{ width: 'auto', background: '#b3362b' }}
              >
                {submittingProblem ? 'Envoi...' : 'Envoyer le signalement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Signaler Objet Trouvé */}
      {objetModalOpen && selectedMission && (
        <div className="rm-modal-overlay" onClick={() => setObjetModalOpen(false)}>
          <form
            className="rm-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateObjetTrouve}
          >
            <div className="rm-modal-header">
              <h3>Signaler un Objet Trouvé — {selectedMission.bien_code}</h3>
              <button
                type="button"
                onClick={() => setObjetModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <div className="rm-modal-body">
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Description de l&apos;objet *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Chargeur iPhone blanc, montre, lunettes..."
                  value={objetDescription}
                  onChange={(e) => setObjetDescription(e.target.value)}
                  className="rm-textarea"
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    marginBottom: '0.3rem',
                  }}
                >
                  Pièce / Emplacement exact
                </label>
                <input
                  type="text"
                  placeholder="Ex: Table de nuit chambre principale"
                  value={objetPiece}
                  onChange={(e) => setObjetPiece(e.target.value)}
                  className="rm-input"
                />
              </div>
              <AirbnbPhotoUploader
                label="Photo de l'objet"
                category="objet_trouve"
                value={objetPhoto}
                onChange={setObjetPhoto}
                compact
              />
            </div>
            <div className="rm-modal-footer">
              <button
                type="button"
                onClick={() => setObjetModalOpen(false)}
                className="rm-btn-secondary"
                style={{ width: 'auto' }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submittingObjet}
                className="rm-btn-primary"
                style={{ width: 'auto' }}
              >
                {submittingObjet ? 'Envoi...' : 'Enregistrer le signalement'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
