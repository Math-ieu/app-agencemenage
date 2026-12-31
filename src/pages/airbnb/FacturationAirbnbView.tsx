import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Ban,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  History,
  Lock,
  Percent,
  RefreshCw,
  ShieldAlert,
  Unlock,
  X,
} from 'lucide-react';
import {
  annulerBasculeMensuelle,
  annulerFactureAirbnb,
  downloadFactureAirbnbPdf,
  enregistrerPaiementAirbnb,
  extractResults,
  genererFacturePassage,
  genererFacturesCycle,
  getCalendrierFacturation,
  getCommandesAirbnb,
  getFacturationResume,
  getFacturesAirbnb,
  getJournalAuditAirbnb,
  gesteCommercialAirbnb,
  leverSuspensionAirbnb,
  reactiverCommandeAirbnb,
  reductionPartielleAirbnb,
  resolveAirbnbMediaUrl,
} from '../../api/airbnb';
import { getClients } from '../../api/client';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type { Client } from '../../types';
import type {
  CalendrierEcheanceItem,
  CommandeAirbnb,
  FacturationResume,
  FactureAirbnb,
  JournalAuditAirbnb,
} from '../../types/airbnb';
import './AirbnbCore.css';
import './AirbnbModule.css';
import './FacturationAirbnb.css';

type TabKey = 'factures' | 'calendrier' | 'audit';
type PaymentMode = 'virement' | 'carte' | 'cheque' | 'especes';

const STATUT_FACTURE_LABELS: Record<string, string> = {
  en_attente: 'En attente',
  partiel: 'Partiellement payée',
  paye: 'Payée',
  annule: 'Annulée',
};

const MODE_FACTURATION_LABELS: Record<string, string> = {
  quinzaine: 'Fin de quinzaine',
  mensuel: 'Fin de mois',
  passage: 'Après chaque passage',
  fin_quinzaine: 'Fin de quinzaine',
  fin_mois: 'Fin de mois',
  au_passage: 'Après chaque passage',
  par_commande: 'Après chaque passage',
};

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

