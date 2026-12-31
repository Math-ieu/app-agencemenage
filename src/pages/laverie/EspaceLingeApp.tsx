import { useState, useEffect, useCallback, useMemo, type FormEvent } from 'react';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import {
  getFiletsLinge,
  getObservationsLinge,
  getTourneeRunner,
  recevoirLaverieFilet,
  figerMontantLinge,
  marquerLavageFilet,
  marquerSechageFilet,
  marquerPretFilet,
  remettreRunnerFilet,
  arbitrerEcartLinge,
  createObservationLinge,
  activerFacturationObservation,
  extractResults,
  resolveAirbnbMediaUrl,
} from '../../api/airbnb';
import type {
  FiletLinge,
  MotifObservationLinge,
  ObservationLinge,
  TourneeRunnerResponse,
} from '../../types/airbnb';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import {
  Shirt,
  ShieldCheck,
  Printer,
  LogOut,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Lock,
  Plus,
  Minus,
  Scale,
  Image as ImageIcon,
  X,
  ArrowRight,
  ShieldAlert,
  Calendar,
  Wind,
} from 'lucide-react';
import './EspaceLingeApp.css';

// ── Canonical Linen Keys & Conversion (NO Pricing / Cloisonnement §2.2) ─────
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

const ALL_CANONICAL_ITEMS = [
  ...SET_ITEMS.map((i) => ({ ...i, isSet: true })),
  ...HORS_SET_ITEMS.map((i) => ({ ...i, req: 0, isSet: false })),
];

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

const MOTIF_LABELS: Record<MotifObservationLinge, string> = {
  taches_persistantes: 'Lavé, taches persistantes',
  non_lavable: "Non lavable en l'état",
  inutilisable: 'Inutilisable après lavage',
  dechire: 'Déchiré',
};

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

