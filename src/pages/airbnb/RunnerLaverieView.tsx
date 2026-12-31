import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileWarning,
  Lock,
  MessageSquareShare,
  Package,
  RefreshCw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  Shirt,
  Truck,
  X,
} from 'lucide-react';
import {
  activerFacturationObservation,
  arbitrerEcartLinge,
  extractResults,
  figerMontantLinge,
  getFiletsLinge,
  getObservationsLinge,
  getTourneeRunner,
  marquerLavageFilet,
  marquerPretFilet,
  notifierClientObservation,
  remettreRunnerFilet,
  resolveAirbnbMediaUrl,
} from '../../api/airbnb';
import type {
  FiletLinge,
  MotifObservationLinge,
  ObservationLinge,
  StatutFiletLinge,
  TourneeRunnerResponse,
} from '../../types/airbnb';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import './AirbnbCore.css';
import './RunnerLaverie.css';

type SupervisionTab = 'suivi' | 'ecarts' | 'observations';

const CANONICAL_KEY_ALIASES: Record<string, string> = {
  housses: 'housses',
  housse: 'housses',
  housse_couette: 'housses',
  draps: 'draps',
  drap: 'draps',
  drap_plat: 'draps',
  taies: 'taies',
  taie: 'taies',
  grandes_serviettes: 'grandes_serviettes',
  serviettes_gdes: 'grandes_serviettes',
  grande_serviette: 'grandes_serviettes',
  petites_serviettes: 'petites_serviettes',
  serviettes_ptes: 'petites_serviettes',
  petite_serviette: 'petites_serviettes',
  drap_housse: 'drap_housse',
  draps_housses: 'drap_housse',
  tapis_bain: 'tapis_bain',
  tapis: 'tapis_bain',
  torchons: 'torchons',
  torchon: 'torchons',
  peignoirs: 'peignoirs',
  peignoir: 'peignoirs',
  autres: 'autres',
  autre: 'autres',
};

const ARTICLE_LABELS: Record<string, string> = {
  housses: 'Housse de couette (Set)',
  draps: 'Drap plat (Set)',
  taies: "Taie d'oreiller (Set x2)",
  grandes_serviettes: 'Grande serviette (Set x2)',
  petites_serviettes: 'Petite serviette (Set x2)',
  drap_housse: 'Drap-housse (Hors-set)',
  tapis_bain: 'Tapis de bain (Hors-set)',
  torchons: 'Torchon (Hors-set)',
  peignoirs: 'Peignoir (Hors-set)',
  autres: 'Autre article (Hors-set)',
};

const STATUT_LABELS: Record<StatutFiletLinge, string> = {
  compte_runner: '1. Compté Runner',
  en_laverie: '2. Reçu Laverie',
  en_traitement: '3. En Lavage',
  en_sechage: '4. En Séchage / Repassage',
  pret: '5. Prêt au Dépôt',
  remis_runner: '6. Remis Runner',
  depose: '7. Déposé Client',
};

const MOTIF_LABELS: Record<MotifObservationLinge, string> = {
  taches_persistantes: 'Taches persistantes',
  non_lavable: 'Non lavable',
  inutilisable: 'Inutilisable / Hors service',
  dechire: 'Déchiré / Abîmé',
};

const NATURE_LINGE_LABELS: Record<string, string> = {
  depot_ramassage: 'Dépôt + Ramassage',
  depot_seul: 'Dépôt seul',
  ramassage_seul: 'Ramassage seul',
};