export function FacturationAirbnbView() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const role = user?.role || '';
  const isOpsOrFieldBlocked = [
    'responsable_operations',
    'charge_operations',
    'operationnel',
    'runner',
    'responsable_linge',
    'client_conciergerie',
  ].includes(role);
  const isRFOrAdmin = ['admin', 'responsable_facturation'].includes(role);
  const isRCOrAdmin = ['admin', 'responsable_commercial'].includes(role);
  const canReadAudit = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'responsable_facturation',
    'responsable_operations',
  ].includes(role);

  const todayIso = useMemo(() => getTodayIso(), []);

  const [activeTab, setActiveTab] = useState<TabKey>('factures');
  const [loading, setLoading] = useState<boolean>(false);
  const [factures, setFactures] = useState<FactureAirbnb[]>([]);
  const [resume, setResume] = useState<FacturationResume | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [auditLogs, setAuditLogs] = useState<JournalAuditAirbnb[]>([]);

  // Filters
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [statutFilter, setStatutFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Drawer detail
  const [detailFacture, setDetailFacture] = useState<FactureAirbnb | null>(null);

  // Cycle generation modal
  const [cycleOpen, setCycleOpen] = useState<boolean>(false);
  const [cycleDate, setCycleDate] = useState<string>(todayIso);
  const [cycleClientId, setCycleClientId] = useState<string>('');
  const [cycleSubmitting, setCycleSubmitting] = useState<boolean>(false);

  // Passage generation modal
  const [passageOpen, setPassageOpen] = useState<boolean>(false);
  const [facturableCmds, setFacturableCmds] = useState<CommandeAirbnb[]>([]);
  const [selectedPassageCmdId, setSelectedPassageCmdId] = useState<string>('');
  const [passageLoading, setPassageLoading] = useState<boolean>(false);
  const [passageSubmitting, setPassageSubmitting] = useState<boolean>(false);

  // Payment modal
  const [payFacture, setPayFacture] = useState<FactureAirbnb | null>(null);
  const [payMontant, setPayMontant] = useState<string>('');
  const [payMode, setPayMode] = useState<PaymentMode>('virement');
  const [payDate, setPayDate] = useState<string>(todayIso);
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [paySubmitting, setPaySubmitting] = useState<boolean>(false);

  // Lever 1: Annuler (full vs partial)
  const [cancelFacture, setCancelFacture] = useState<FactureAirbnb | null>(null);
  const [cancelScope, setCancelScope] = useState<'full' | 'partial'>('full');
  const [cancelSelectedLineIds, setCancelSelectedLineIds] = useState<string[]>([]);
  const [cancelCommandeId, setCancelCommandeId] = useState<string>('');
  const [cancelMotif, setCancelMotif] = useState<string>('');
  const [cancelSubmitting, setCancelSubmitting] = useState<boolean>(false);

  // Lever 2: Geste commercial
  const [gesteFacture, setGesteFacture] = useState<FactureAirbnb | null>(null);
  const [gesteMontant, setGesteMontant] = useState<string>('');
  const [gesteDesignation, setGesteDesignation] = useState<string>('Geste commercial');
  const [gesteMotif, setGesteMotif] = useState<string>('');
  const [gesteSubmitting, setGesteSubmitting] = useState<boolean>(false);

  // Lever 3: Reduction partielle
  const [reducFacture, setReducFacture] = useState<FactureAirbnb | null>(null);
  const [reducMontant, setReducMontant] = useState<string>('');
  const [reducCommandeId, setReducCommandeId] = useState<string>('');
  const [reducDesignation, setReducDesignation] = useState<string>('Réduction partielle');
  const [reducMotif, setReducMotif] = useState<string>('');
  const [reducSubmitting, setReducSubmitting] = useState<boolean>(false);

  // Lever suspension modal
  const [suspendModalOpen, setSuspendModalOpen] = useState<boolean>(false);
  const [suspendClientId, setSuspendClientId] = useState<string>('');
  const [suspendMotif, setSuspendMotif] = useState<string>('');
  const [suspendSubmitting, setSuspendSubmitting] = useState<boolean>(false);
  const [reactivableCmds, setReactivableCmds] = useState<
    Array<{ id: string; numero: string; date_prestation: string }>
  >([]);
  const [reactivatingCmdId, setReactivatingCmdId] = useState<string | null>(null);

  // Annuler bascule mensuelle (R.C. / Admin)
  const [basculeOpen, setBasculeOpen] = useState<boolean>(false);
  const [basculeClientId, setBasculeClientId] = useState<string>('');
  const [basculeMotif, setBasculeMotif] = useState<string>('');
  const [basculeSubmitting, setBasculeSubmitting] = useState<boolean>(false);

  // Calendrier tab
  const [calClientId, setCalClientId] = useState<string>('');
  const [calendrier, setCalendrier] = useState<CalendrierEcheanceItem[]>([]);
  const [calLoading, setCalLoading] = useState<boolean>(false);

  const loadMainData = useCallback(async () => {
    if (isOpsOrFieldBlocked) return;
    setLoading(true);
    try {
      const [facRes, resRes, cliRes] = await Promise.all([
        getFacturesAirbnb(),
        getFacturationResume(),
        getClients({ is_airbnb: 'true', page_size: 200 }),
      ]);
      const facList = extractResults<FactureAirbnb>(facRes.data);
      setFactures(facList);
      setResume(resRes.data);
      const cliList = extractResults<Client>(cliRes.data).filter((c) => c.is_airbnb !== false);
      setClients(cliList);
      setCalClientId((prev) => prev || (cliList[0] ? String(cliList[0].id) : ''));

      if (canReadAudit) {
        try {
          const audRes = await getJournalAuditAirbnb({ entite: 'Facture' });
          setAuditLogs(extractResults<JournalAuditAirbnb>(audRes.data));
        } catch {
          setAuditLogs([]);
        }
      }
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement de la facturation Airbnb.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [isOpsOrFieldBlocked, canReadAudit, addToast]);

  useEffect(() => {
    loadMainData();
  }, [loadMainData]);

  useEffect(() => {
    if (!calClientId || isOpsOrFieldBlocked) {
      setCalendrier([]);
      return;
    }
    setCalLoading(true);
    getCalendrierFacturation(Number(calClientId), 5)
      .then((res) => setCalendrier(res.data?.calendrier || []))
      .catch((err) => {
        addToast(extractApiError(err, 'Impossible de charger le calendrier.'), 'error');
        setCalendrier([]);
      })
      .finally(() => setCalLoading(false));
  }, [calClientId, isOpsOrFieldBlocked, addToast]);

  const clientsById = useMemo(() => {
    const map: Record<number, Client> = {};
    for (const c of clients) map[c.id] = c;
    return map;
  }, [clients]);

  const suspendedClients = useMemo(
    () => clients.filter((c) => c.statut_airbnb === 'suspendu'),
    [clients]
  );

  // Synchronize detailFacture when list refreshes
  useEffect(() => {
    if (!detailFacture) return;
    const fresh = factures.find((f) => f.id === detailFacture.id);
    if (fresh) setDetailFacture(fresh);
  }, [factures, detailFacture]);

  const filteredFactures = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return factures.filter((f) => {
      if (clientFilter !== 'all' && String(f.client) !== clientFilter) return false;
      if (statutFilter !== 'all' && f.statut !== statutFilter) return false;
      if (!q) return true;
      return (
        f.numero.toLowerCase().includes(q) ||
        (f.client_name || '').toLowerCase().includes(q) ||
        (f.client_trigramme || '').toLowerCase().includes(q) ||
        (f.virement_reference || '').toLowerCase().includes(q)
      );
    });
  }, [factures, clientFilter, statutFilter, searchTerm]);

  const handleDownloadPdf = async (f: FactureAirbnb) => {
    try {
      const res = await downloadFactureAirbnbPdf(f.id);
      triggerBlobDownload(res.data, `facture-${f.numero}.pdf`);
      addToast(`PDF ${f.numero} téléchargé.`, 'success');
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du téléchargement du PDF.'), 'error');
    }
  };

  // Cycle generation
  const handleGenererCycle = async () => {
    setCycleSubmitting(true);
    try {
      const res = await genererFacturesCycle({
        date: cycleDate || undefined,
        client_id: cycleClientId ? Number(cycleClientId) : undefined,
      });
      const count = res.data?.factures_creees?.length || 0;
      const bascules = res.data?.bascules_count || 0;
      addToast(
        `${count} facture(s) de cycle générée(s)${
          bascules > 0 ? ` • ${bascules} bascule(s) mensuelle(s) appliquée(s)` : ''
        }.`,
        'success'
      );
      setCycleOpen(false);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la génération du cycle.'), 'error');
    } finally {
      setCycleSubmitting(false);
    }
  };

  // Passage generation
  const openPassageModal = async () => {
    setPassageOpen(true);
    setSelectedPassageCmdId('');
    setPassageLoading(true);
    try {
      const res = await getCommandesAirbnb({ statut: 'facturable' });
      const list = extractResults<CommandeAirbnb>(res.data);
      setFacturableCmds(list);
      if (list[0]) setSelectedPassageCmdId(String(list[0].id));
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement des commandes facturables.'), 'error');
    } finally {
      setPassageLoading(false);
    }
  };

  const handleGenererPassage = async () => {
    if (!selectedPassageCmdId) {
      addToast('Veuillez sélectionner une commande facturable.', 'warning');
      return;
    }
    setPassageSubmitting(true);
    try {
      const res = await genererFacturePassage(selectedPassageCmdId);
      addToast(`Facture au passage ${res.data?.numero || ''} générée.`, 'success');
      setPassageOpen(false);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la génération au passage.'), 'error');
    } finally {
      setPassageSubmitting(false);
    }
  };

  // Payment
  const openPaymentModal = (f: FactureAirbnb) => {
    setPayFacture(f);
    setPayMontant(String(f.reste_a_payer || f.montant_total || ''));
    setPayMode('virement');
    setPayDate(todayIso);
    setPayRef(f.virement_reference || '');
    setPayNotes('');
  };

  const handleConfirmPayment = async () => {
    if (!payFacture) return;
    const amt = Number(payMontant);
    if (!amt || amt <= 0) {
      addToast('Veuillez saisir un montant strictement positif.', 'warning');
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await enregistrerPaiementAirbnb(payFacture.id, {
        montant: amt,
        mode: payMode,
        date: payDate,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
      });
      const payload = res.data as {
        entree_caisse_id?: number;
        client_reactive?: boolean;
        reactived_client?: boolean;
      };
      const wasReactived = Boolean(payload.reactived_client ?? payload.client_reactive);
      addToast(
        `Paiement enregistré (${formatDh(amt)})${
          payload.entree_caisse_id ? ` • EntreeCaisse #${payload.entree_caisse_id}` : ''
        }${wasReactived ? ' • Suspension client levée automatiquement !' : ''}`,
        'success'
      );
      setPayFacture(null);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'enregistrement du paiement."), 'error');
    } finally {
      setPaySubmitting(false);
    }
  };

  // Levier 1: Annuler
  const openCancelModal = (f: FactureAirbnb) => {
    setCancelFacture(f);
    setCancelScope('full');
    setCancelSelectedLineIds([]);
    setCancelCommandeId('');
    setCancelMotif('');
  };

  const handleConfirmCancel = async () => {
    if (!cancelFacture) return;
    if (!cancelMotif.trim()) {
      addToast("Le motif d'annulation est obligatoire pour l'audit.", 'warning');
      return;
    }
    if (
      cancelScope === 'partial' &&
      cancelSelectedLineIds.length === 0 &&
      !cancelCommandeId
    ) {
      addToast('Sélectionnez au moins une ligne ou une commande à détacher.', 'warning');
      return;
    }
    setCancelSubmitting(true);
    try {
      await annulerFactureAirbnb(cancelFacture.id, {
        motif: cancelMotif.trim(),
        commande_id: cancelScope === 'partial' && cancelCommandeId ? cancelCommandeId : undefined,
        ligne_ids:
          cancelScope === 'partial' && cancelSelectedLineIds.length > 0
            ? cancelSelectedLineIds
            : undefined,
      });
      addToast(
        cancelScope === 'full'
          ? `Facture ${cancelFacture.numero} annulée (commandes remises en facturable).`
          : `Annulation partielle appliquée sur ${cancelFacture.numero}.`,
        'success'
      );
      setCancelFacture(null);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'annulation."), 'error');
    } finally {
      setCancelSubmitting(false);
    }
  };

  // Levier 2: Geste commercial
  const openGesteModal = (f: FactureAirbnb) => {
    setGesteFacture(f);
    setGesteMontant('');
    setGesteDesignation('Geste commercial');
    setGesteMotif('');
  };

  const handleConfirmGeste = async () => {
    if (!gesteFacture) return;
    const amt = Number(gesteMontant);
    if (!amt || amt <= 0) {
      addToast('Le montant du geste commercial doit être positif.', 'warning');
      return;
    }
    if (!gesteMotif.trim()) {
      addToast('Le motif est obligatoire.', 'warning');
      return;
    }
    setGesteSubmitting(true);
    try {
      await gesteCommercialAirbnb(gesteFacture.id, {
        montant: amt,
        designation: gesteDesignation.trim() || 'Geste commercial',
        motif: gesteMotif.trim(),
      });
      addToast(`Geste commercial de -${formatDh(amt)} appliqué.`, 'success');
      setGesteFacture(null);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'application du geste commercial."), 'error');
    } finally {
      setGesteSubmitting(false);
    }
  };

  // Levier 3: Reduction partielle
  const openReducModal = (f: FactureAirbnb) => {
    setReducFacture(f);
    setReducMontant('');
    setReducCommandeId('');
    setReducDesignation('Réduction partielle');
    setReducMotif('');
  };

  const handleConfirmReduc = async () => {
    if (!reducFacture) return;
    const amt = Number(reducMontant);
    if (!amt || amt <= 0) {
      addToast('Le montant de réduction doit être positif.', 'warning');
      return;
    }
    if (!reducMotif.trim()) {
      addToast('Le motif est obligatoire.', 'warning');
      return;
    }
    setReducSubmitting(true);
    try {
      await reductionPartielleAirbnb(reducFacture.id, {
        montant: amt,
        commande_id: reducCommandeId || undefined,
        designation: reducDesignation.trim() || 'Réduction partielle',
        motif: reducMotif.trim(),
      });
      addToast(`Réduction partielle de -${formatDh(amt)} enregistrée.`, 'success');
      setReducFacture(null);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la réduction partielle.'), 'error');
    } finally {
      setReducSubmitting(false);
    }
  };

  // Lever suspension
  const openSuspendModal = (preselectedClientId?: number) => {
    setSuspendModalOpen(true);
    setSuspendClientId(
      preselectedClientId
        ? String(preselectedClientId)
        : suspendedClients[0]
        ? String(suspendedClients[0].id)
        : ''
    );
    setSuspendMotif('');
    setReactivableCmds([]);
  };

  const handleLeverSuspension = async () => {
    if (!suspendClientId) {
      addToast('Sélectionnez un client suspendu.', 'warning');
      return;
    }
    if (!suspendMotif.trim()) {
      addToast('Le motif de levée de suspension est obligatoire.', 'warning');
      return;
    }
    setSuspendSubmitting(true);
    try {
      const res = await leverSuspensionAirbnb({
        client_id: Number(suspendClientId),
        motif: suspendMotif.trim(),
      });
      const cmds = res.data?.reactivable_commandes || [];
      setReactivableCmds(cmds);
      addToast(
        `Suspension levée.${cmds.length > 0 ? ` ${cmds.length} commande(s) réactivable(s) trouvée(s).` : ''}`,
        'success'
      );
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la levée de suspension.'), 'error');
    } finally {
      setSuspendSubmitting(false);
    }
  };

  const handleReactiverCommande = async (cmdId: string) => {
    setReactivatingCmdId(cmdId);
    try {
      await reactiverCommandeAirbnb(cmdId, {
        motif: suspendMotif.trim() || 'Réactivation suite levée de suspension',
      });
      setReactivableCmds((prev) => prev.filter((c) => c.id !== cmdId));
      addToast('Commande réactivée avec succès.', 'success');
    } catch (err) {
      addToast(extractApiError(err, 'Impossible de réactiver cette commande.'), 'error');
    } finally {
      setReactivatingCmdId(null);
    }
  };

  // Annuler bascule mensuelle (R.C. / Admin)
  const handleAnnulerBascule = async () => {
    if (!basculeClientId) {
      addToast('Veuillez sélectionner un client.', 'warning');
      return;
    }
    if (!basculeMotif.trim()) {
      addToast('Le motif est obligatoire.', 'warning');
      return;
    }
    setBasculeSubmitting(true);
    try {
      await annulerBasculeMensuelle({
        client_id: Number(basculeClientId),
        motif: basculeMotif.trim(),
      });
      addToast('Bascule mensuelle probatoire annulée — client repassé en facturation après chaque passage.', 'success');
      setBasculeOpen(false);
      await loadMainData();
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'annulation de la bascule."), 'error');
    } finally {
      setBasculeSubmitting(false);
    }
  };

  // Helper to extract unique commandes from a FactureAirbnb's lines
  const getFactureCommandOptions = (f: FactureAirbnb) => {
    const map = new Map<string, string>();
    for (const l of f.lignes_airbnb || []) {
      if (l.commande && l.commande_numero) {
        map.set(l.commande, l.commande_numero);
      }
    }
    return Array.from(map.entries()).map(([id, numero]) => ({ id, numero }));
  };

  if (isOpsOrFieldBlocked) {
    return (
      <div className="ab-page fa-page">
        <div className="ab-card" style={{ padding: 28, textAlign: 'center' }}>
          <Lock size={28} color="#b91c1c" style={{ marginBottom: 10 }} />
          <h2 style={{ margin: '0 0 8px' }}>Accès cloisonné — Facturation Airbnb</h2>
          <p style={{ margin: 0, color: '#64748b' }}>
            Conformément au cloisonnement des rôles, la facturation, les paiements et les leviers financiers sont réservés à la Responsable Facturation, au Responsable Commercial, aux Commerciaux (lecture seule) et à l'Administrateur.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ab-page fa-page">
      <div className="ab-header">
        <div>
          <h1 className="ab-title">Facturation Airbnb & Encaissements</h1>
          <p className="ab-subtitle">
            Cycles fin de quinzaine / fin de mois / au passage, encaissements trésorerie, leviers R.F. tracés et suspensions.
          </p>
        </div>
        <div className="fa-topbar-actions">
          {!isRFOrAdmin && !isRCOrAdmin && (
            <span className="fa-badge fa-badge--gold">Lecture seule ({role})</span>
          )}
          {(isRCOrAdmin || isRFOrAdmin) && (
            <button
              type="button"
              className="ab-btn ab-btn--ghost"
              onClick={() => {
                setBasculeOpen(true);
                setBasculeClientId(clients[0] ? String(clients[0].id) : '');
                setBasculeMotif('');
              }}
            >
              <Ban size={14} /> Annuler bascule mensuelle
            </button>
          )}
          {isRFOrAdmin && (
            <>
              {suspendedClients.length > 0 && (
                <button
                  type="button"
                  className="ab-btn ab-btn--sm"
                  style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}
                  onClick={() => openSuspendModal()}
                >
                  <Unlock size={14} /> Lever suspension ({suspendedClients.length})
                </button>
              )}
              <button type="button" className="ab-btn ab-btn--ghost" onClick={openPassageModal}>
                <FileSpreadsheet size={14} /> Générer facture au passage
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                onClick={() => {
                  setCycleOpen(true);
                  setCycleDate(todayIso);
                  setCycleClientId('');
                }}
              >
                <CheckCircle2 size={14} /> Générer factures du cycle
              </button>
            </>
          )}
          <button
            type="button"
            className="ab-btn ab-btn--ghost"
            onClick={loadMainData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualiser
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="fa-kpi-grid">
        <div className="fa-kpi">
          <div className="fa-kpi-label">Factures émises</div>
          <div className="fa-kpi-value">{resume ? resume.nb_factures : 0}</div>
        </div>
        <div className="fa-kpi">
          <div className="fa-kpi-label">Total facturé</div>
          <div className="fa-kpi-value">{formatDh(resume?.total_facture)}</div>
        </div>
        <div className="fa-kpi">
          <div className="fa-kpi-label">Total encaissé</div>
          <div className="fa-kpi-value">{formatDh(resume?.total_paye)}</div>
        </div>
        <div className={`fa-kpi ${(resume?.factures_en_retard || 0) > 0 ? 'fa-kpi--danger' : ''}`}>
          <div className="fa-kpi-label">Factures en retard</div>
          <div className="fa-kpi-value">{resume ? resume.factures_en_retard : 0}</div>
        </div>
        <div className={`fa-kpi ${(resume?.clients_suspendus || 0) > 0 ? 'fa-kpi--danger' : ''}`}>
          <div className="fa-kpi-label">Clients suspendus</div>
          <div className="fa-kpi-value">{resume ? resume.clients_suspendus : 0}</div>
        </div>
      </div>

      {/* Subtabs */}
      <div className="ab-subtabs">
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'factures' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('factures')}
        >
          Factures ({factures.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'calendrier' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('calendrier')}
        >
          <CalendarDays size={14} /> Calendrier Échéances (5 dates)
        </button>
        {canReadAudit && (
          <button
            type="button"
            className={`ab-subtab ${activeTab === 'audit' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('audit')}
          >
            <History size={14} /> Journal d'Audit Facturation ({auditLogs.length})
          </button>
        )}
      </div>

      {/* TAB 1: FACTURES */}
      {activeTab === 'factures' && (
        <>
          <div className="fa-filters">
            <div className="fa-filters-group">
              <select
                className="fa-control"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
              >
                <option value="all">Tous les clients Airbnb</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || `${c.first_name} ${c.last_name}`}
                    {c.trigramme ? ` (${c.trigramme})` : ''}
                  </option>
                ))}
              </select>
              <select
                className="fa-control"
                value={statutFilter}
                onChange={(e) => setStatutFilter(e.target.value)}
              >
                <option value="all">Tous statuts</option>
                <option value="en_attente">En attente</option>
                <option value="partiel">Partiel</option>
                <option value="paye">Payée</option>
                <option value="annule">Annulée</option>
              </select>
              <input
                type="search"
                className="fa-control"
                style={{ minWidth: 230 }}
                placeholder="Rechercher n° facture, client, réf. virement..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <span className="fa-badge fa-badge--teal">
              {filteredFactures.length} facture{filteredFactures.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>N° Facture</th>
                  <th>Client</th>
                  <th>Mode / Prorata</th>
                  <th>Période</th>
                  <th>Total</th>
                  <th>Payé</th>
                  <th>Reste</th>
                  <th>Échéance</th>
                  <th>Virement déclaré</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFactures.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                      {loading ? 'Chargement des factures...' : 'Aucune facture correspondant aux filtres.'}
                    </td>
                  </tr>
                ) : (
                  filteredFactures.map((f) => {
                    const clientObj = clientsById[f.client];
                    const isSuspended = clientObj?.statut_airbnb === 'suspendu';
                    const isOverdue =
                      Boolean(f.date_echeance) &&
                      f.date_echeance! < todayIso &&
                      ['en_attente', 'partiel'].includes(f.statut);
                    return (
                      <tr key={f.id}>
                        <td>
                          <button
                            type="button"
                            className="fa-num-btn"
                            onClick={() => setDetailFacture(f)}
                          >
                            {f.numero}
                          </button>
                          <div className="fa-sub">
                            {(f.commandes_numeros || []).length} cmd(s)
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong>{f.client_name}</strong>
                            {f.client_trigramme && (
                              <span className="fa-badge fa-badge--slate">{f.client_trigramme}</span>
                            )}
                            {isSuspended && (
                              <span className="fa-badge fa-badge--red">SUSPENDU</span>
                            )}
                          </div>
                          {isSuspended && isRFOrAdmin && (
                            <button
                              type="button"
                              className="fa-num-btn"
                              style={{ fontSize: 11, color: '#b91c1c', marginTop: 2 }}
                              onClick={() => openSuspendModal(f.client)}
                            >
                              Lever suspension →
                            </button>
                          )}
                        </td>
                        <td>
                          <div>{MODE_FACTURATION_LABELS[f.mode_facturation] || f.mode_facturation}</div>
                          {f.est_prorata && (
                            <span className="fa-badge fa-badge--gold" style={{ marginTop: 3 }}>
                              Prorata
                            </span>
                          )}
                        </td>
                        <td>
                          {f.periode_debut && f.periode_fin
                            ? `${f.periode_debut} → ${f.periode_fin}`
                            : f.date_emission}
                        </td>
                        <td>
                          <strong>{formatDh(f.montant_total)}</strong>
                        </td>
                        <td>{formatDh(f.montant_paye)}</td>
                        <td>
                          <strong style={{ color: Number(f.reste_a_payer) > 0 ? '#b45309' : '#047857' }}>
                            {formatDh(f.reste_a_payer)}
                          </strong>
                        </td>
                        <td>
                          <span style={{ color: isOverdue ? '#b91c1c' : undefined, fontWeight: isOverdue ? 700 : 500 }}>
                            {f.date_echeance || '—'}
                          </span>
                          {isOverdue && (
                            <div className="fa-sub" style={{ color: '#b91c1c' }}>
                              Échue
                            </div>
                          )}
                        </td>
                        <td>
                          {f.virement_reference ? (
                            <div>
                              <span className="fa-badge fa-badge--teal">{f.virement_reference}</span>
                              {f.virement_justificatif_url && (
                                <div className="fa-sub">
                                  <a
                                    href={resolveAirbnbMediaUrl(f.virement_justificatif_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Justificatif <ExternalLink size={10} />
                                  </a>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`fa-badge ${
                              f.statut === 'paye'
                                ? 'fa-badge--green'
                                : f.statut === 'partiel'
                                ? 'fa-badge--amber'
                                : f.statut === 'annule'
                                ? 'fa-badge--slate'
                                : 'fa-badge--red'
                            }`}
                          >
                            {STATUT_FACTURE_LABELS[f.statut] || f.statut}
                          </span>
                        </td>
                        <td>
                          <div className="fa-actions">
                            <button
                              type="button"
                              className="ab-btn ab-btn--ghost ab-btn--sm"
                              onClick={() => handleDownloadPdf(f)}
                              title="Télécharger facture PDF"
                            >
                              <Download size={12} /> PDF
                            </button>
                            <button
                              type="button"
                              className="ab-btn ab-btn--ghost ab-btn--sm"
                              onClick={() => setDetailFacture(f)}
                            >
                              Détails
                            </button>
                            {isRFOrAdmin && f.statut !== 'annule' && f.statut !== 'paye' && (
                              <button
                                type="button"
                                className="ab-btn ab-btn--primary ab-btn--sm"
                                onClick={() => openPaymentModal(f)}
                              >
                                <CreditCard size={12} /> Paiement
                              </button>
                            )}
                            {isRFOrAdmin && f.statut !== 'annule' && (
                              <>
                                <button
                                  type="button"
                                  className="ab-btn ab-btn--ghost ab-btn--sm"
                                  onClick={() => openGesteModal(f)}
                                  title="Levier 2 : Geste commercial"
                                >
                                  <Gift size={12} /> Geste
                                </button>
                                <button
                                  type="button"
                                  className="ab-btn ab-btn--ghost ab-btn--sm"
                                  onClick={() => openReducModal(f)}
                                  title="Levier 3 : Réduction partielle"
                                >
                                  <Percent size={12} /> Réduc.
                                </button>
                                <button
                                  type="button"
                                  className="ab-btn ab-btn--sm"
                                  style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}
                                  onClick={() => openCancelModal(f)}
                                  title="Levier 1 : Annuler facture ou ligne/commande"
                                >
                                  <AlertOctagon size={12} /> Annuler
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: CALENDRIER ECHEANCES */}
      {activeTab === 'calendrier' && (
        <div className="ab-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ margin: 0 }}>Calendrier des 5 prochaines échéances de facturation</h3>
              <p className="fa-sub" style={{ margin: '4px 0 0' }}>
                Cycles : 26→10 (émis 11, échéance 15), 11→25 (émis 26, échéance 30), Mensuel le 26 (+4j), prorata et probatoire 2 mois.
              </p>
            </div>
            <select
              className="fa-control"
              value={calClientId}
              onChange={(e) => setCalClientId(e.target.value)}
            >
              <option value="">-- Sélectionner un client --</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name || `${c.first_name} ${c.last_name}`} ({c.mode_paiement_airbnb || 'fin_quinzaine'})
                </option>
              ))}
            </select>
          </div>

          {calLoading ? (
            <div style={{ padding: 20, color: '#64748b' }}>Calcul du calendrier...</div>
          ) : calendrier.length === 0 ? (
            <div style={{ padding: 20, color: '#64748b' }}>Sélectionnez un client Airbnb pour afficher ses 5 dates.</div>
          ) : (
            <div className="fa-table-wrap">
              <table className="fa-table">
                <thead>
                  <tr>
                    <th>Cycle</th>
                    <th>Mode</th>
                    <th>Période couverte</th>
                    <th>Date d'émission</th>
                    <th>Date d'échéance (+4j)</th>
                    <th>Particularités</th>
                  </tr>
                </thead>
                <tbody>
                  {calendrier.map((item, idx) => {
                    const raw = item as CalendrierEcheanceItem & {
                      cycle?: number;
                      probatoire?: boolean;
                      note?: string;
                    };
                    const isProba = Boolean(raw.probatoire ?? item.est_probatoire);
                    const modeKey = item.mode || '';
                    return (
                      <tr key={`cal-${idx}`}>
                        <td>
                          <strong>{item.cycle_label || `Cycle ${raw.cycle ?? idx + 1}`}</strong>
                        </td>
                        <td>{MODE_FACTURATION_LABELS[modeKey] || modeKey || '—'}</td>
                        <td>
                          {item.periode_debut} → {item.periode_fin}
                        </td>
                        <td>{item.date_emission}</td>
                        <td>
                          <strong>{item.date_echeance}</strong>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {isProba && <span className="fa-badge fa-badge--gold">Période probatoire</span>}
                            {item.est_prorata && <span className="fa-badge fa-badge--teal">Prorata</span>}
                            {raw.note && <span className="fa-sub">{raw.note}</span>}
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
      )}

      {/* TAB 3: JOURNAL AUDIT FACTURATION */}
      {activeTab === 'audit' && canReadAudit && (
        <div className="fa-table-wrap">
          <table className="fa-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Action</th>
                <th>Entité</th>
                <th>Utilisateur</th>
                <th>Motif</th>
                <th>Avant / Après</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Aucune trace d'audit facturation enregistrée.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTimeFr(log.timestamp)}</td>
                    <td>
                      <span className="fa-badge fa-badge--teal">{log.action}</span>
                    </td>
                    <td>
                      {log.entite} #{log.entite_id}
                    </td>
                    <td>{log.user_name || 'Système'}</td>
                    <td style={{ maxWidth: 260 }}>{log.motif || '—'}</td>
                    <td style={{ fontSize: 11.5, color: '#475569', maxWidth: 280 }}>
                      <div>
                        <strong>Avant:</strong> {JSON.stringify(log.valeur_avant || {})}
                      </div>
                      <div>
                        <strong>Après:</strong> {JSON.stringify(log.valeur_apres || {})}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* DETAIL FACTURE DRAWER */}
      {detailFacture && (
        <div className="fa-drawer-backdrop" onClick={() => setDetailFacture(null)}>
          <div className="fa-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="fa-drawer-head">
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  Facture {detailFacture.numero}
                </h2>
                <div style={{ fontSize: 12.5, opacity: 0.9, marginTop: 4 }}>
                  {detailFacture.client_name} • Total {formatDh(detailFacture.montant_total)} • Reste{' '}
                  {formatDh(detailFacture.reste_a_payer)}
                </div>
              </div>
              <button
                type="button"
                className="ab-btn ab-btn--ghost ab-btn--sm"
                style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}
                onClick={() => setDetailFacture(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="fa-drawer-body">
              {detailFacture.virement_reference && (
                <div className="fa-callout fa-callout--teal">
                  <strong>Virement déclaré par la conciergerie :</strong> Réf.{' '}
                  <code>{detailFacture.virement_reference}</code>
                  {detailFacture.virement_montant_declare
                    ? ` • Montant déclaré : ${formatDh(detailFacture.virement_montant_declare)}`
                    : ''}
                  {detailFacture.virement_declare_le
                    ? ` • Le ${formatDateTimeFr(detailFacture.virement_declare_le)}`
                    : ''}
                  {detailFacture.virement_justificatif_url && (
                    <div style={{ marginTop: 4 }}>
                      <a
                        href={resolveAirbnbMediaUrl(detailFacture.virement_justificatif_url)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ouvrir le justificatif de virement →
                      </a>
                    </div>
                  )}
                </div>
              )}

              {detailFacture.motif_annulation && (
                <div className="fa-callout fa-callout--red">
                  <strong>Motif d'annulation :</strong> {detailFacture.motif_annulation}
                </div>
              )}

              <div>
                <h4 style={{ margin: '0 0 8px' }}>Commandes liées</h4>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(detailFacture.commandes_numeros || []).length === 0 ? (
                    <span className="fa-sub">Aucune commande liée.</span>
                  ) : (
                    (detailFacture.commandes_numeros || []).map((num) => (
                      <span key={num} className="fa-badge fa-badge--teal">
                        {num}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 8px' }}>
                  Lignes de facturation & ajustements R.F. ({detailFacture.lignes_airbnb?.length || 0})
                </h4>
                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Désignation</th>
                        <th>Commande</th>
                        <th>Montant</th>
                        <th>Motif</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detailFacture.lignes_airbnb || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: 14, color: '#64748b' }}>
                            Aucune ligne détaillée enregistrée.
                          </td>
                        </tr>
                      ) : (
                        (detailFacture.lignes_airbnb || []).map((l) => {
                          const isNeg = Number(l.montant) < 0;
                          return (
                            <tr key={l.id}>
                              <td>
                                <span
                                  className={`fa-badge ${
                                    isNeg ? 'fa-badge--red' : 'fa-badge--slate'
                                  }`}
                                >
                                  {l.type_ligne}
                                </span>
                              </td>
                              <td>{l.designation}</td>
                              <td>{l.commande_numero || '—'}</td>
                              <td className={isNeg ? 'fa-neg-amount' : ''}>{formatDh(l.montant)}</td>
                              <td style={{ fontSize: 12 }}>{l.motif || '—'}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 8px' }}>
                  Historique des paiements ({detailFacture.paiements?.length || 0})
                </h4>
                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Mode</th>
                        <th>Montant</th>
                        <th>Référence</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detailFacture.paiements || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: 14, color: '#64748b' }}>
                            Aucun paiement enregistré.
                          </td>
                        </tr>
                      ) : (
                        (detailFacture.paiements || []).map((p) => (
                          <tr key={p.id}>
                            <td>{p.date}</td>
                            <td>{p.mode}</td>
                            <td>
                              <strong>{formatDh(p.montant)}</strong>
                            </td>
                            <td>{p.reference || '—'}</td>
                            <td>{p.notes || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GENERER FACTURES CYCLE MODAL */}
      {cycleOpen && (
        <div className="ab-modal-overlay" onClick={() => setCycleOpen(false)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Générer les factures du cycle</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setCycleOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fa-callout fa-callout--teal">
                Regroupe automatiquement les prestations au statut <strong>facturable</strong> selon la date cible et applique les bascules probatoires (3 mois) si arrivées à échéance.
              </div>
              <div className="ab-field">
                <label className="ab-label">Date de référence du cycle</label>
                <input
                  type="date"
                  className="ab-input"
                  value={cycleDate}
                  onChange={(e) => setCycleDate(e.target.value)}
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Client spécifique (optionnel — laisser vide pour tous)</label>
                <select
                  className="ab-input"
                  value={cycleClientId}
                  onChange={(e) => setCycleClientId(e.target.value)}
                >
                  <option value="">Tous les clients Airbnb éligibles</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || `${c.first_name} ${c.last_name}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setCycleOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={cycleSubmitting}
                onClick={handleGenererCycle}
              >
                {cycleSubmitting ? 'Génération...' : 'Lancer la génération du cycle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GENERER FACTURE AU PASSAGE MODAL */}
      {passageOpen && (
        <div className="ab-modal-overlay" onClick={() => setPassageOpen(false)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Générer une facture au passage</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setPassageOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {passageLoading ? (
                <div style={{ color: '#64748b' }}>Chargement des commandes au statut facturable...</div>
              ) : facturableCmds.length === 0 ? (
                <div className="fa-callout fa-callout--gold">
                  Aucune commande au statut <strong>facturable</strong> disponible pour une facturation au passage.
                </div>
              ) : (
                <div className="ab-field">
                  <label className="ab-label">Commande facturable</label>
                  <select
                    className="ab-input"
                    value={selectedPassageCmdId}
                    onChange={(e) => setSelectedPassageCmdId(e.target.value)}
                  >
                    {facturableCmds.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.numero} — {c.client_name} ({c.bien_code}) • {c.date_prestation} • {c.total_ttc} DH
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setPassageOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={passageSubmitting || !selectedPassageCmdId}
                onClick={handleGenererPassage}
              >
                {passageSubmitting ? 'Génération...' : 'Générer la facture'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ENREGISTRER PAIEMENT MODAL */}
      {payFacture && (
        <div className="ab-modal-overlay" onClick={() => setPayFacture(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Enregistrer un paiement — {payFacture.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setPayFacture(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fa-callout fa-callout--teal">
                Ce paiement crée automatiquement une écriture <strong>EntreeCaisse</strong> en trésorerie et <strong>lève automatiquement la suspension du client</strong> si toutes ses factures échues sont soldées.
              </div>
              <div className="ab-field">
                <label className="ab-label">Montant encaissé (DH) * — Reste dû : {formatDh(payFacture.reste_a_payer)}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="ab-input"
                  value={payMontant}
                  onChange={(e) => setPayMontant(e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="ab-field">
                  <label className="ab-label">Mode de paiement</label>
                  <select
                    className="ab-input"
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                  >
                    <option value="virement">Virement bancaire</option>
                    <option value="carte">Carte bancaire</option>
                    <option value="cheque">Chèque</option>
                    <option value="especes">Espèces</option>
                  </select>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Date de valeur</label>
                  <input
                    type="date"
                    className="ab-input"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="ab-field">
                <label className="ab-label">Référence paiement / virement</label>
                <input
                  type="text"
                  className="ab-input"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ex: VIR-BMCE-2026-0091"
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Notes internes (optionnel)</label>
                <input
                  type="text"
                  className="ab-input"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setPayFacture(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={paySubmitting}
                onClick={handleConfirmPayment}
              >
                {paySubmitting ? 'Enregistrement...' : 'Valider le paiement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVIER 1: ANNULER FACTURE / COMMANDE / LIGNE */}
      {cancelFacture && (
        <div className="ab-modal-overlay" onClick={() => setCancelFacture(null)}>
          <div className="ab-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Levier 1 R.F. : Annulation — {cancelFacture.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setCancelFacture(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fa-toggle-group">
                <button
                  type="button"
                  className={`fa-toggle-btn ${cancelScope === 'full' ? 'is-active' : ''}`}
                  onClick={() => setCancelScope('full')}
                >
                  Facture complète
                </button>
                <button
                  type="button"
                  className={`fa-toggle-btn ${cancelScope === 'partial' ? 'is-active' : ''}`}
                  onClick={() => setCancelScope('partial')}
                >
                  Annulation partielle (ligne / cmd)
                </button>
              </div>

              {cancelScope === 'full' ? (
                <div className="fa-callout fa-callout--gold">
                  La facture complète sera annulée, la créance effacée, et les commandes associées resteront intactes au statut <strong>facturable</strong> pour le prochain cycle.
                </div>
              ) : (
                <>
                  {getFactureCommandOptions(cancelFacture).length > 0 && (
                    <div className="ab-field">
                      <label className="ab-label">Détacher une commande entière (optionnel)</label>
                      <select
                        className="ab-input"
                        value={cancelCommandeId}
                        onChange={(e) => setCancelCommandeId(e.target.value)}
                      >
                        <option value="">-- Sélection par lignes ci-dessous --</option>
                        {getFactureCommandOptions(cancelFacture).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.numero}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="ab-field">
                    <label className="ab-label">Ou sélectionner des lignes précises à retirer :</label>
                    {(cancelFacture.lignes_airbnb || []).length === 0 ? (
                      <div className="fa-sub">Aucune ligne détaillée disponible sur cette facture.</div>
                    ) : (
                      <div className="fa-check-list">
                        {(cancelFacture.lignes_airbnb || []).map((l) => {
                          const checked = cancelSelectedLineIds.includes(l.id);
                          return (
                            <label key={l.id} className="fa-check-item">
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setCancelSelectedLineIds((prev) =>
                                      checked ? prev.filter((id) => id !== l.id) : [...prev, l.id]
                                    )
                                  }
                                />
                                <span>
                                  {l.designation}{' '}
                                  {l.commande_numero ? `(${l.commande_numero})` : ''}
                                </span>
                              </span>
                              <strong>{formatDh(l.montant)}</strong>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="ab-field">
                <label className="ab-label">Motif obligatoire (tracé au journal d'audit) *</label>
                <textarea
                  className="ab-input"
                  rows={3}
                  value={cancelMotif}
                  onChange={(e) => setCancelMotif(e.target.value)}
                  placeholder="Précisez la raison exacte de l'annulation..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setCancelFacture(null)}>
                Fermer
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={cancelSubmitting || !cancelMotif.trim()}
                onClick={handleConfirmCancel}
              >
                {cancelSubmitting ? 'Traitement...' : "Confirmer l'annulation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVIER 2: GESTE COMMERCIAL MODAL */}
      {gesteFacture && (
        <div className="ab-modal-overlay" onClick={() => setGesteFacture(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Levier 2 R.F. : Geste commercial — {gesteFacture.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setGesteFacture(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fa-callout fa-callout--teal">
                Crée une ligne négative visible du client et recalcule immédiatement le total de la facture.
              </div>
              <div className="ab-field">
                <label className="ab-label">Montant à déduire (DH positif) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="ab-input"
                  value={gesteMontant}
                  onChange={(e) => setGesteMontant(e.target.value)}
                  placeholder="Ex: 50"
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Libellé visible sur la facture</label>
                <input
                  type="text"
                  className="ab-input"
                  value={gesteDesignation}
                  onChange={(e) => setGesteDesignation(e.target.value)}
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Motif obligatoire (tracé au journal d'audit) *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={gesteMotif}
                  onChange={(e) => setGesteMotif(e.target.value)}
                  placeholder="Ex: Retard démarrage > 2h accepté commercialement..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setGesteFacture(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={gesteSubmitting || !gesteMotif.trim()}
                onClick={handleConfirmGeste}
              >
                {gesteSubmitting ? 'Application...' : 'Appliquer le geste commercial'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVIER 3: REDUCTION PARTIELLE MODAL */}
      {reducFacture && (
        <div className="ab-modal-overlay" onClick={() => setReducFacture(null)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Levier 3 R.F. : Réduction partielle — {reducFacture.numero}</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setReducFacture(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Montant de réduction (DH positif) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="ab-input"
                  value={reducMontant}
                  onChange={(e) => setReducMontant(e.target.value)}
                  placeholder="Ex: 30"
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Commande concernée (optionnel)</label>
                <select
                  className="ab-input"
                  value={reducCommandeId}
                  onChange={(e) => setReducCommandeId(e.target.value)}
                >
                  <option value="">Facture globale</option>
                  {getFactureCommandOptions(reducFacture).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Désignation de la ligne</label>
                <input
                  type="text"
                  className="ab-input"
                  value={reducDesignation}
                  onChange={(e) => setReducDesignation(e.target.value)}
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Motif obligatoire (audit) *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={reducMotif}
                  onChange={(e) => setReducMotif(e.target.value)}
                  placeholder="Ex: Option vidéo non livrée..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setReducFacture(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={reducSubmitting || !reducMotif.trim()}
                onClick={handleConfirmReduc}
              >
                {reducSubmitting ? 'Enregistrement...' : 'Appliquer la réduction'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVER SUSPENSION CLIENT MODAL */}
      {suspendModalOpen && (
        <div className="ab-modal-overlay" onClick={() => setSuspendModalOpen(false)}>
          <div className="ab-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Lever la suspension d'un client</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setSuspendModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ab-field">
                <label className="ab-label">Client suspendu</label>
                <select
                  className="ab-input"
                  value={suspendClientId}
                  onChange={(e) => setSuspendClientId(e.target.value)}
                >
                  <option value="">-- Sélectionner un client suspendu --</option>
                  {suspendedClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || `${c.first_name} ${c.last_name}`} ({c.trigramme || `#${c.id}`})
                    </option>
                  ))}
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Motif obligatoire (tracé au journal d'audit) *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={suspendMotif}
                  onChange={(e) => setSuspendMotif(e.target.value)}
                  placeholder="Ex: Virement reçu sur relevé bancaire en attente de lettrage..."
                />
              </div>

              {reactivableCmds.length > 0 && (
                <div className="fa-callout fa-callout--teal">
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>
                    Commandes suspendues réactivables ({reactivableCmds.length}) :
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {reactivableCmds.map((c) => (
                      <div
                        key={c.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: '#ffffff',
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid #99f6e4',
                        }}
                      >
                        <span>
                          <strong>{c.numero}</strong> — prévue le {c.date_prestation}
                        </span>
                        <button
                          type="button"
                          className="ab-btn ab-btn--primary ab-btn--sm"
                          disabled={reactivatingCmdId === c.id}
                          onClick={() => handleReactiverCommande(c.id)}
                        >
                          {reactivatingCmdId === c.id ? 'Réactivation...' : 'Réactiver cette commande'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setSuspendModalOpen(false)}>
                Fermer
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={suspendSubmitting || !suspendClientId || !suspendMotif.trim()}
                onClick={handleLeverSuspension}
              >
                <ShieldAlert size={14} /> {suspendSubmitting ? 'Levée en cours...' : 'Lever la suspension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ANNULER BASCULE MENSUELLE MODAL (R.C. / ADMIN) */}
      {basculeOpen && (
        <div className="ab-modal-overlay" onClick={() => setBasculeOpen(false)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Annuler la bascule mensuelle probatoire</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setBasculeOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fa-callout fa-callout--gold">
                Maintient le client en facturation <strong>fin de quinzaine</strong> au lieu du passage automatique en fin de mois après la période probatoire de 3 mois.
              </div>
              <div className="ab-field">
                <label className="ab-label">Client Airbnb</label>
                <select
                  className="ab-input"
                  value={basculeClientId}
                  onChange={(e) => setBasculeClientId(e.target.value)}
                >
                  <option value="">-- Sélectionner un client --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || `${c.first_name} ${c.last_name}`} — {c.mode_paiement_airbnb || 'fin_quinzaine'}
                      {c.probatoire_jusqu_au ? ` (Proba: ${c.probatoire_jusqu_au})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ab-field">
                <label className="ab-label">Motif obligatoire (R.C. / Admin) *</label>
                <textarea
                  className="ab-input"
                  rows={2}
                  value={basculeMotif}
                  onChange={(e) => setBasculeMotif(e.target.value)}
                  placeholder="Ex: Incidents de paiement durant la période probatoire..."
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setBasculeOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={basculeSubmitting || !basculeClientId || !basculeMotif.trim()}
                onClick={handleAnnulerBascule}
              >
                {basculeSubmitting ? 'Enregistrement...' : 'Maintenir en quinzaine'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default FacturationAirbnbView;