function formatArticleLabel(key: string): string {
  const found = ALL_CANONICAL_ITEMS.find((i) => i.key === key);
  if (found) return found.label;
  if (key === 'autres') return 'Autre article';
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function computePiecesSummary(counts: Record<string, number>) {
  let totalPieces = 0;
  for (const v of Object.values(counts)) {
    totalPieces += Math.max(0, Math.floor(Number(v) || 0));
  }
  if (totalPieces === 0) {
    return { totalPieces: 0, setsCalcules: 0, piecesSupp: 0 };
  }
  const setsCalcules = Math.min(
    ...SET_ITEMS.map((item) =>
      Math.floor(Math.max(0, Math.floor(Number(counts[item.key]) || 0)) / item.req)
    )
  );
  const piecesSupp = Math.max(0, totalPieces - setsCalcules * 8);
  return { totalPieces, setsCalcules, piecesSupp };
}

function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTomorrowYmd(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function EspaceLingeApp() {
  const { user, logout } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const tomorrowYmd = useMemo(() => getTomorrowYmd(), []);

  const [activeTab, setActiveTab] = useState<'reception' | 'lavage' | 'demain' | 'ecarts' | 'observations'>(
    'reception'
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [filets, setFilets] = useState<FiletLinge[]>([]);
  const [observations, setObservations] = useState<ObservationLinge[]>([]);
  const [tomorrowTournee, setTomorrowTournee] = useState<TourneeRunnerResponse | null>(null);
  const [selectedFiletId, setSelectedFiletId] = useState<string | null>(null);

  // Moment 3 Recomptage state
  const [laverieCounts, setLaverieCounts] = useState<Record<string, number>>({});
  const [motifEcart, setMotifEcart] = useState('');
  const [savingRecount, setSavingRecount] = useState(false);
  const [freezingId, setFreezingId] = useState<string | null>(null);
  const [workflowActionId, setWorkflowActionId] = useState<string | null>(null);

  // Arbitration modal
  const [arbitrageTarget, setArbitrageTarget] = useState<FiletLinge | null>(null);
  const [arbitrageBase, setArbitrageBase] = useState<'laverie' | 'runner'>('laverie');
  const [arbitrageComment, setArbitrageComment] = useState('');
  const [arbitrating, setArbitrating] = useState(false);

  // Observation creation modal
  const [obsModalOpen, setObsModalOpen] = useState(false);
  const [obsFiletId, setObsFiletId] = useState('');
  const [obsArticle, setObsArticle] = useState('grandes_serviettes');
  const [obsCustomArticle, setObsCustomArticle] = useState('');
  const [obsQuantite, setObsQuantite] = useState(1);
  const [obsMotif, setObsMotif] = useState<MotifObservationLinge>('taches_persistantes');
  const [obsPhotos, setObsPhotos] = useState<string[]>([]);
  const [obsDraftPhoto, setObsDraftPhoto] = useState('');
  const [obsNote, setObsNote] = useState('');
  const [creatingObs, setCreatingObs] = useState(false);

  // Observation billing toggle state (ZERO DH amount visible/editable for Responsable Linge)
  const [togglingObsId, setTogglingObsId] = useState<string | null>(null);

  // Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fetchData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [fRes, oRes, tomRes] = await Promise.all([
          getFiletsLinge(),
          getObservationsLinge(),
          getTourneeRunner({ date: tomorrowYmd }).catch(() => null),
        ]);
        const loadedFilets = extractResults<FiletLinge>(fRes.data);
        const loadedObs = extractResults<ObservationLinge>(oRes.data);
        setFilets(loadedFilets);
        setObservations(loadedObs);
        setTomorrowTournee(tomRes?.data || null);
      } catch (err: any) {
        console.error('Erreur chargement espace linge:', err);
        addToast(
          err?.response?.data?.error || 'Erreur lors du chargement des filets et observations.',
          'error'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [addToast]
  );

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  // Derived lists for the 4 tabs
  const receptionFilets = useMemo(
    () =>
      filets.filter(
        (f) =>
          f.statut === 'compte_runner' ||
          (f.statut === 'en_laverie' && !f.montant_fige_le && (f.ecart === 0 || f.ecart_arbitre))
      ),
    [filets]
  );

  const compteRunnerCount = useMemo(
    () => filets.filter((f) => f.statut === 'compte_runner').length,
    [filets]
  );

  const lavageFilets = useMemo(
    () =>
      filets.filter((f) =>
        ['en_laverie', 'en_traitement', 'en_sechage', 'pret', 'remis_runner'].includes(f.statut)
      ),
    [filets]
  );

  const tomorrowDeposits = useMemo(
    () =>
      (tomorrowTournee?.missions_runner || []).filter(
        (m) => m.nature_linge === 'depot_ramassage' || m.nature_linge === 'depot_seul'
      ),
    [tomorrowTournee]
  );

  const ecartFilets = useMemo(
    () =>
      filets.filter(
        (f) => (f.ecart !== 0 || f.retire_bureau_conteste) && !f.ecart_arbitre
      ),
    [filets]
  );

  // Auto-select first reception filet if none selected or current no longer exists
  useEffect(() => {
    if (receptionFilets.length === 0) {
      if (selectedFiletId && !filets.some((f) => f.id === selectedFiletId)) {
        setSelectedFiletId(null);
      }
      return;
    }
    if (!selectedFiletId || !receptionFilets.some((f) => f.id === selectedFiletId)) {
      setSelectedFiletId(receptionFilets[0].id);
    }
  }, [receptionFilets, filets, selectedFiletId]);

  const selectedFilet = useMemo(
    () => filets.find((f) => f.id === selectedFiletId) || null,
    [filets, selectedFiletId]
  );

  // Initialize Moment 3 recount form whenever selectedFilet changes
  useEffect(() => {
    if (!selectedFilet) return;
    const runnerNorm = normalizeCountsDict(selectedFilet.comptage_runner);
    const lavNorm = normalizeCountsDict(selectedFilet.comptage_laverie);
    const initialSource =
      Object.keys(lavNorm).length > 0 ? lavNorm : runnerNorm;
    setLaverieCounts(initialSource);
    setMotifEcart(selectedFilet.motif_ecart || '');
  }, [selectedFilet?.id, selectedFilet?.updated_at]);

  // All article keys to display in Moment 3 comparison table
  const comparisonKeys = useMemo(() => {
    const runnerNorm = normalizeCountsDict(selectedFilet?.comptage_runner);
    const keys = new Set<string>(ALL_CANONICAL_ITEMS.map((i) => i.key));
    Object.keys(runnerNorm).forEach((k) => keys.add(k));
    Object.keys(laverieCounts).forEach((k) => keys.add(k));
    return Array.from(keys);
  }, [selectedFilet?.comptage_runner, laverieCounts]);

  const comparisonRows = useMemo(() => {
    const runnerNorm = normalizeCountsDict(selectedFilet?.comptage_runner);
    return comparisonKeys.map((key) => {
      const rQty = runnerNorm[key] || 0;
      const lQty = Math.max(0, Math.floor(Number(laverieCounts[key]) || 0));
      return {
        key,
        label: formatArticleLabel(key),
        runnerQty: rQty,
        laverieQty: lQty,
        diff: lQty - rQty,
      };
    });
  }, [comparisonKeys, selectedFilet?.comptage_runner, laverieCounts]);

  const hasAnyDiscrepancy = comparisonRows.some((r) => r.diff !== 0);
  const runnerSummary = useMemo(
    () => computePiecesSummary(normalizeCountsDict(selectedFilet?.comptage_runner)),
    [selectedFilet?.comptage_runner]
  );
  const laverieSummary = useMemo(
    () => computePiecesSummary(laverieCounts),
    [laverieCounts]
  );

  const stepLaverieCount = (key: string, delta: number) => {
    setLaverieCounts((prev) => ({
      ...prev,
      [key]: Math.max(0, (prev[key] || 0) + delta),
    }));
  };

  const setLaverieCountExact = (key: string, val: number) => {
    setLaverieCounts((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.floor(Number(val) || 0)),
    }));
  };

  const buildCleanComptagePayload = (raw: Record<string, number>): Record<string, number> => {
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      const qty = Math.max(0, Math.floor(Number(v) || 0));
      if (qty > 0 && !META_KEYS.has(k)) {
        clean[k] = qty;
      }
    }
    return clean;
  };

  // ── Moment 3 Actions ───────────────────────────────────────────────────────
  const handleRecevoirLaverie = async () => {
    if (!selectedFilet) return;
    const cleanComptage = buildCleanComptagePayload(laverieCounts);
    if (Object.keys(cleanComptage).length === 0) {
      addToast('Le recomptage laverie doit contenir au moins 1 pièce.', 'warning');
      return;
    }
    setSavingRecount(true);
    try {
      const res = await recevoirLaverieFilet(selectedFilet.id, {
        comptage_laverie: cleanComptage,
        motif_ecart: hasAnyDiscrepancy ? motifEcart.trim() || undefined : undefined,
      });
      if (res.data?.ecart !== 0) {
        addToast(
          `Écart de ${res.data.ecart} pièce(s) détecté — filet dirigé vers l'arbitrage.`,
          'warning'
        );
      } else {
        addToast('Recomptage laverie conforme (écart 0) — prêt à figer !', 'success');
      }
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors du recomptage laverie.', 'error');
    } finally {
      setSavingRecount(false);
    }
  };

  const handleFigerMontant = async (filet: FiletLinge, withCurrentRecount = false) => {
    setFreezingId(filet.id);
    try {
      const payload = withCurrentRecount
        ? { comptage_laverie: buildCleanComptagePayload(laverieCounts) }
        : undefined;
      await figerMontantLinge(filet.id, payload);
      addToast(`Comptage du filet ${filet.code_filet || filet.bien_code} figé avec succès.`, 'success');
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Impossible de figer ce filet.', 'error');
    } finally {
      setFreezingId(null);
    }
  };

  // ── Workflow Transitions ───────────────────────────────────────────────────
  const handleWorkflowStep = async (
    filet: FiletLinge,
    step: 'lavage' | 'sechage' | 'pret' | 'remettre'
  ) => {
    setWorkflowActionId(filet.id);
    try {
      if (step === 'lavage') {
        await marquerLavageFilet(filet.id);
        addToast(`${filet.code_filet} passé en lavage / traitement.`, 'success');
      } else if (step === 'sechage') {
        await marquerSechageFilet(filet.id);
        addToast(`${filet.code_filet} passé en séchage / repassage.`, 'success');
      } else if (step === 'pret') {
        await marquerPretFilet(filet.id);
        addToast(`${filet.code_filet} marqué Prêt au départ.`, 'success');
      } else {
        await remettreRunnerFilet(filet.id);
        addToast(`${filet.code_filet} remis au runner.`, 'success');
      }
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors du changement de statut.', 'error');
    } finally {
      setWorkflowActionId(null);
    }
  };

  // ── Print Plaque d'identification filet (F-11 — ZÉRO prix / ZÉRO adresse) ──
  const handlePrintPlaque = (f: FiletLinge) => {
    const counts = normalizeCountsDict(
      f.comptage_laverie && Object.keys(f.comptage_laverie).length > 0
        ? f.comptage_laverie
        : f.comptage_runner
    );
    const itemsHtml = Object.entries(counts)
      .map(
        ([k, qty]) =>
          `<tr><td style="padding:4px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(formatArticleLabel(k))}</td><td style="padding:4px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${qty}</td></tr>`
      )
      .join('');
    const w = window.open('', '_blank', 'width=460,height=620');
    if (!w) {
      addToast('Autorisez les fenêtres pop-up pour imprimer la plaque.', 'warning');
      return;
    }
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Plaque ${escapeHtml(f.code_filet || f.bien_code || 'Filet')}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 20px; color: #0f172a; }
  .box { border: 2px solid #00473e; border-radius: 10px; padding: 16px; }
  .code { font-size: 28px; font-weight: 900; color: #00473e; letter-spacing: 1px; }
  .sac { font-size: 15px; font-weight: 700; margin-top: 4px; color: #334155; }
  .kpi { margin: 12px 0; padding: 10px; background: #f1f5f9; border-radius: 6px; font-size: 14px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  .foot { margin-top: 14px; font-size: 11px; color: #64748b; text-align: center; }
</style></head><body>
  <div class="box">
    <div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;">Plaque d'identification Laverie</div>
    <div class="code">${escapeHtml(f.bien_code || 'BIEN')}</div>
    <div class="sac">Filet : ${escapeHtml(f.code_filet || f.id)}</div>
    <div class="kpi">${f.total_pieces} pièce(s) · ${f.sets_calcules} set(s) complet(s) + ${f.pieces_supp_calculees} hors-set</div>
    ${itemsHtml ? `<table><thead><tr><th style="text-align:left;padding:4px 8px;border-bottom:2px solid #cbd5e1;">Article</th><th style="text-align:right;padding:4px 8px;border-bottom:2px solid #cbd5e1;">Qté</th></tr></thead><tbody>${itemsHtml}</tbody></table>` : ''}
    <div class="foot">Agence Ménage · Blanchisserie (Document interne sans tarif ni adresse)</div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body></html>`);
    w.document.close();
  };

  // ── Print Feuille de route demain (F-11 — ZÉRO prix / ZÉRO adresse) ────────
  const handlePrintFeuilleRouteDemain = () => {
    const alertMap = new Map(
      (tomorrowTournee?.alertes_filets_non_prets || []).map((a) => [a.commande_id, a.message])
    );
    const rowsHtml = tomorrowDeposits
      .map((cmd) => {
        const readyFilets = filets.filter(
          (f) => f.bien === cmd.bien && (f.statut === 'pret' || f.statut === 'remis_runner')
        );
        const alertMsg = alertMap.get(cmd.id);
        const statutTxt = alertMsg
          ? `NON PRÊT (${alertMsg})`
          : readyFilets.length > 0
          ? `PRÊT (${readyFilets.map((f) => f.code_filet).join(', ')})`
          : 'À vérifier';
        return `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:700;">${escapeHtml(cmd.bien_code || '')}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(cmd.numero)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(cmd.heure_prestation?.slice(0, 5) || '--:--')}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(cmd.runner_name || 'Non assigné')}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:700;">${escapeHtml(statutTxt)}</td>
        </tr>`;
      })
      .join('');
    const w = window.open('', '_blank', 'width=760,height=640');
    if (!w) {
      addToast('Autorisez les fenêtres pop-up pour imprimer la feuille de route.', 'warning');
      return;
    }
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Feuille de route laverie — ${escapeHtml(tomorrowYmd)}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
  h1 { color: #00473e; font-size: 20px; margin: 0 0 6px; }
  p { color: #64748b; font-size: 13px; margin: 0 0 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; padding: 8px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; }
</style></head><body>
  <h1>Feuille de route Laverie — Filets à remettre demain (${escapeHtml(tomorrowYmd)})</h1>
  <p>${tomorrowDeposits.length} dépôt(s) prévu(s) · Document interne sans tarif ni adresse client.</p>
  <table><thead><tr><th>Bien</th><th>Commande</th><th>Heure</th><th>Runner</th><th>Statut Filet</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="5" style="padding:12px;text-align:center;">Aucun dépôt prévu demain.</td></tr>'}</tbody></table>
  <script>window.onload = function() { window.print(); };</script>
</body></html>`);
    w.document.close();
  };

  // ── Arbitration ────────────────────────────────────────────────────────────
  const openArbitrageModal = (f: FiletLinge) => {
    setArbitrageTarget(f);
    setArbitrageBase('laverie');
    setArbitrageComment('');
  };

  const handleArbitrerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!arbitrageTarget) return;
    if (!arbitrageComment.trim()) {
      addToast("Le commentaire d'arbitrage est obligatoire.", 'warning');
      return;
    }
    setArbitrating(true);
    try {
      await arbitrerEcartLinge(arbitrageTarget.id, {
        base_retenue: arbitrageBase,
        commentaire: arbitrageComment.trim(),
      });
      addToast('Écart arbitré et validé.', 'success');
      setArbitrageTarget(null);
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || "Erreur lors de l'arbitrage.", 'error');
    } finally {
      setArbitrating(false);
    }
  };

  // ── Observations Linge Abîmé (§5.8) ────────────────────────────────────────
  const openCreateObsModal = () => {
    setObsFiletId(selectedFilet?.id || filets[0]?.id || '');
    setObsArticle('grandes_serviettes');
    setObsCustomArticle('');
    setObsQuantite(1);
    setObsMotif('taches_persistantes');
    setObsPhotos([]);
    setObsDraftPhoto('');
    setObsNote('');
    setObsModalOpen(true);
  };

  const handleAddObsPhoto = (url: string) => {
    if (!url) return;
    setObsPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));
    setObsDraftPhoto('');
  };

  const handleCreateObservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!obsFiletId) {
      addToast('Veuillez sélectionner un filet.', 'warning');
      return;
    }
    const articleLabel =
      obsArticle === 'autre_custom'
        ? obsCustomArticle.trim()
        : formatArticleLabel(obsArticle);
    if (!articleLabel) {
      addToast("Veuillez indiquer l'article concerné.", 'warning');
      return;
    }

    setCreatingObs(true);
    try {
      await createObservationLinge({
        filet: obsFiletId,
        article: articleLabel,
        quantite: Math.max(1, Math.floor(Number(obsQuantite) || 1)),
        motif: obsMotif,
        photos: obsPhotos,
        note: obsNote.trim() || undefined,
      });
      addToast(
        'Observation enregistrée (Non facturée par défaut, pièce conservée dans le filet).',
        'success'
      );
      setObsModalOpen(false);
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || "Erreur lors de la création de l'observation.", 'error');
    } finally {
      setCreatingObs(false);
    }
  };

  const handleToggleObsFacturation = async (obs: ObservationLinge) => {
    const nextFacturee = !obs.facturee;
    setTogglingObsId(obs.id);
    try {
      await activerFacturationObservation(obs.id, {
        facturee: nextFacturee,
      });
      addToast(
        nextFacturee
          ? 'Facturation activée pour cette pièce.'
          : 'Facturation désactivée (Non facturée).',
        'success'
      );
      await fetchData(true);
    } catch (err: any) {
      addToast(err?.response?.data?.error || 'Erreur lors de la mise à jour.', 'error');
    } finally {
      setTogglingObsId(null);
    }
  };

  const userDisplayName =
    user?.full_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'Responsable Linge';
  const avatarInitial = (userDisplayName[0] || 'L').toUpperCase();

  const filetById = useMemo(() => {
    const m: Record<string, FiletLinge> = {};
    filets.forEach((f) => {
      m[f.id] = f;
    });
    return m;
  }, [filets]);

  const renderKanbanCard = (f: FiletLinge) => {
    const hasUnresolvedEcart = (f.ecart !== 0 || f.retire_bureau_conteste) && !f.ecart_arbitre;
    const obsCount = f.observations?.length || 0;

    return (
      <div
        key={f.id}
        className="la-kanban-card"
        style={{
          borderLeft: hasUnresolvedEcart
            ? '4px solid #b3362b'
            : f.statut === 'pret'
            ? '4px solid #1c7a4d'
            : f.statut === 'remis_runner'
            ? '4px solid #2a5fa8'
            : undefined,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
          <span className="la-code-badge">{f.bien_code || 'BIEN'}</span>
          {f.montant_fige_le ? (
            <span className="la-pill ok">
              <Lock size={11} /> Figé
            </span>
          ) : (
            <span className="la-pill warn">Non figé</span>
          )}
        </div>

        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#141b1a' }}>
          {f.code_filet || 'Filet'}
        </div>

        <div style={{ fontSize: '0.78rem', color: '#6b7671' }}>
          <strong>{f.total_pieces}</strong> pièces · {f.sets_calcules} set(s) +{' '}
          {f.pieces_supp_calculees} supp.
        </div>

        {f.necessite_second_filet && (
          <span className="la-pill warn" style={{ width: 'fit-content' }}>
            2e filet requis ({f.remplissage_pct ?? 0}%)
          </span>
        )}

        {f.bien_sets_rechange_client !== undefined &&
          f.bien_sets_rechange_client !== null &&
          f.bien_sets_rechange_client < 3 && (
            <span className="la-pill warn" style={{ width: 'fit-content' }}>
              ⚠ Stock &lt; 3 sets ({f.bien_sets_rechange_client} set(s))
            </span>
          )}

        {obsCount > 0 && (
          <span className="la-pill danger" style={{ width: 'fit-content' }}>
            {obsCount} observation(s) linge abîmé
          </span>
        )}

        {hasUnresolvedEcart && (
          <div style={{ fontSize: '0.74rem', color: '#b3362b', fontWeight: 700 }}>
            ⚠ Écart non arbitré ({f.ecart}) — bloqué
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.35rem' }}>
          {f.statut === 'en_laverie' && (
            <>
              {!f.montant_fige_le && !hasUnresolvedEcart && (
                <button
                  type="button"
                  onClick={() => handleFigerMontant(f, false)}
                  disabled={freezingId === f.id}
                  className="la-btn-gold"
                  style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem' }}
                >
                  <Lock size={13} />
                  <span>{freezingId === f.id ? 'Figeage...' : 'Figer le comptage'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleWorkflowStep(f, 'lavage')}
                disabled={workflowActionId === f.id}
                className="la-btn-primary"
                style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem' }}
              >
                <ArrowRight size={13} />
                <span>Passer en lavage</span>
              </button>
            </>
          )}

          {f.statut === 'en_traitement' && (
            <>
              <button
                type="button"
                onClick={() => handleWorkflowStep(f, 'sechage')}
                disabled={workflowActionId === f.id}
                className="la-btn-secondary"
                style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem' }}
              >
                <Wind size={13} />
                <span>Passer en séchage</span>
              </button>
              <button
                type="button"
                onClick={() => handleWorkflowStep(f, 'pret')}
                disabled={workflowActionId === f.id || hasUnresolvedEcart}
                className="la-btn-primary"
                style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem' }}
              >
                <CheckCircle2 size={13} />
                <span>Marquer Prêt</span>
              </button>
            </>
          )}

          {f.statut === 'en_sechage' && (
            <button
              type="button"
              onClick={() => handleWorkflowStep(f, 'pret')}
              disabled={workflowActionId === f.id || hasUnresolvedEcart}
              className="la-btn-primary"
              style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem' }}
            >
              <CheckCircle2 size={13} />
              <span>Marquer Prêt</span>
            </button>
          )}

          {f.statut === 'pret' && (
            <button
              type="button"
              onClick={() => handleWorkflowStep(f, 'remettre')}
              disabled={workflowActionId === f.id}
              className="la-btn-primary"
              style={{ padding: '0.45rem 0.7rem', fontSize: '0.76rem', background: '#2a5fa8' }}
            >
              <ArrowRight size={13} />
              <span>Remettre au Runner</span>
            </button>
          )}

          {f.statut === 'remis_runner' && (
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#2a5fa8' }}>
              {f.retire_bureau_confirme_le
                ? `✓ Retrait confirmé (${formatDateTimeFr(f.retire_bureau_confirme_le)})`
                : f.retire_bureau_conteste
                ? `⚠ Retrait contesté (${f.retire_bureau_nb_conteste ?? 0} pcs)`
                : 'En attente de confirmation bureau'}
            </div>
          )}

          <button
            type="button"
            onClick={() => handlePrintPlaque(f)}
            className="la-btn-secondary"
            style={{ padding: '0.38rem 0.65rem', fontSize: '0.73rem' }}
            title="Imprimer la plaque d'identification (sans tarif ni adresse)"
          >
            <Printer size={12} />
            <span>Imprimer plaque</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="la-root">
      {/* Header Bar — Strict Cloisonnement (no addresses, no access codes, no tariffs) */}
      <header className="la-header">
        <div className="la-header-left">
          <div className="la-avatar">{avatarInitial}</div>
          <div>
            <div className="la-role-tag">Espace Laverie · Blanchisserie</div>
            <h1 className="la-title">{userDisplayName}</h1>
          </div>
        </div>

        <div className="la-header-actions">
          <button
            type="button"
            onClick={() => window.print()}
            className="la-btn-header"
            title="Imprimer"
          >
            <Printer size={15} />
            <span>Imprimer</span>
          </button>
          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={refreshing || loading}
            className="la-btn-header"
            title="Actualiser"
          >
            <RefreshCw size={15} className={refreshing ? 'la-spin' : ''} />
            <span>Actualiser</span>
          </button>
          <button type="button" onClick={logout} className="la-btn-header">
            <LogOut size={15} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      <main className="la-main">
        {/* Subtabs with Live Counters */}
        <nav className="la-subtabs">
          <button
            type="button"
            onClick={() => setActiveTab('reception')}
            className={`la-subtab-btn ${activeTab === 'reception' ? 'active' : ''}`}
          >
            <ShieldCheck size={16} />
            <span>À recevoir &amp; Recompter</span>
            <span className="la-tab-count">{compteRunnerCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lavage')}
            className={`la-subtab-btn ${activeTab === 'lavage' ? 'active' : ''}`}
          >
            <Shirt size={16} />
            <span>Kanban Lavage (5 étapes)</span>
            <span className="la-tab-count">{lavageFilets.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('demain')}
            className={`la-subtab-btn ${activeTab === 'demain' ? 'active' : ''}`}
          >
            <Calendar size={16} />
            <span>À remettre demain</span>
            <span className={`la-tab-count ${(tomorrowTournee?.alertes_filets_non_prets?.length || 0) > 0 ? 'alert' : ''}`}>
              {tomorrowDeposits.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ecarts')}
            className={`la-subtab-btn ${activeTab === 'ecarts' ? 'active' : ''}`}
          >
            <Scale size={16} />
            <span>Écarts à arbitrer</span>
            <span className={`la-tab-count ${ecartFilets.length > 0 ? 'alert' : ''}`}>
              {ecartFilets.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('observations')}
            className={`la-subtab-btn ${activeTab === 'observations' ? 'active' : ''}`}
          >
            <AlertTriangle size={16} />
            <span>Linge abîmé</span>
            <span className="la-tab-count">{observations.length}</span>
          </button>
        </nav>

        {loading ? (
          <div className="la-empty">
            <RefreshCw size={24} className="la-spin" style={{ margin: '0 auto 0.5rem' }} />
            <div>Chargement des filets de la laverie...</div>
          </div>
        ) : (
          <>
            {/* ================================================================= */}
            {/* TAB 1 : À RECEVOIR & RECOMPTER (MOMENT 3 — TOLÉRANCE ZÉRO)        */}
            {/* ================================================================= */}
            {activeTab === 'reception' && (
              <div className="la-split-grid">
                {/* Left Column: Filets List */}
                <div className="la-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#00473e' }}>
                    Filets à contrôler ({receptionFilets.length})
                  </div>

                  {receptionFilets.length === 0 ? (
                    <div className="la-empty" style={{ padding: '1.5rem 0.75rem' }}>
                      Aucun filet en attente de recomptage ou de figeage.
                    </div>
                  ) : (
                    receptionFilets.map((f) => (
                      <div
                        key={f.id}
                        className={`la-filet-list-item ${
                          selectedFilet?.id === f.id ? 'selected' : ''
                        }`}
                        onClick={() => setSelectedFiletId(f.id)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="la-code-badge">{f.bien_code || 'BIEN'}</span>
                          <span
                            className={`la-pill ${
                              f.statut === 'compte_runner' ? 'warn' : 'blue'
                            }`}
                          >
                            {f.statut === 'compte_runner' ? 'À recevoir' : 'Reçu · À figer'}
                          </span>
                        </div>
                        <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>
                          {f.code_filet || 'Filet'}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#6b7671' }}>
                          Annoncé runner : <strong>{f.total_pieces}</strong> pièce(s) ·{' '}
                          {f.sets_calcules} set(s)
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Right Column: Moment 3 Side-by-Side Recount */}
                <div className="la-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {!selectedFilet ? (
                    <div className="la-empty">
                      Sélectionnez un filet à gauche pour effectuer le recomptage contradictoire.
                    </div>
                  ) : (
                    <>
                      {/* Filet Header */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          borderBottom: '1px solid #e3e8e6',
                          paddingBottom: '0.9rem',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span className="la-code-badge" style={{ fontSize: '0.9rem' }}>
                              {selectedFilet.bien_code}
                            </span>
                            <span style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                              {selectedFilet.code_filet}
                            </span>
                            {selectedFilet.montant_fige_le ? (
                              <span className="la-pill ok">
                                <Lock size={12} /> Figé le{' '}
                                {formatDateTimeFr(selectedFilet.montant_fige_le)}
                              </span>
                            ) : (
                              <span className="la-pill warn">Non figé</span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#6b7671', marginTop: '0.3rem' }}>
                            {selectedFilet.commande_ramassage_numero
                              ? `Commande ramassage : ${selectedFilet.commande_ramassage_numero} · `
                              : ''}
                            Remplissage : {selectedFilet.remplissage_pct ?? 50}%
                            {selectedFilet.necessite_second_filet ? ' (2e filet requis)' : ''}
                          </div>
                        </div>

                        {selectedFilet.photo_ramassage && (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(selectedFilet.photo_ramassage!)}
                            className="la-btn-secondary"
                            style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem' }}
                          >
                            <ImageIcon size={14} />
                            <span>Photo ramassage</span>
                          </button>
                        )}
                      </div>

                      {/* Zero-Tolerance Live Banner */}
                      {hasAnyDiscrepancy ? (
                        <div className="la-banner danger">
                          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                          <div>
                            <strong>
                              ÉCART DÉTECTÉ — tolérance 0 : blocage automatique vers arbitrage
                            </strong>
                            <div>
                              Écart net : {laverieSummary.totalPieces - runnerSummary.totalPieces}{' '}
                              pièce(s). Le figeage est bloqué jusqu&apos;à arbitrage.
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="la-banner success">
                          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                          <div>
                            <strong>Aucune différence (Écart = 0)</strong>
                            <div>
                              Recomptage conforme au comptage runner : prêt à recevoir et figer.
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Side-by-side Table */}
                      <div className="la-table-wrap">
                        <table className="la-table">
                          <thead>
                            <tr>
                              <th>Article</th>
                              <th>Comptage Runner</th>
                              <th>Recomptage Laverie</th>
                              <th>Écart</th>
                            </tr>
                          </thead>
                          <tbody>
                            {comparisonRows.map((row) => (
                              <tr key={row.key} className={row.diff !== 0 ? 'diff-row' : ''}>
                                <td>
                                  <strong>{row.label}</strong>
                                </td>
                                <td>
                                  <span style={{ fontWeight: 700, color: '#475569' }}>
                                    {row.runnerQty}
                                  </span>
                                </td>
                                <td>
                                  <div className="la-stepper-inline">
                                    <button
                                      type="button"
                                      onClick={() => stepLaverieCount(row.key, -1)}
                                      disabled={Boolean(selectedFilet.montant_fige_le)}
                                      className="la-step-btn"
                                    >
                                      <Minus size={14} />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      disabled={Boolean(selectedFilet.montant_fige_le)}
                                      value={row.laverieQty}
                                      onChange={(e) =>
                                        setLaverieCountExact(row.key, Number(e.target.value))
                                      }
                                      className="la-step-num"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => stepLaverieCount(row.key, 1)}
                                      disabled={Boolean(selectedFilet.montant_fige_le)}
                                      className="la-step-btn"
                                    >
                                      <Plus size={14} />
                                    </button>
                                  </div>
                                </td>
                                <td>
                                  {row.diff === 0 ? (
                                    <span className="la-pill ok">0</span>
                                  ) : (
                                    <span className="la-pill danger">
                                      {row.diff > 0 ? `+${row.diff}` : row.diff}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Summary Bar (ONLY pieces / sets / supp — ZERO tariffs) */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          background: '#f6f8f7',
                          border: '1px solid #e3e8e6',
                          borderRadius: '0.75rem',
                          padding: '0.85rem 1rem',
                          fontSize: '0.85rem',
                        }}
                      >
                        <div>
                          Annoncé Runner : <strong>{runnerSummary.totalPieces} pcs</strong> (
                          {runnerSummary.setsCalcules} sets + {runnerSummary.piecesSupp} supp.)
                        </div>
                        <div>
                          Recompté Laverie : <strong>{laverieSummary.totalPieces} pcs</strong> (
                          {laverieSummary.setsCalcules} sets + {laverieSummary.piecesSupp} supp.)
                        </div>
                      </div>

                      {/* Optional Motif Ecart when discrepancy exists */}
                      {hasAnyDiscrepancy && !selectedFilet.montant_fige_le && (
                        <div>
                          <label className="la-label">Motif / Observation d&apos;écart</label>
                          <input
                            type="text"
                            className="la-input"
                            placeholder="Ex: 1 taie manquante au déballage..."
                            value={motifEcart}
                            onChange={(e) => setMotifEcart(e.target.value)}
                          />
                        </div>
                      )}

                      {/* Actions */}
                      {!selectedFilet.montant_fige_le && (
                        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={handleRecevoirLaverie}
                            disabled={savingRecount}
                            className="la-btn-primary"
                          >
                            <ShieldCheck size={16} />
                            <span>
                              {savingRecount
                                ? 'Enregistrement...'
                                : hasAnyDiscrepancy
                                ? 'Signaler écart & Envoyer en arbitrage'
                                : 'Valider la réception laverie'}
                            </span>
                          </button>

                          {(!hasAnyDiscrepancy || selectedFilet.ecart_arbitre) && (
                            <button
                              type="button"
                              onClick={() =>
                                handleFigerMontant(
                                  selectedFilet,
                                  selectedFilet.statut === 'compte_runner'
                                )
                              }
                              disabled={freezingId === selectedFilet.id}
                              className="la-btn-gold"
                            >
                              <Lock size={16} />
                              <span>
                                {freezingId === selectedFilet.id
                                  ? 'Figeage...'
                                  : 'Figer le comptage'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2 : KANBAN LAVAGE 5 COLONNES (F-11)                           */}
            {/* ================================================================= */}
            {activeTab === 'lavage' && (
              <div className="la-kanban-grid">
                <div className="la-kanban-col">
                  <div className="la-kanban-head">
                    <span>1. Reçu / Contrôlé</span>
                    <span>{filets.filter((f) => f.statut === 'en_laverie').length}</span>
                  </div>
                  <div className="la-kanban-body">
                    {filets
                      .filter((f) => f.statut === 'en_laverie')
                      .map((f) => renderKanbanCard(f))}
                  </div>
                </div>

                <div className="la-kanban-col">
                  <div className="la-kanban-head">
                    <span>2. En lavage</span>
                    <span>{filets.filter((f) => f.statut === 'en_traitement').length}</span>
                  </div>
                  <div className="la-kanban-body">
                    {filets
                      .filter((f) => f.statut === 'en_traitement')
                      .map((f) => renderKanbanCard(f))}
                  </div>
                </div>

                <div className="la-kanban-col">
                  <div className="la-kanban-head">
                    <span>3. Séchage / Repassage</span>
                    <span>{filets.filter((f) => f.statut === 'en_sechage').length}</span>
                  </div>
                  <div className="la-kanban-body">
                    {filets
                      .filter((f) => f.statut === 'en_sechage')
                      .map((f) => renderKanbanCard(f))}
                  </div>
                </div>

                <div className="la-kanban-col">
                  <div className="la-kanban-head">
                    <span>4. Prêt au départ</span>
                    <span>{filets.filter((f) => f.statut === 'pret').length}</span>
                  </div>
                  <div className="la-kanban-body">
                    {filets
                      .filter((f) => f.statut === 'pret')
                      .map((f) => renderKanbanCard(f))}
                  </div>
                </div>

                <div className="la-kanban-col">
                  <div className="la-kanban-head">
                    <span>5. Remis au runner</span>
                    <span>{filets.filter((f) => f.statut === 'remis_runner').length}</span>
                  </div>
                  <div className="la-kanban-body">
                    {filets
                      .filter((f) => f.statut === 'remis_runner')
                      .map((f) => renderKanbanCard(f))}
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2B : FILETS À REMETTRE DEMAIN (F-11)                          */}
            {/* ================================================================= */}
            {activeTab === 'demain' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div
                  className="la-card"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#00473e' }}>
                      Filets à remettre au runner demain ({tomorrowYmd})
                    </h2>
                    <div style={{ fontSize: '0.8rem', color: '#6b7671', marginTop: 3 }}>
                      {tomorrowDeposits.length} dépôt(s) planifié(s) ·{' '}
                      {tomorrowTournee?.alertes_filets_non_prets?.length || 0} alerte(s) filet non prêt
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePrintFeuilleRouteDemain}
                    className="la-btn-primary"
                  >
                    <Printer size={15} />
                    <span>Imprimer feuille de route demain</span>
                  </button>
                </div>

                {(tomorrowTournee?.alertes_filets_non_prets?.length || 0) > 0 && (
                  <div className="la-banner danger">
                    <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <strong>
                        {tomorrowTournee?.alertes_filets_non_prets.length} dépôt(s) de demain sans filet prêt !
                      </strong>
                      <div>
                        Priorisez ces logements dans le Kanban Lavage avant la remise runner du matin.
                      </div>
                    </div>
                  </div>
                )}

                {tomorrowDeposits.length === 0 ? (
                  <div className="la-empty">
                    <CheckCircle2 size={28} color="#1c7a4d" style={{ margin: '0 auto 0.5rem' }} />
                    <div style={{ fontWeight: 700, color: '#141b1a' }}>
                      Aucun dépôt de linge prévu pour demain ({tomorrowYmd})
                    </div>
                  </div>
                ) : (
                  <div className="la-card">
                    <div className="la-table-wrap">
                      <table className="la-table">
                        <thead>
                          <tr>
                            <th>Code Bien</th>
                            <th>Commande</th>
                            <th>Heure</th>
                            <th>Runner</th>
                            <th>Filet(s) Prêt(s)</th>
                            <th>Statut Préparation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tomorrowDeposits.map((cmd) => {
                            const readyList = filets.filter(
                              (f) =>
                                f.bien === cmd.bien &&
                                (f.statut === 'pret' || f.statut === 'remis_runner')
                            );
                            const alerte = tomorrowTournee?.alertes_filets_non_prets?.find(
                              (a) => a.commande_id === cmd.id
                            );
                            return (
                              <tr key={cmd.id} className={alerte ? 'diff-row' : ''}>
                                <td>
                                  <span className="la-code-badge">{cmd.bien_code || 'BIEN'}</span>
                                </td>
                                <td>
                                  <strong>{cmd.numero}</strong>
                                </td>
                                <td>{cmd.heure_prestation?.slice(0, 5) || '—'}</td>
                                <td>{cmd.runner_name || 'Non assigné'}</td>
                                <td>
                                  {readyList.length > 0
                                    ? readyList
                                        .map((f) => `${f.code_filet} (${f.total_pieces} pcs)`)
                                        .join(', ')
                                    : 'Aucun filet prêt'}
                                </td>
                                <td>
                                  {alerte ? (
                                    <span className="la-pill danger">⚠ Non prêt</span>
                                  ) : (
                                    <span className="la-pill ok">✓ Prêt au départ</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 3 : ÉCARTS À ARBITRER                                         */}
            {/* ================================================================= */}
            {activeTab === 'ecarts' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {ecartFilets.length === 0 ? (
                  <div className="la-empty">
                    <CheckCircle2 size={28} color="#1c7a4d" style={{ margin: '0 auto 0.5rem' }} />
                    <div style={{ fontWeight: 700, color: '#141b1a' }}>
                      Aucun écart en attente d&apos;arbitrage
                    </div>
                  </div>
                ) : (
                  ecartFilets.map((f) => {
                    const rNorm = normalizeCountsDict(f.comptage_runner);
                    const lNorm = normalizeCountsDict(f.comptage_laverie);
                    const keys = Array.from(new Set([...Object.keys(rNorm), ...Object.keys(lNorm)]));

                    return (
                      <div key={f.id} className="la-card" style={{ borderLeft: '4px solid #b3362b' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: '0.75rem',
                            marginBottom: '0.85rem',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span className="la-code-badge">{f.bien_code}</span>
                              <strong>{f.code_filet}</strong>
                              {f.ecart !== 0 && (
                                <span className="la-pill danger">
                                  Écart comptage : {f.ecart > 0 ? `+${f.ecart}` : f.ecart} pcs
                                </span>
                              )}
                              {f.retire_bureau_conteste && (
                                <span className="la-pill warn">
                                  Contestation bureau ({f.retire_bureau_nb_conteste ?? 0} pcs)
                                </span>
                              )}
                            </div>
                            {f.motif_ecart && (
                              <div style={{ fontSize: '0.82rem', color: '#7c2a22', marginTop: '0.35rem' }}>
                                Motif : {f.motif_ecart}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {f.photo_ramassage && (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(f.photo_ramassage!)}
                                className="la-btn-secondary"
                              >
                                <ImageIcon size={14} />
                                <span>Photo</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openArbitrageModal(f)}
                              className="la-btn-primary"
                            >
                              <Scale size={15} />
                              <span>Arbitrer l&apos;écart</span>
                            </button>
                          </div>
                        </div>

                        {keys.length > 0 && (
                          <div className="la-table-wrap">
                            <table className="la-table">
                              <thead>
                                <tr>
                                  <th>Article</th>
                                  <th>Runner</th>
                                  <th>Laverie</th>
                                  <th>Différence</th>
                                </tr>
                              </thead>
                              <tbody>
                                {keys.map((k) => {
                                  const rv = rNorm[k] || 0;
                                  const lv = lNorm[k] || 0;
                                  const d = lv - rv;
                                  return (
                                    <tr key={k} className={d !== 0 ? 'diff-row' : ''}>
                                      <td>{formatArticleLabel(k)}</td>
                                      <td>{rv}</td>
                                      <td>{lv}</td>
                                      <td>
                                        <span className={`la-pill ${d === 0 ? 'ok' : 'danger'}`}>
                                          {d > 0 ? `+${d}` : d}
                                        </span>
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
                  })
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 4 : LINGE ABÎMÉ (OBSERVATIONS §5.8)                          */}
            {/* ================================================================= */}
            {activeTab === 'observations' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="la-banner danger">
                  <ShieldAlert size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>
                      Interdiction absolue de retirer une pièce du filet : toute pièce même
                      inutilisable est restituée au client. Défaut : Non facturée.
                    </strong>
                    <div>
                      Activez la facturation pièce par pièce uniquement lorsque le lavage a été
                      réellement effectué. Le client est toujours notifié, facturé ou non.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#00473e' }}>
                    Registre des observations linge abîmé ({observations.length})
                  </h2>
                  <button
                    type="button"
                    onClick={openCreateObsModal}
                    disabled={filets.length === 0}
                    className="la-btn-primary"
                  >
                    <Plus size={16} />
                    <span>Signaler une pièce abîmée</span>
                  </button>
                </div>

                {observations.length === 0 ? (
                  <div className="la-empty">
                    Aucune observation de linge abîmé enregistrée.
                  </div>
                ) : (
                  <div className="la-table-wrap">
                    <table className="la-table">
                      <thead>
                        <tr>
                          <th>Filet / Bien</th>
                          <th>Article &amp; Qté</th>
                          <th>Motif &amp; Note</th>
                          <th>Photos</th>
                          <th>Devenir pièce</th>
                          <th>Facturation pièce par pièce (§5.8)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {observations.map((obs) => {
                          const parentFilet = filetById[obs.filet];
                          return (
                            <tr key={obs.id}>
                              <td>
                                <span className="la-code-badge">
                                  {parentFilet?.bien_code || 'BIEN'}
                                </span>
                                <div style={{ fontSize: '0.76rem', color: '#6b7671', marginTop: 4 }}>
                                  {obs.filet_code || parentFilet?.code_filet || obs.filet}
                                </div>
                              </td>
                              <td>
                                <strong>{obs.article}</strong> × {obs.quantite}
                              </td>
                              <td>
                                <span className="la-pill warn">
                                  {MOTIF_LABELS[obs.motif] || obs.motif}
                                </span>
                                {obs.note && (
                                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: 4 }}>
                                    {obs.note}
                                  </div>
                                )}
                              </td>
                              <td>
                                {obs.photos && obs.photos.length > 0 ? (
                                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                    {obs.photos.map((pUrl, i) => (
                                      <button
                                        key={i}
                                        type="button"
                                        onClick={() => setLightboxUrl(pUrl)}
                                        className="la-btn-secondary"
                                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem' }}
                                      >
                                        <ImageIcon size={12} /> #{i + 1}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '0.76rem', color: '#8a938f' }}>Aucune</span>
                                )}
                              </td>
                              <td>
                                <span className="la-pill blue">Restituée dans le filet</span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => handleToggleObsFacturation(obs)}
                                  disabled={togglingObsId === obs.id}
                                  className={obs.facturee ? 'la-btn-gold' : 'la-btn-secondary'}
                                  style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                                >
                                  {obs.facturee
                                    ? 'Facturation activée (lavé) ✓'
                                    : 'Non facturée · Activer si lavée'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Modal Arbitrage Écart */}
      {arbitrageTarget && (
        <div className="la-modal-overlay" onClick={() => setArbitrageTarget(null)}>
          <form
            className="la-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleArbitrerSubmit}
          >
            <div className="la-modal-header">
              <h3>Arbitrer l&apos;écart — {arbitrageTarget.bien_code}</h3>
              <button
                type="button"
                onClick={() => setArbitrageTarget(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <div className="la-modal-body">
              <div>
                <label className="la-label">Base retenue *</label>
                <select
                  value={arbitrageBase}
                  onChange={(e) => setArbitrageBase(e.target.value as 'laverie' | 'runner')}
                  className="la-select"
                >
                  <option value="laverie">
                    Comptage Laverie (fait foi — erreur comptage runner / perte)
                  </option>
                  <option value="runner">Comptage Runner (aligner la laverie sur le runner)</option>
                </select>
              </div>
              <div>
                <label className="la-label">Commentaire d&apos;arbitrage *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Expliquez la décision d'arbitrage..."
                  value={arbitrageComment}
                  onChange={(e) => setArbitrageComment(e.target.value)}
                  className="la-textarea"
                />
              </div>
            </div>
            <div className="la-modal-footer">
              <button
                type="button"
                onClick={() => setArbitrageTarget(null)}
                className="la-btn-secondary"
              >
                Annuler
              </button>
              <button type="submit" disabled={arbitrating} className="la-btn-primary">
                {arbitrating ? 'Validation...' : 'Valider arbitrage'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Créer Observation Linge Abîmé */}
      {obsModalOpen && (
        <div className="la-modal-overlay" onClick={() => setObsModalOpen(false)}>
          <form
            className="la-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateObservation}
          >
            <div className="la-modal-header">
              <h3>Signaler une pièce de linge abîmée</h3>
              <button
                type="button"
                onClick={() => setObsModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <div className="la-modal-body">
              <div className="la-banner warning" style={{ padding: '0.7rem 0.9rem', fontSize: '0.78rem' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Par défaut : <strong>Non facturée</strong>. La pièce reste obligatoirement dans le
                  filet et est restituée au client.
                </span>
              </div>

              <div>
                <label className="la-label">Filet concerné *</label>
                <select
                  required
                  value={obsFiletId}
                  onChange={(e) => setObsFiletId(e.target.value)}
                  className="la-select"
                >
                  <option value="">Sélectionner un filet</option>
                  {filets.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.bien_code} · {f.code_filet || f.id} ({f.total_pieces} pcs)
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="la-label">Article *</label>
                  <select
                    value={obsArticle}
                    onChange={(e) => setObsArticle(e.target.value)}
                    className="la-select"
                  >
                    {ALL_CANONICAL_ITEMS.map((i) => (
                      <option key={i.key} value={i.key}>
                        {i.label}
                      </option>
                    ))}
                    <option value="autre_custom">Autre article (préciser)</option>
                  </select>
                </div>

                <div>
                  <label className="la-label">Quantité *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={obsQuantite}
                    onChange={(e) => setObsQuantite(Number(e.target.value))}
                    className="la-input"
                  />
                </div>
              </div>

              {obsArticle === 'autre_custom' && (
                <div>
                  <label className="la-label">Nom de l&apos;article *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Couverture..."
                    value={obsCustomArticle}
                    onChange={(e) => setObsCustomArticle(e.target.value)}
                    className="la-input"
                  />
                </div>
              )}

              <div>
                <label className="la-label">Motif *</label>
                <select
                  value={obsMotif}
                  onChange={(e) => setObsMotif(e.target.value as MotifObservationLinge)}
                  className="la-select"
                >
                  <option value="taches_persistantes">Lavé, taches persistantes</option>
                  <option value="non_lavable">Non lavable en l&apos;état</option>
                  <option value="inutilisable">Inutilisable après lavage</option>
                  <option value="dechire">Déchiré</option>
                </select>
              </div>

              <div>
                <AirbnbPhotoUploader
                  label="Ajouter une photo justificative"
                  category="linge"
                  value={obsDraftPhoto}
                  onChange={handleAddObsPhoto}
                  compact
                />
                {obsPhotos.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    {obsPhotos.map((url, idx) => (
                      <div
                        key={url}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          background: '#e6f2f0',
                          color: '#00473e',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '0.4rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                        }}
                      >
                        <span>Photo #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setObsPhotos((prev) => prev.filter((p) => p !== url))
                          }
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="la-label">Note / Détails</label>
                <textarea
                  rows={2}
                  placeholder="Précisions complémentaires..."
                  value={obsNote}
                  onChange={(e) => setObsNote(e.target.value)}
                  className="la-textarea"
                />
              </div>
            </div>
            <div className="la-modal-footer">
              <button
                type="button"
                onClick={() => setObsModalOpen(false)}
                className="la-btn-secondary"
              >
                Annuler
              </button>
              <button type="submit" disabled={creatingObs} className="la-btn-primary">
                {creatingObs ? 'Enregistrement...' : 'Enregistrer (Non facturée)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="la-modal-overlay" onClick={() => setLightboxUrl(null)}>
          <div
            style={{
              maxWidth: '90vw',
              maxHeight: '90vh',
              background: '#0f172a',
              borderRadius: '0.75rem',
              padding: '0.75rem',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                background: 'rgba(255,255,255,0.9)',
                border: 'none',
                borderRadius: '50%',
                width: 30,
                height: 30,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} />
            </button>
            <img
              src={resolveAirbnbMediaUrl(lightboxUrl)}
              alt="Justificatif linge"
              style={{ maxWidth: '85vw', maxHeight: '80vh', objectFit: 'contain', borderRadius: 6 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