const STATUT_CMD_LABELS: Record<string, string> = {
  proposition: 'Proposition iCal',
  brouillon: 'Brouillon',
  saisie: 'Saisie',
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

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayYmd(): string {
  return toLocalYmd(new Date());
}

function getTomorrowYmd(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  return toLocalYmd(dt);
}

function normalizeCountsMap(raw: Record<string, number> | undefined | null): Record<string, number> {
  const res: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return res;
  for (const [k, val] of Object.entries(raw)) {
    const qty = Number(val) || 0;
    if (qty <= 0 && !(k in CANONICAL_KEY_ALIASES)) continue;
    const canon = CANONICAL_KEY_ALIASES[k] ?? k;
    res[canon] = (res[canon] || 0) + qty;
  }
  return res;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDh(val: string | number | null | undefined): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0,00 DH';
  return `${num.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;
}

function getAllComparisonKeys(runnerRaw?: Record<string, number>, laverieRaw?: Record<string, number>): string[] {
  const r = normalizeCountsMap(runnerRaw);
  const l = normalizeCountsMap(laverieRaw);
  const ordered = [
    'housses',
    'draps',
    'taies',
    'grandes_serviettes',
    'petites_serviettes',
    'drap_housse',
    'tapis_bain',
    'torchons',
    'peignoirs',
    'autres',
  ];
  const extras = Array.from(new Set([...Object.keys(r), ...Object.keys(l)])).filter(
    (k) => !ordered.includes(k),
  );
  return [...ordered, ...extras].filter((k) => (r[k] || 0) > 0 || (l[k] || 0) > 0);
}

function buildDefaultClientMessage(obs: ObservationLinge, filet?: FiletLinge): string {
  const bienRef = filet?.bien_code || 'votre logement';
  const motifText = MOTIF_LABELS[obs.motif] || obs.motif;
  const articleText = ARTICLE_LABELS[obs.article] || obs.article;
  const billingLine = obs.facturee
    ? `Une facturation exceptionnelle de ${formatDh(obs.montant_facture)} s'applique sur cette observation.`
    : "Conformément à nos procédures, cet article n'est pas facturé et est conservé avec votre linge lors de la restitution.";
  return [
    `Bonjour${filet?.client_name ? ` ${filet.client_name}` : ''},`,
    '',
    `Lors du contrôle qualité à la laverie pour le bien ${bienRef} (filet ${obs.filet_code}), notre équipe a constaté une anomalie sur le linge suivant :`,
    `- Article : ${articleText} (quantité : ${obs.quantite})`,
    `- Constat : ${motifText}`,
    obs.note ? `- Précision : ${obs.note}` : null,
    '',
    billingLine,
    '',
    "Cordialement,\nL'équipe Agence Ménage",
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export default function RunnerLaverieView() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { addToast } = useToastStore();

  const role = user?.role || '';
  const canViewTournee = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'responsable_operations',
    'charge_operations',
    'runner',
  ].includes(role);
  const canArbitrerEcart = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
    'responsable_linge',
  ].includes(role);
  const canManageLaverieLifecycle = role === 'admin' || role === 'responsable_linge';
  const canNotifyClient = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canToggleFacturation = ['admin', 'responsable_facturation', 'responsable_linge'].includes(role);
  const isPriceMaskedRole = role === 'responsable_linge' || role === 'runner';

  const [activeTab, setActiveTab] = useState<SupervisionTab>('suivi');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayYmd());
  const tomorrowStr = useMemo(() => getTomorrowYmd(), []);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [filets, setFilets] = useState<FiletLinge[]>([]);
  const [observations, setObservations] = useState<ObservationLinge[]>([]);
  const [tourneeSelected, setTourneeSelected] = useState<TourneeRunnerResponse | null>(null);
  const [tourneeTomorrow, setTourneeTomorrow] = useState<TourneeRunnerResponse | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StatutFiletLinge>('all');
  const [ecartFilter, setEcartFilter] = useState<'pending' | 'resolved' | 'all'>('pending');

  // Action busy state
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Arbitration Modal
  const [arbitrageFilet, setArbitrageFilet] = useState<FiletLinge | null>(null);
  const [arbitrageBase, setArbitrageBase] = useState<'laverie' | 'runner'>('laverie');
  const [arbitrageComment, setArbitrageComment] = useState('');
  const [arbitrageSubmitting, setArbitrageSubmitting] = useState(false);

  // Notify Client Modal
  const [notifyObs, setNotifyObs] = useState<ObservationLinge | null>(null);
  const [notifyMessage, setNotifyMessage] = useState('');
  const [notifySubmitting, setNotifySubmitting] = useState(false);

  // Billing Modal for ObservationLinge
  const [billingObs, setBillingObs] = useState<ObservationLinge | null>(null);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [billingAmount, setBillingAmount] = useState('0');
  const [billingSubmitting, setBillingSubmitting] = useState(false);

  // Photo Lightbox Modal
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fetchData = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const [filetsRes, obsRes] = await Promise.all([getFiletsLinge(), getObservationsLinge()]);
        setFilets(extractResults<FiletLinge>(filetsRes.data));
        setObservations(extractResults<ObservationLinge>(obsRes.data));

        if (canViewTournee) {
          try {
            const [tSelected, tTomorrow] = await Promise.all([
              getTourneeRunner({ date: selectedDate }),
              getTourneeRunner({ date: tomorrowStr }),
            ]);
            setTourneeSelected(tSelected.data);
            setTourneeTomorrow(tTomorrow.data);
          } catch {
            // Silently ignore if backend restricts tournee_runner for specific sub-roles
            setTourneeSelected(null);
            setTourneeTomorrow(null);
          }
        }
      } catch {
        addToast('Erreur lors du chargement des données Runner & Laverie.', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [addToast, canViewTournee, selectedDate, tomorrowStr],
  );

  useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  const filetsById = useMemo(() => {
    const map = new Map<string, FiletLinge>();
    for (const f of filets) {
      map.set(f.id, f);
    }
    return map;
  }, [filets]);

  const pendingEcarts = useMemo(
    () => filets.filter((f) => (f.ecart !== 0 || f.retire_bureau_conteste) && !f.ecart_arbitre),
    [filets],
  );

  const resolvedEcarts = useMemo(
    () => filets.filter((f) => f.ecart_arbitre),
    [filets],
  );

  const visibleEcarts = useMemo(() => {
    if (ecartFilter === 'pending') return pendingEcarts;
    if (ecartFilter === 'resolved') return resolvedEcarts;
    return filets.filter((f) => f.ecart !== 0 || f.retire_bureau_conteste || f.ecart_arbitre);
  }, [ecartFilter, filets, pendingEcarts, resolvedEcarts]);

  const unnotifiedObsCount = useMemo(
    () => observations.filter((o) => !o.notifie_client_le).length,
    [observations],
  );

  const filteredFilets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filets.filter((f) => {
      if (statusFilter !== 'all' && f.statut !== statusFilter) return false;
      if (!q) return true;
      return (
        f.code_filet.toLowerCase().includes(q) ||
        (f.bien_code || '').toLowerCase().includes(q) ||
        (f.client_name || '').toLowerCase().includes(q) ||
        (f.commande_ramassage_numero || '').toLowerCase().includes(q) ||
        (f.commande_depot_numero || '').toLowerCase().includes(q)
      );
    });
  }, [filets, searchQuery, statusFilter]);

  const tomorrowAlerts = tourneeTomorrow?.alertes_filets_non_prets || [];
  const todayMissions = tourneeSelected?.missions_runner || [];

  const kpis = useMemo(() => {
    const pretsOuRemis = filets.filter((f) => f.statut === 'pret' || f.statut === 'remis_runner').length;
    const figes = filets.filter((f) => f.est_fige).length;
    const totalDhFige = filets
      .filter((f) => f.est_fige)
      .reduce((acc, f) => acc + (Number(f.montant) || 0), 0);
    return {
      totalFilets: filets.length,
      pretsOuRemis,
      figes,
      totalDhFige,
      pendingEcarts: pendingEcarts.length,
      unnotifiedObs: unnotifiedObsCount,
    };
  }, [filets, pendingEcarts.length, unnotifiedObsCount]);

  // Laverie lifecycle quick actions (admin / responsable_linge)
  const handleLifecycleAction = async (
    filet: FiletLinge,
    action: 'lavage' | 'pret' | 'remettre' | 'figer',
  ) => {
    setBusyActionId(filet.id);
    try {
      if (action === 'lavage') {
        await marquerLavageFilet(filet.id);
        addToast(`Filet ${filet.code_filet} passé en traitement lavage.`, 'success');
      } else if (action === 'pret') {
        await marquerPretFilet(filet.id);
        addToast(`Filet ${filet.code_filet} marqué prêt pour le dépôt.`, 'success');
      } else if (action === 'remettre') {
        await remettreRunnerFilet(filet.id);
        addToast(`Filet ${filet.code_filet} remis au runner.`, 'success');
      } else if (action === 'figer') {
        await figerMontantLinge(filet.id);
        addToast(`Montant du filet ${filet.code_filet} figé avec succès.`, 'success');
      }
      await fetchData(true);
    } catch {
      addToast("Action impossible sur ce filet pour son statut ou vos permissions.", 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  // Arbitrage Modal handlers
  const openArbitrageModal = (filet: FiletLinge) => {
    setArbitrageFilet(filet);
    setArbitrageBase('laverie');
    setArbitrageComment(filet.ecart_commentaire || '');
  };

  const handleSubmitArbitrage = async () => {
    if (!arbitrageFilet) return;
    if (!arbitrageComment.trim()) {
      addToast("Le commentaire d'arbitrage est obligatoire.", 'warning');
      return;
    }
    setArbitrageSubmitting(true);
    try {
      await arbitrerEcartLinge(arbitrageFilet.id, {
        base_retenue: arbitrageBase,
        commentaire: arbitrageComment.trim(),
      });
      addToast(`Écart sur ${arbitrageFilet.code_filet} arbitré (${arbitrageBase}).`, 'success');
      setArbitrageFilet(null);
      await fetchData(true);
    } catch {
      addToast("Erreur lors de l'arbitrage de l'écart.", 'error');
    } finally {
      setArbitrageSubmitting(false);
    }
  };

  // Client notification handlers
  const openNotifyModal = (obs: ObservationLinge) => {
    const linkedFilet = filetsById.get(obs.filet);
    setNotifyObs(obs);
    setNotifyMessage(obs.message_commercial?.trim() || buildDefaultClientMessage(obs, linkedFilet));
  };

  const handleSubmitNotify = async () => {
    if (!notifyObs) return;
    if (!notifyMessage.trim()) {
      addToast('Veuillez saisir un message commercial avant envoi.', 'warning');
      return;
    }
    setNotifySubmitting(true);
    try {
      await notifierClientObservation(notifyObs.id, {
        message_commercial: notifyMessage.trim(),
      });
      addToast('Relance client enregistrée et transmise.', 'success');
      setNotifyObs(null);
      await fetchData(true);
    } catch {
      addToast("Erreur lors de la notification client.", 'error');
    } finally {
      setNotifySubmitting(false);
    }
  };

  // Observation billing toggle handlers
  const openBillingModal = (obs: ObservationLinge) => {
    setBillingObs(obs);
    setBillingEnabled(!obs.facturee);
    setBillingAmount(String(obs.montant_facture || 0));
  };

  const handleSubmitBilling = async () => {
    if (!billingObs) return;
    const parsed = Number(billingAmount) || 0;
    if (!isPriceMaskedRole && billingEnabled && parsed < 0) {
      addToast('Le montant ne peut pas être négatif.', 'warning');
      return;
    }
    setBillingSubmitting(true);
    try {
      const payload: { facturee: boolean; montant_facture?: number } = {
        facturee: billingEnabled,
      };
      if (!isPriceMaskedRole) {
        payload.montant_facture = billingEnabled ? parsed : 0;
      }
      await activerFacturationObservation(billingObs.id, payload);
      addToast(
        billingEnabled
          ? isPriceMaskedRole
            ? 'Statut facturable activé sur cette observation.'
            : parsed > 0
              ? `Facturation activée (+${formatDh(parsed)}).`
              : 'Observation marquée facturable (incluse dans le filet).'
          : 'Observation remise en non-facturée.',
        'success',
      );
      setBillingObs(null);
      await fetchData(true);
    } catch {
      addToast('Erreur lors de la mise à jour de facturation.', 'error');
    } finally {
      setBillingSubmitting(false);
    }
  };

  return (
    <div className="rl-container">
      {/* Header */}
      <div className="cb-page-header">
        <div>
          <h1 className="cb-page-title">Supervision Runner &amp; Laverie</h1>
          <p className="cb-page-subtitle">
            Traçabilité des filets (Moments 1, 2 &amp; 3), arbitrage tolérance 0 et relances linge abîmé
          </p>
        </div>
        <div className="rl-header-actions">
          <label className="rl-date-picker" title="Date de tournée affichée">
            <Calendar size={15} color="#054A40" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || getTodayYmd())}
            />
          </label>
          {(role === 'admin' || role === 'runner') && (
            <button type="button" className="rl-link-chip" onClick={() => navigate('/runner')}>
              <Truck size={14} /> Vue Mobile Runner
            </button>
          )}
          {(role === 'admin' || role === 'responsable_linge') && (
            <button type="button" className="rl-link-chip" onClick={() => navigate('/laverie')}>
              <Shirt size={14} /> Vue Laverie
            </button>
          )}
          <button
            type="button"
            className="cb-btn cb-btn-outline cb-btn-sm"
            onClick={() => void fetchData(true)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Actualisation...' : 'Actualiser'}
          </button>
        </div>
      </div>

      {/* Tomorrow Deposit Readiness Alert Banner (before departure!) */}
      {canViewTournee && (
        tomorrowAlerts.length > 0 ? (
          <div className="rl-alert-banner">
            <div className="rl-alert-head">
              <div className="rl-alert-title">
                <AlertTriangle size={18} />
                Alerte Préparation Tournée de Demain ({tomorrowStr}) — {tomorrowAlerts.length} dépôt(s) non prêt(s)
              </div>
              <span className="rl-pill-danger">Action requise avant départ</span>
            </div>
            <div className="rl-alert-items">
              {tomorrowAlerts.map((al) => (
                <div key={`${al.commande_id}-${al.bien_code}`} className="rl-alert-pill">
                  <strong>{al.bien_code}</strong> ({al.commande_numero}) — {al.message}
                </div>
              ))}
            </div>
          </div>
        ) : tourneeTomorrow ? (
          <div className="rl-alert-banner-ok">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={17} />
              Tournée de demain ({tomorrowStr}) : {tourneeTomorrow.missions_runner.length} mission(s) — tous les filets de dépôt requis sont prêts.
            </span>
          </div>
        ) : null
      )}

      {/* KPIs */}
      <div className="cb-kpi-grid">
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">Filets Actifs (Total)</div>
          <div className="cb-kpi-val">{kpis.totalFilets}</div>
          <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: 4 }}>
            {kpis.pretsOuRemis} prêt(s) ou remis au runner
          </div>
        </div>
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">Écarts à Arbitrer</div>
          <div
            className="cb-kpi-val"
            style={{ color: kpis.pendingEcarts > 0 ? '#dc2626' : '#059669' }}
          >
            {kpis.pendingEcarts}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: 4 }}>
            Tolérance 0 (Runner vs Laverie / Bureau)
          </div>
        </div>
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">{isPriceMaskedRole ? 'Filets Figés' : 'Montants Figés'}</div>
          <div className="cb-kpi-val">{kpis.figes}</div>
          <div style={{ fontSize: '0.78rem', color: '#054A40', fontWeight: 700, marginTop: 4 }}>
            {isPriceMaskedRole ? 'Comptages validés en laverie' : `${formatDh(kpis.totalDhFige)} validés`}
          </div>
        </div>
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">Linge Abîmé à Relancer</div>
          <div
            className="cb-kpi-val"
            style={{ color: kpis.unnotifiedObs > 0 ? '#d97706' : '#059669' }}
          >
            {kpis.unnotifiedObs}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: 4 }}>
            Sur {observations.length} observation(s) totale(s)
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="rl-subtabs">
        <button
          type="button"
          className={`rl-tab-btn ${activeTab === 'suivi' ? 'active' : ''}`}
          onClick={() => setActiveTab('suivi')}
        >
          <Package size={16} />
          Suivi Tournée &amp; Filets
          <span className="rl-tab-count">{filets.length}</span>
        </button>
        <button
          type="button"
          className={`rl-tab-btn ${activeTab === 'ecarts' ? 'active' : ''}`}
          onClick={() => setActiveTab('ecarts')}
        >
          <Scale size={16} />
          Écarts à Arbitrer (Tolérance 0)
          <span
            className={`rl-tab-count ${pendingEcarts.length > 0 ? 'rl-tab-count-danger' : ''}`}
          >
            {pendingEcarts.length}
          </span>
        </button>
        <button
          type="button"
          className={`rl-tab-btn ${activeTab === 'observations' ? 'active' : ''}`}
          onClick={() => setActiveTab('observations')}
        >
          <FileWarning size={16} />
          Observations Linge Abîmé &amp; Relance Client
          <span className="rl-tab-count">{observations.length}</span>
        </button>
      </div>

      {loading ? (
        <div className="cb-card" style={{ padding: 48, textAlign: 'center', color: '#6b7280' }}>
          Chargement des données Runner &amp; Laverie en cours...
        </div>
      ) : (
        <>
          {/* TAB 1: SUIVI TOURNEE & FILETS */}
          {activeTab === 'suivi' && (
            <>
              {canViewTournee && (
                <div className="cb-card">
                  <div className="cb-card-header">
                    <h2 className="cb-card-title">
                      <Truck size={18} /> Tournée Runner du {selectedDate} ({todayMissions.length} passage(s))
                    </h2>
                    {tourneeSelected?.alertes_filets_non_prets?.length ? (
                      <span className="rl-pill-danger">
                        {tourneeSelected.alertes_filets_non_prets.length} alerte(s) dépôt non prêt
                      </span>
                    ) : (
                      <span className="rl-pill-ok">Tournée prête</span>
                    )}
                  </div>
                  {todayMissions.length === 0 ? (
                    <div className="cb-empty" style={{ padding: '20px 12px' }}>
                      Aucune mission avec linge programmée pour le {selectedDate}.
                    </div>
                  ) : (
                    <div className="cb-table-wrap">
                      <table className="cb-table">
                        <thead>
                          <tr>
                            <th>Heure</th>
                            <th>Commande</th>
                            <th>Bien / Quartier</th>
                            <th>Nature Linge</th>
                            <th>Statut Mission</th>
                            <th>Filets associés</th>
                          </tr>
                        </thead>
                        <tbody>
                          {todayMissions.map((cmd) => (
                            <tr key={cmd.id}>
                              <td style={{ fontWeight: 700, color: '#054A40' }}>
                                <Clock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                {cmd.heure_prestation?.slice(0, 5) || '—'}
                              </td>
                              <td>
                                <strong>{cmd.numero}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>{cmd.client_name}</div>
                              </td>
                              <td>
                                <strong>{cmd.bien_code}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {cmd.bien_details?.quartier || '—'}
                                </div>
                              </td>
                              <td>
                                <span className="rl-pill-neutral">
                                  {NATURE_LINGE_LABELS[cmd.nature_linge] || cmd.nature_linge}
                                </span>
                              </td>
                              <td>
                                <span className="rl-pill-ok">{STATUT_CMD_LABELS[cmd.statut] || cmd.statut}</span>
                              </td>
                              <td style={{ fontSize: '0.78rem' }}>
                                {(cmd.filets_ramasses?.length || 0) > 0 && (
                                  <div>Ramassé : {cmd.filets_ramasses?.map((f) => f.code_filet).join(', ')}</div>
                                )}
                                {(cmd.filets_deposes?.length || 0) > 0 && (
                                  <div>Déposé : {cmd.filets_deposes?.map((f) => f.code_filet).join(', ')}</div>
                                )}
                                {!cmd.filets_ramasses?.length && !cmd.filets_deposes?.length && 'En attente runner'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Full Filets Table (Moments 1, 2 & 3) */}
              <div className="cb-card">
                <div className="cb-card-header">
                  <h2 className="cb-card-title">
                    <Shirt size={18} /> Traçabilité Complète des Filets (Moments 1, 2 &amp; 3)
                  </h2>
                </div>

                <div className="rl-toolbar">
                  <div className="rl-search-wrap">
                    <Search size={15} color="#6b7280" />
                    <input
                      type="text"
                      placeholder="Rechercher code filet, bien (GBE...), client, CMD..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="rl-filter-pills">
                    <button
                      type="button"
                      className={`rl-filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setStatusFilter('all')}
                    >
                      Tous ({filets.length})
                    </button>
                    {(Object.keys(STATUT_LABELS) as StatutFiletLinge[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`rl-filter-pill ${statusFilter === st ? 'active' : ''}`}
                        onClick={() => setStatusFilter(st)}
                      >
                        {STATUT_LABELS[st]} ({filets.filter((f) => f.statut === st).length})
                      </button>
                    ))}
                  </div>
                </div>

                {filteredFilets.length === 0 ? (
                  <div className="cb-empty">Aucun filet ne correspond aux filtres actifs.</div>
                ) : (
                  <div className="cb-table-wrap">
                    <table className="cb-table">
                      <thead>
                        <tr>
                          <th>Filet &amp; Bien</th>
                          <th>Moment 1 · Bureau</th>
                          <th>Moment 2 · Runner</th>
                          <th>Moment 3 · Laverie &amp; Montant</th>
                          <th>Statut &amp; Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredFilets.map((f) => {
                          const isBusy = busyActionId === f.id;
                          return (
                            <tr key={f.id}>
                              <td>
                                <strong style={{ color: '#054A40' }}>{f.code_filet}</strong>
                                <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{f.bien_code}</div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {f.client_name || '—'}
                                </div>
                                {f.commande_ramassage_numero && (
                                  <div style={{ fontSize: '0.72rem', color: '#4b5563' }}>
                                    Ram: {f.commande_ramassage_numero}
                                  </div>
                                )}
                                {f.commande_depot_numero && (
                                  <div style={{ fontSize: '0.72rem', color: '#4b5563' }}>
                                    Dép: {f.commande_depot_numero}
                                  </div>
                                )}
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  {f.retire_bureau_conteste ? (
                                    <span className="rl-pill-danger">
                                      Contesté ({f.retire_bureau_nb_conteste ?? '?'} pcs)
                                    </span>
                                  ) : f.retire_bureau_confirme_le ? (
                                    <span className="rl-pill-ok">
                                      Confirmé {formatDateTime(f.retire_bureau_confirme_le)}
                                    </span>
                                  ) : (
                                    <span className="rl-pill-neutral">En attente retrait</span>
                                  )}
                                </div>
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  <div>
                                    <strong>{f.total_pieces}</strong> pcs ({f.sets_calcules} sets +{' '}
                                    {f.pieces_supp_calculees} supp)
                                  </div>
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                    <span
                                      className={
                                        (f.remplissage_pct || 0) > 60 ? 'rl-pill-warn' : 'rl-pill-neutral'
                                      }
                                    >
                                      Rempl. {f.remplissage_pct ?? 0}%
                                    </span>
                                    {f.necessite_second_filet && (
                                      <span className="rl-pill-warn">2e filet requis</span>
                                    )}
                                  </div>
                                  {f.photo_ramassage && (
                                    <button
                                      type="button"
                                      className="rl-photo-thumb-btn"
                                      onClick={() => setLightboxUrl(f.photo_ramassage || null)}
                                    >
                                      <img
                                        src={f.photo_ramassage}
                                        alt={`Photo ${f.code_filet}`}
                                        className="rl-photo-thumb-img"
                                      />
                                      <Eye size={13} /> Photo sac
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  <div>
                                    <strong>{formatDh(f.montant)}</strong>{' '}
                                    {f.est_fige ? (
                                      <span className="rl-pill-ok">
                                        <Lock size={11} /> Figé {formatDateTime(f.montant_fige_le)}
                                      </span>
                                    ) : (
                                      <span className="rl-pill-neutral">Non figé</span>
                                    )}
                                  </div>
                                  {f.ecart !== 0 ? (
                                    f.ecart_arbitre ? (
                                      <span className="rl-pill-ok">
                                        Écart {f.ecart > 0 ? `+${f.ecart}` : f.ecart} arbitré
                                      </span>
                                    ) : (
                                      <span className="rl-pill-danger">
                                        Écart : {f.ecart > 0 ? `+${f.ecart}` : f.ecart} pcs (À arbitrer)
                                      </span>
                                    )
                                  ) : Object.keys(f.comptage_laverie || {}).length > 0 ? (
                                    <span className="rl-pill-ok">Recomptage conforme (0 écart)</span>
                                  ) : (
                                    <span className="rl-pill-neutral">En attente recomptage</span>
                                  )}
                                </div>
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  <span
                                    className={
                                      f.statut === 'depose' || f.statut === 'pret'
                                        ? 'rl-pill-ok'
                                        : 'rl-pill-neutral'
                                    }
                                  >
                                    {STATUT_LABELS[f.statut] || f.statut}
                                  </span>
                                  {canManageLaverieLifecycle && (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                                      {f.statut === 'en_laverie' && (
                                        <button
                                          type="button"
                                          className="cb-btn cb-btn-outline cb-btn-sm"
                                          disabled={isBusy}
                                          onClick={() => void handleLifecycleAction(f, 'lavage')}
                                        >
                                          Lancer lavage
                                        </button>
                                      )}
                                      {(f.statut === 'en_laverie' || f.statut === 'en_traitement') && (
                                        <button
                                          type="button"
                                          className="cb-btn cb-btn-primary cb-btn-sm"
                                          disabled={isBusy}
                                          onClick={() => void handleLifecycleAction(f, 'pret')}
                                        >
                                          Marquer prêt
                                        </button>
                                      )}
                                      {f.statut === 'pret' && (
                                        <button
                                          type="button"
                                          className="cb-btn cb-btn-gold cb-btn-sm"
                                          disabled={isBusy}
                                          onClick={() => void handleLifecycleAction(f, 'remettre')}
                                        >
                                          Remettre runner
                                        </button>
                                      )}
                                      {!f.est_fige &&
                                        Object.keys(f.comptage_laverie || {}).length > 0 &&
                                        (f.ecart === 0 || f.ecart_arbitre) && (
                                          <button
                                            type="button"
                                            className="cb-btn cb-btn-outline cb-btn-sm"
                                            disabled={isBusy}
                                            onClick={() => void handleLifecycleAction(f, 'figer')}
                                          >
                                            <Lock size={12} /> Figer
                                          </button>
                                        )}
                                    </div>
                                  )}
                                  {canArbitrerEcart &&
                                    (f.ecart !== 0 || f.retire_bureau_conteste) &&
                                    !f.ecart_arbitre && (
                                      <button
                                        type="button"
                                        className="cb-btn cb-btn-outline cb-btn-sm"
                                        style={{ borderColor: '#dc2626', color: '#dc2626' }}
                                        onClick={() => {
                                          setActiveTab('ecarts');
                                          openArbitrageModal(f);
                                        }}
                                      >
                                        <Scale size={13} /> Arbitrer
                                      </button>
                                    )}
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

              {/* Live 5-column Kanban Board */}
              <div className="cb-card">
                <div className="cb-card-header">
                  <h2 className="cb-card-title">Pipeline Temps Réel du Linge</h2>
                  <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>
                    + {filets.filter((f) => f.statut === 'depose').length} filet(s) déjà déposé(s) chez le client
                  </span>
                </div>
                <div className="rl-kanban-grid">
                  {(
                    [
                      ['compte_runner', '1. Compté Runner'],
                      ['en_laverie', '2. Reçu Laverie'],
                      ['en_traitement', '3. En Lavage'],
                      ['pret', '4. Prêt au Dépôt'],
                      ['remis_runner', '5. Remis Runner'],
                    ] as Array<[StatutFiletLinge, string]>
                  ).map(([colKey, colTitle]) => {
                    const colFilets = filets.filter((f) => f.statut === colKey);
                    return (
                      <div key={colKey} className="rl-kanban-col">
                        <div className="rl-kanban-col-head">
                          <span>{colTitle}</span>
                          <span className="rl-kanban-badge">{colFilets.length}</span>
                        </div>
                        <div className="rl-kanban-col-body">
                          {colFilets.length === 0 ? (
                            <div style={{ fontSize: '0.76rem', color: '#9ca3af', textAlign: 'center', padding: 14 }}>
                              Aucun filet
                            </div>
                          ) : (
                            colFilets.map((cf) => (
                              <div key={cf.id} className="rl-kanban-card">
                                <div className="rl-kanban-card-code">
                                  <span>{cf.code_filet}</span>
                                  {cf.ecart !== 0 && !cf.ecart_arbitre && (
                                    <AlertTriangle size={14} color="#dc2626" />
                                  )}
                                </div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#054A40' }}>
                                  {cf.bien_code}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#4b5563' }}>
                                  {cf.total_pieces} pcs · {cf.sets_calcules} sets ·{' '}
                                  <strong>{formatDh(cf.montant)}</strong>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: ECARTS A ARBITRER (TOLERANCE 0) */}
          {activeTab === 'ecarts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="rl-banner-gold">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <ShieldAlert size={18} />
                  Règle Tolérance 0 : Tout écart &ge; 1 pièce entre Runner et Laverie (ou contestation au bureau) bloque la clôture jusqu&apos;à arbitrage.
                </span>
                <div className="rl-filter-pills">
                  <button
                    type="button"
                    className={`rl-filter-pill ${ecartFilter === 'pending' ? 'active' : ''}`}
                    onClick={() => setEcartFilter('pending')}
                  >
                    À arbitrer ({pendingEcarts.length})
                  </button>
                  <button
                    type="button"
                    className={`rl-filter-pill ${ecartFilter === 'resolved' ? 'active' : ''}`}
                    onClick={() => setEcartFilter('resolved')}
                  >
                    Arbitrés ({resolvedEcarts.length})
                  </button>
                  <button
                    type="button"
                    className={`rl-filter-pill ${ecartFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setEcartFilter('all')}
                  >
                    Tous
                  </button>
                </div>
              </div>

              {visibleEcarts.length === 0 ? (
                <div className="cb-card" style={{ textAlign: 'center', padding: 40 }}>
                  <CheckCircle2 size={36} color="#059669" style={{ marginBottom: 8 }} />
                  <h3 style={{ margin: '0 0 6px', color: '#054A40' }}>Aucun écart dans cette vue</h3>
                  <p style={{ margin: 0, color: '#6b7280', fontSize: '0.88rem' }}>
                    Tous les recomptages Runner / Laverie et retraits bureau affichés sont concordants ou déjà arbitrés.
                  </p>
                </div>
              ) : (
                visibleEcarts.map((f) => {
                  const rMap = normalizeCountsMap(f.comptage_runner);
                  const lMap = normalizeCountsMap(f.comptage_laverie);
                  const compKeys = getAllComparisonKeys(f.comptage_runner, f.comptage_laverie);

                  return (
                    <div key={f.id} className={`rl-ecart-card ${f.ecart_arbitre ? 'resolved' : ''}`}>
                      <div className="rl-ecart-head">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1.02rem', color: '#054A40' }}>{f.code_filet}</strong>
                            <span className="rl-pill-neutral">{f.bien_code}</span>
                            {f.client_name && (
                              <span style={{ fontSize: '0.82rem', color: '#4b5563' }}>{f.client_name}</span>
                            )}
                            {f.ecart !== 0 && (
                              <span className={f.ecart_arbitre ? 'rl-pill-ok' : 'rl-pill-danger'}>
                                Écart : {f.ecart > 0 ? `+${f.ecart}` : f.ecart} pièce(s)
                              </span>
                            )}
                            {f.retire_bureau_conteste && (
                              <span className="rl-pill-warn">
                                Retrait bureau contesté ({f.retire_bureau_nb_conteste ?? '?'} pcs)
                              </span>
                            )}
                          </div>
                          {f.motif_ecart && (
                            <div style={{ fontSize: '0.84rem', color: '#991b1b', marginTop: 6 }}>
                              Motif laverie : <strong>{f.motif_ecart}</strong>
                            </div>
                          )}
                          {f.ecart_arbitre && f.ecart_commentaire && (
                            <div style={{ fontSize: '0.84rem', color: '#065f46', marginTop: 6 }}>
                              Décision d&apos;arbitrage : <strong>{f.ecart_commentaire}</strong>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          {f.photo_ramassage && (
                            <button
                              type="button"
                              className="rl-photo-thumb-btn"
                              onClick={() => setLightboxUrl(f.photo_ramassage || null)}
                            >
                              <Camera size={14} /> Voir preuve photo Runner
                            </button>
                          )}
                          {!f.ecart_arbitre && canArbitrerEcart && (
                            <button
                              type="button"
                              className="cb-btn cb-btn-primary cb-btn-sm"
                              onClick={() => openArbitrageModal(f)}
                            >
                              <Scale size={14} /> Arbitrer l&apos;écart
                            </button>
                          )}
                        </div>
                      </div>

                      {compKeys.length > 0 && (
                        <table className="rl-diff-table">
                          <thead>
                            <tr>
                              <th>Article</th>
                              <th>Comptage Runner (Moment 2)</th>
                              <th>Recomptage Laverie (Moment 3)</th>
                              <th>Delta</th>
                            </tr>
                          </thead>
                          <tbody>
                            {compKeys.map((k) => {
                              const qR = rMap[k] || 0;
                              const qL = lMap[k] || 0;
                              const delta = qL - qR;
                              return (
                                <tr key={k} className={delta !== 0 ? 'rl-diff-row-mismatch' : ''}>
                                  <td>{ARTICLE_LABELS[k] || k}</td>
                                  <td>{qR}</td>
                                  <td>{Object.keys(lMap).length > 0 ? qL : '—'}</td>
                                  <td>
                                    {Object.keys(lMap).length === 0
                                      ? 'En attente'
                                      : delta === 0
                                      ? '0 (Conforme)'
                                      : delta > 0
                                      ? `+${delta}`
                                      : String(delta)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: OBSERVATIONS LINGE ABIME & RELANCE CLIENT */}
          {activeTab === 'observations' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="rl-compliance-banner">
                <ShieldAlert size={20} style={{ flexShrink: 0 }} />
                <div>
                  <strong>Règle absolue de conformité (§5.8) :</strong> Interdiction absolue de retirer une pièce du
                  filet : toute pièce, même inutilisable, est restituée au client. Défaut : Non facturée (activation
                  pièce par pièce uniquement après décision commerciale / facturation).
                </div>
              </div>

              <div className="cb-card">
                <div className="cb-card-header">
                  <h2 className="cb-card-title">
                    <FileWarning size={18} /> Observations Linge Abîmé ({observations.length})
                  </h2>
                </div>

                {observations.length === 0 ? (
                  <div className="cb-empty">Aucune observation de linge abîmé enregistrée.</div>
                ) : (
                  <div className="cb-table-wrap">
                    <table className="cb-table">
                      <thead>
                        <tr>
                          <th>Filet &amp; Bien</th>
                          <th>Article &amp; Motif</th>
                          <th>Preuves Photo</th>
                          <th>Facturation (§5.8)</th>
                          <th>Relance Client</th>
                        </tr>
                      </thead>
                      <tbody>
                        {observations.map((obs) => {
                          const linkedFilet = filetsById.get(obs.filet);
                          return (
                            <tr key={obs.id}>
                              <td>
                                <strong style={{ color: '#054A40' }}>{obs.filet_code}</strong>
                                <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                  {linkedFilet?.bien_code || '—'}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {linkedFilet?.client_name || '—'}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#9ca3af' }}>
                                  {formatDateTime(obs.created_at)}
                                </div>
                              </td>

                              <td>
                                <div>
                                  <strong>{ARTICLE_LABELS[obs.article] || obs.article}</strong> &times;{' '}
                                  {obs.quantite}
                                </div>
                                <div style={{ marginTop: 4 }}>
                                  <span className="rl-pill-warn">{MOTIF_LABELS[obs.motif] || obs.motif}</span>
                                </div>
                                {obs.note && (
                                  <div style={{ fontSize: '0.78rem', color: '#4b5563', marginTop: 4 }}>
                                    {obs.note}
                                  </div>
                                )}
                              </td>

                              <td>
                                {obs.photos && obs.photos.length > 0 ? (
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {obs.photos.map((url, idx) => (
                                      <button
                                        key={`${obs.id}-ph-${idx}`}
                                        type="button"
                                        className="rl-photo-thumb-btn"
                                        onClick={() => setLightboxUrl(url)}
                                      >
                                        <img src={resolveAirbnbMediaUrl(url)} alt={`Preuve ${idx + 1}`} className="rl-photo-thumb-img" />
                                        #{idx + 1}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '0.78rem', color: '#9ca3af' }}>Aucune photo</span>
                                )}
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  {obs.facturee ? (
                                    <span className="rl-pill-danger">
                                      Facturée ({formatDh(obs.montant_facture)})
                                    </span>
                                  ) : (
                                    <span className="rl-pill-ok">Non facturée (défaut)</span>
                                  )}
                                  {canToggleFacturation && (
                                    <button
                                      type="button"
                                      className="cb-btn cb-btn-outline cb-btn-sm"
                                      style={{ marginTop: 4 }}
                                      onClick={() => openBillingModal(obs)}
                                    >
                                      {obs.facturee ? 'Modifier / Annuler' : 'Activer facturation'}
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td>
                                <div className="rl-moment-stack">
                                  {obs.notifie_client_le ? (
                                    <span className="rl-pill-ok">
                                      Client notifié le {formatDateTime(obs.notifie_client_le)}
                                    </span>
                                  ) : (
                                    <span className="rl-pill-warn">Client non notifié</span>
                                  )}
                                  {obs.message_commercial && (
                                    <div
                                      style={{
                                        fontSize: '0.75rem',
                                        color: '#4b5563',
                                        maxWidth: 260,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                      title={obs.message_commercial}
                                    >
                                      &laquo; {obs.message_commercial} &raquo;
                                    </div>
                                  )}
                                  {canNotifyClient && (
                                    <button
                                      type="button"
                                      className="cb-btn cb-btn-primary cb-btn-sm"
                                      style={{ marginTop: 4 }}
                                      onClick={() => openNotifyModal(obs)}
                                    >
                                      <MessageSquareShare size={13} />
                                      {obs.notifie_client_le
                                        ? 'Rééditer relance'
                                        : 'Transmettre au client (Éditer message)'}
                                    </button>
                                  )}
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
            </div>
          )}
        </>
      )}

      {/* MODAL: ARBITRAGE ECART */}
      {arbitrageFilet && (
        <div className="rl-modal-backdrop" onClick={() => !arbitrageSubmitting && setArbitrageFilet(null)}>
          <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rl-modal-header">
              <h3>Arbitrer l&apos;écart — {arbitrageFilet.code_filet}</h3>
              <button
                type="button"
                className="rl-btn-icon"
                onClick={() => setArbitrageFilet(null)}
                disabled={arbitrageSubmitting}
              >
                <X size={16} />
              </button>
            </div>
            <div className="rl-modal-body">
              <div style={{ fontSize: '0.86rem', color: '#374151' }}>
                Bien : <strong>{arbitrageFilet.bien_code}</strong> · Écart brut détecté :{' '}
                <strong style={{ color: '#dc2626' }}>
                  {arbitrageFilet.ecart > 0 ? `+${arbitrageFilet.ecart}` : arbitrageFilet.ecart} pièce(s)
                </strong>
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 8 }}>
                  Base retenue pour la facturation et le figeage :
                </div>
                <div className="rl-radio-cards">
                  <div
                    role="button"
                    tabIndex={0}
                    className={`rl-radio-card ${arbitrageBase === 'laverie' ? 'selected' : ''}`}
                    onClick={() => setArbitrageBase('laverie')}
                    onKeyDown={(e) => e.key === 'Enter' && setArbitrageBase('laverie')}
                  >
                    <strong>Comptage Laverie (Moment 3)</strong>
                    <span style={{ fontSize: '0.78rem', color: '#4b5563' }}>
                      Fait foi pour les pièces réellement reçues en laverie
                    </span>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    className={`rl-radio-card ${arbitrageBase === 'runner' ? 'selected' : ''}`}
                    onClick={() => setArbitrageBase('runner')}
                    onKeyDown={(e) => e.key === 'Enter' && setArbitrageBase('runner')}
                  >
                    <strong>Comptage Runner (Moment 2)</strong>
                    <span style={{ fontSize: '0.78rem', color: '#4b5563' }}>
                      Conserver le décompte initial pris chez le client
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="arbitrage-comment"
                  style={{ display: 'block', fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}
                >
                  Commentaire d&apos;arbitrage (obligatoire)
                </label>
                <textarea
                  id="arbitrage-comment"
                  className="rl-textarea"
                  placeholder="Ex: Photo du ramassage vérifiée, 1 taie d'oreiller manquante confirmée par la laverie..."
                  value={arbitrageComment}
                  onChange={(e) => setArbitrageComment(e.target.value)}
                />
              </div>
            </div>
            <div className="rl-modal-footer">
              <button
                type="button"
                className="cb-btn cb-btn-outline cb-btn-sm"
                onClick={() => setArbitrageFilet(null)}
                disabled={arbitrageSubmitting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="cb-btn cb-btn-primary cb-btn-sm"
                onClick={() => void handleSubmitArbitrage()}
                disabled={arbitrageSubmitting}
              >
                <ArrowRight size={14} />
                {arbitrageSubmitting ? 'Validation...' : "Confirmer l'arbitrage"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOTIFIER CLIENT OBSERVATION */}
      {notifyObs && (
        <div className="rl-modal-backdrop" onClick={() => !notifySubmitting && setNotifyObs(null)}>
          <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rl-modal-header">
              <h3>Transmettre au client — {notifyObs.filet_code}</h3>
              <button
                type="button"
                className="rl-btn-icon"
                onClick={() => setNotifyObs(null)}
                disabled={notifySubmitting}
              >
                <X size={16} />
              </button>
            </div>
            <div className="rl-modal-body">
              <div style={{ fontSize: '0.84rem', color: '#4b5563' }}>
                Article concerné : <strong>{ARTICLE_LABELS[notifyObs.article] || notifyObs.article}</strong> &times;{' '}
                {notifyObs.quantite} ({MOTIF_LABELS[notifyObs.motif] || notifyObs.motif})
              </div>
              <div>
                <label
                  htmlFor="notify-message"
                  style={{ display: 'block', fontWeight: 700, fontSize: '0.85rem', marginBottom: 6 }}
                >
                  Message commercial éditable
                </label>
                <textarea
                  id="notify-message"
                  className="rl-textarea"
                  style={{ minHeight: 190 }}
                  value={notifyMessage}
                  onChange={(e) => setNotifyMessage(e.target.value)}
                />
              </div>
            </div>
            <div className="rl-modal-footer">
              <button
                type="button"
                className="cb-btn cb-btn-outline cb-btn-sm"
                onClick={() => setNotifyObs(null)}
                disabled={notifySubmitting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="cb-btn cb-btn-primary cb-btn-sm"
                onClick={() => void handleSubmitNotify()}
                disabled={notifySubmitting}
              >
                <Send size={14} />
                {notifySubmitting ? 'Envoi...' : 'Enregistrer et notifier le client'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ACTIVER FACTURATION OBSERVATION */}
      {billingObs && (
        <div className="rl-modal-backdrop" onClick={() => !billingSubmitting && setBillingObs(null)}>
          <div className="rl-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="rl-modal-header">
              <h3>Facturation Linge Abîmé — {billingObs.filet_code}</h3>
              <button
                type="button"
                className="rl-btn-icon"
                onClick={() => setBillingObs(null)}
                disabled={billingSubmitting}
              >
                <X size={16} />
              </button>
            </div>
            <div className="rl-modal-body">
              <div style={{ fontSize: '0.84rem', color: '#4b5563' }}>
                {ARTICLE_LABELS[billingObs.article] || billingObs.article} &times; {billingObs.quantite} —{' '}
                {MOTIF_LABELS[billingObs.motif] || billingObs.motif}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={billingEnabled}
                  onChange={(e) => setBillingEnabled(e.target.checked)}
                />
                Activer la facturation exceptionnelle de cette pièce
              </label>
              {billingEnabled && !isPriceMaskedRole && (
                <div>
                  <label
                    htmlFor="billing-amount"
                    style={{ display: 'block', fontWeight: 700, fontSize: '0.84rem', marginBottom: 6 }}
                  >
                    Supplément exceptionnel (DH — 0 si inclus dans le filet)
                  </label>
                  <input
                    id="billing-amount"
                    type="number"
                    min="0"
                    step="5"
                    className="rl-input"
                    value={billingAmount}
                    onChange={(e) => setBillingAmount(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="rl-modal-footer">
              <button
                type="button"
                className="cb-btn cb-btn-outline cb-btn-sm"
                onClick={() => setBillingObs(null)}
                disabled={billingSubmitting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="cb-btn cb-btn-primary cb-btn-sm"
                onClick={() => void handleSubmitBilling()}
                disabled={billingSubmitting}
              >
                {billingSubmitting ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHOTO LIGHTBOX */}
      {lightboxUrl && (
        <div className="rl-modal-backdrop" onClick={() => setLightboxUrl(null)}>
          <div
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '90vh',
              background: '#0f172a',
              borderRadius: 14,
              padding: 12,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="rl-btn-icon"
              style={{ position: 'absolute', top: 14, right: 14 }}
              onClick={() => setLightboxUrl(null)}
            >
              <X size={16} />
            </button>
            <img
              src={resolveAirbnbMediaUrl(lightboxUrl)}
              alt="Preuve photo linge"
              style={{ maxWidth: '85vw', maxHeight: '82vh', borderRadius: 8, display: 'block' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
