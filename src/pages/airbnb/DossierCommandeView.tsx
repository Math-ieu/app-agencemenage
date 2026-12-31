import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Shirt,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Camera,
  UserPlus,
  Search,
  RefreshCw,
  Download,
  DollarSign,
  ShieldAlert,
  PackageSearch,
  Send,
  Play,
  RotateCcw,
  Ban,
  ArrowRight,
  Lock,
  History,
  X,
  Plus,
  Receipt,
} from 'lucide-react';
import {
  getCommandesAirbnb,
  getCommandeAirbnb,
  confirmerCommandeAirbnb,
  confirmerPropositionIcal,
  rejeterPropositionIcal,
  annulerCommandeAirbnb,
  reactiverCommandeAirbnb,
  forcerPrixCommandeAirbnb,
  remonterTdbCommande,
  demarrerCommandeAirbnb,
  assignerCommandeAirbnb,
  getSuggestionsIntervenantes,
  cloturerCommandeAirbnb,
  validerRemiseEnEtat,
  transmettreRemiseEnEtat,
  accordRemiseEnEtat,
  downloadFicheMissionPdf,
  activerFacturationObservation,
  notifierClientObservation,
  createSignalementCommande,
  validerSignalement,
  transmettreSignalementClient,
  accordClientSignalement,
  arbitrerSignalement,
  cloreSignalement,
  createObjetTrouve,
  mettreEnSecuriteObjetTrouve,
  notifierClientObjetTrouve,
  indiquerInstructionObjetTrouve,
  restituerObjetTrouve,
  getJournalAuditAirbnb,
  getCurrentAirbnbConfig,
  extractResults,
  resolveAirbnbMediaUrl,
} from '../../api/airbnb';
import { getUsers } from '../../api/client';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type {
  CommandeAirbnb,
  FiletLinge,
  ObservationLinge,
  SignalementCommande,
  ObjetTrouve,
  JournalAuditAirbnb,
  SuggestionIntervenante,
  MotifSignalementCommande,
} from '../../types/airbnb';
import type { User } from '../../types';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import './AirbnbCore.css';
import './DossierCommande.css';

type DossierSubtab = 'dossier' | 'linge' | 'incidents' | 'audit';

const STATUT_BADGE_MAP: Record<string, { cls: string; label: string }> = {
  proposition: { cls: 'saisie', label: 'Proposition iCal' },
  brouillon: { cls: 'saisie', label: 'Brouillon' },
  saisie: { cls: 'saisie', label: 'Saisie' },
  confirmee: { cls: 'saisie', label: 'Confirmée' },
  remontee_tdb: { cls: 'assignee', label: 'Remontée TDB' },
  assignee: { cls: 'assignee', label: 'Assignée' },
  en_cours: { cls: 'en_cours', label: 'En cours' },
  suspendue: { cls: 'ecart_linge', label: 'Suspendue (incident)' },
  cloturee: { cls: 'cloturee', label: 'Clôturée' },
  ecart_linge: { cls: 'ecart_linge', label: 'Écart linge' },
  facturable: { cls: 'cloturee', label: 'Facturable' },
  facturee: { cls: 'cloturee', label: 'Facturée' },
  annulee: { cls: 'annulee', label: 'Annulée' },
};

const MOTIF_SIGNALEMENT_LABELS: Record<MotifSignalementCommande, string> = {
  bien_sale: 'Bien anormalement sale (+60 DH/h)',
  objet_oublie: 'Objet oublié par voyageur',
  acces_impossible: 'Accès impossible',
};

function getApiErrorMessage(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: string; error?: string; [k: string]: unknown } };
    message?: string;
  };
  const data = e?.response?.data;
  if (data?.detail && typeof data.detail === 'string') return data.detail;
  if (data?.error && typeof data.error === 'string') return data.error;
  if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    if (firstKey) {
      const val = data[firstKey];
      if (Array.isArray(val) && val.length > 0) return String(val[0]);
      if (typeof val === 'string') return val;
    }
  }
  return e?.message || fallback;
}

export default function DossierCommandeView() {
  const params = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCmdId = searchParams.get('commandeId') || searchParams.get('id') || params.id || '';
  const initialStatusFilter = searchParams.get('statut') || 'all';

  const user = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);
  const role = (user?.role || '').toLowerCase();

  // Role cloisonnement & capabilities (§2.1 / §2.2 / backend permissions)
  const isResponsableLinge = role === 'responsable_linge';
  const isRunner = role === 'runner';
  const canReadPricing = !isResponsableLinge && !isRunner;
  const canReadAddressAndCodes = !isResponsableLinge;
  const canConfirmIcalOrCommande = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canForcerPrix = ['admin', 'moderateur', 'responsable_commercial'].includes(role);
  const canOpsExecute = [
    'admin',
    'moderateur',
    'responsable_operations',
    'charge_operations',
    'operationnel',
  ].includes(role);
  const canAnnuler = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_operations',
    'charge_operations',
  ].includes(role);
  const canDerogerAnnulation = ['admin', 'responsable_commercial'].includes(role);
  const canReactiver = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'responsable_operations',
    'charge_operations',
    'responsable_facturation',
  ].includes(role);
  const canDownloadPdf = !isResponsableLinge && !isRunner;
  const canActiverFacturationLinge = [
    'admin',
    'moderateur',
    'responsable_linge',
    'responsable_facturation',
  ].includes(role);
  const canNotifierClientCommercial = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
  ].includes(role);
  const canReadAudit = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'responsable_facturation',
    'responsable_operations',
  ].includes(role);
  const canSeeFacturation = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'commercial',
    'responsable_facturation',
  ].includes(role);

  const [activeSubtab, setActiveSubtab] = useState<DossierSubtab>('dossier');
  const [commandes, setCommandes] = useState<CommandeAirbnb[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialCmdId);
  const [activeCmd, setActiveCmd] = useState<CommandeAirbnb | null>(null);
  const [auditLogs, setAuditLogs] = useState<JournalAuditAirbnb[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [tarifRemiseHeure, setTarifRemiseHeure] = useState<number>(60);

  useEffect(() => {
    getCurrentAirbnbConfig()
      .then((res) => {
        const val = Number(res.data?.tarif_remise_en_etat_heure);
        if (Number.isFinite(val) && val > 0) setTarifRemiseHeure(val);
      })
      .catch(() => {});
  }, []);

  // List filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);

  // Assign Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionIntervenante[]>([]);
  const [runners, setRunners] = useState<User[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [assignInterv1, setAssignInterv1] = useState<string>('');
  const [assignInterv2, setAssignInterv2] = useState<string>('');
  const [assignRunner, setAssignRunner] = useState<string>('');

  // Cloture 4/4 Photos Modal / Form
  const [cloturePhotos, setCloturePhotos] = useState<string[]>(['', '', '', '']);
  const [clotureNotes, setClotureNotes] = useState('');
  const [isClotureModalOpen, setIsClotureModalOpen] = useState(false);

  // Forcer Prix Modal
  const [isForcerPrixOpen, setIsForcerPrixOpen] = useState(false);
  const [forcePrixMenage, setForcePrixMenage] = useState('');
  const [forceSuppZone, setForceSuppZone] = useState('');
  const [forcePrixMotif, setForcePrixMotif] = useState('');

  // Annuler Commande Modal
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelMotif, setCancelMotif] = useState('');
  const [cancelForcerHorsDelai, setCancelForcerHorsDelai] = useState(false);

  // Signalement Modal
  const [isSignalementModalOpen, setIsSignalementModalOpen] = useState(false);
  const [sigMotif, setSigMotif] = useState<MotifSignalementCommande>('bien_sale');
  const [sigDescription, setSigDescription] = useState('');
  const [sigPhoto1, setSigPhoto1] = useState('');
  const [sigPhoto2, setSigPhoto2] = useState('');

  // Remise en etat / Accord preuve modal
  const [accordTarget, setAccordTarget] = useState<
    | { kind: 'remise'; commandeId: string }
    | { kind: 'signalement'; signalementId: string }
    | null
  >(null);
  const [accordDecision, setAccordDecision] = useState<'accepte' | 'refuse'>('accepte');
  const [accordPreuveText, setAccordPreuveText] = useState('');
  const [accordPreuveUrl, setAccordPreuveUrl] = useState('');
  const [accordHeures, setAccordHeures] = useState('2');

  // Valider remise en etat modal (Ops)
  const [isValiderRemiseOpen, setIsValiderRemiseOpen] = useState(false);
  const [remiseHeures, setRemiseHeures] = useState('2');

  // Arbitrer / Clore signalement modal (Ops)
  const [arbitrageSig, setArbitrageSig] = useState<SignalementCommande | null>(null);
  const [arbitrageDecision, setArbitrageDecision] = useState<
    'reprendre' | 'reprogrammer' | 'annuler' | 'aucune'
  >('reprendre');
  const [arbitrageNote, setArbitrageNote] = useState('');

  // Objet Trouvé Create Modal
  const [isObjetModalOpen, setIsObjetModalOpen] = useState(false);
  const [objDesc, setObjDesc] = useState('');
  const [objLieu, setObjLieu] = useState('');
  const [objPhotoDecouverte, setObjPhotoDecouverte] = useState('');

  // Objet Trouvé Action Modal (sécurité / instruction / restitution)
  const [objetAction, setObjetAction] = useState<
    | { kind: 'securite'; obj: ObjetTrouve }
    | { kind: 'instruction'; obj: ObjetTrouve }
    | { kind: 'restituer'; obj: ObjetTrouve }
    | null
  >(null);
  const [objActionPhoto, setObjActionPhoto] = useState('');
  const [objActionText, setObjActionText] = useState('');

  // Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadCommandesList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await getCommandesAirbnb({ page_size: 100 });
      const list = extractResults<CommandeAirbnb>(res.data);
      setCommandes(list);
      setSelectedId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        if (initialCmdId && list.some((c) => c.id === initialCmdId)) return initialCmdId;
        return list[0]?.id || '';
      });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors du chargement des commandes Airbnb.'), 'error');
    } finally {
      setLoadingList(false);
    }
  }, [addToast, initialCmdId]);

  const loadCommandeDetail = useCallback(
    async (id: string) => {
      if (!id) {
        setActiveCmd(null);
        setAuditLogs([]);
        return;
      }
      setLoadingDetail(true);
      try {
        const [cmdRes, auditRes] = await Promise.all([
          getCommandeAirbnb(id),
          canReadAudit
            ? getJournalAuditAirbnb({ entite_id: id }).catch(() => null)
            : Promise.resolve(null),
        ]);
        const detail = cmdRes.data;
        setActiveCmd(detail);
        if (auditRes?.data) {
          setAuditLogs(extractResults<JournalAuditAirbnb>(auditRes.data));
        } else {
          setAuditLogs([]);
        }
        const existingPhotos = detail.photos_cloture || [];
        const targetCount = Math.max(4, detail.bien_details?.photos_attendues?.length || 4);
        const slots = Array.from({ length: targetCount }, (_, i) => existingPhotos[i] || '');
        setCloturePhotos(slots);
        setClotureNotes(detail.rapport_notes || '');
      } catch (err) {
        addToast(getApiErrorMessage(err, 'Impossible de charger le dossier de commande.'), 'error');
      } finally {
        setLoadingDetail(false);
      }
    },
    [addToast, canReadAudit]
  );

  useEffect(() => {
    loadCommandesList();
  }, [loadCommandesList]);

  useEffect(() => {
    if (selectedId) {
      loadCommandeDetail(selectedId);
    }
  }, [selectedId, loadCommandeDetail]);

  const handleSelectCommande = (id: string) => {
    setSelectedId(id);
    const next = new URLSearchParams(searchParams);
    next.set('commandeId', id);
    setSearchParams(next, { replace: true });
  };

  const refreshActiveDossier = async () => {
    if (!activeCmd) return;
    await Promise.all([loadCommandeDetail(activeCmd.id), loadCommandesList()]);
  };

  const filteredCommandes = useMemo(() => {
    const q = search.toLowerCase().trim();
    return commandes.filter((c) => {
      const matchSearch =
        !q ||
        c.numero.toLowerCase().includes(q) ||
        (c.bien_code && c.bien_code.toLowerCase().includes(q)) ||
        (c.bien_nom && c.bien_nom.toLowerCase().includes(q)) ||
        (c.client_name && c.client_name.toLowerCase().includes(q));
      const matchStatus = statusFilter === 'all' || c.statut === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [commandes, search, statusFilter]);

  const runSimpleAction = async (
    fn: () => Promise<unknown>,
    successMsg: string,
    fallbackErr: string
  ) => {
    setActionBusy(true);
    try {
      await fn();
      addToast(successMsg, 'success');
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, fallbackErr), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeCmd) return;
    setActionBusy(true);
    try {
      const res = await downloadFicheMissionPdf(activeCmd.id);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `fiche-mission-${activeCmd.numero}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast(`Fiche mission ${activeCmd.numero} téléchargée.`, 'success');
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors du téléchargement du PDF.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenAssignModal = async () => {
    if (!activeCmd) return;
    setIsAssignModalOpen(true);
    setAssignInterv1(activeCmd.intervenante ? String(activeCmd.intervenante) : '');
    setAssignInterv2(activeCmd.intervenante_2 ? String(activeCmd.intervenante_2) : '');
    setAssignRunner(activeCmd.runner ? String(activeCmd.runner) : '');
    setLoadingSuggestions(true);
    try {
      const [sugRes, runnersRes] = await Promise.all([
        getSuggestionsIntervenantes({ commande_id: activeCmd.id }),
        getUsers({ role: 'runner' }).catch(() => ({ data: [] })),
      ]);
      const sugs = sugRes.data?.suggestions || extractResults<SuggestionIntervenante>(sugRes.data);
      setSuggestions(sugs);
      const runList = extractResults<User>(runnersRes.data);
      setRunners(runList.filter((u) => (u.role || '').toLowerCase() === 'runner'));
    } catch (err) {
      addToast(
        getApiErrorMessage(err, 'Impossible de charger les suggestions d’intervenantes.'),
        'error'
      );
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const isVilla = activeCmd?.bien_details?.typologie === 'villa_riad';

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd) return;
    if (!assignInterv1) {
      addToast('Veuillez sélectionner une intervenante principale.', 'error');
      return;
    }
    if (isVilla && !assignInterv2) {
      addToast('Villa / Riad : une 2e intervenante est obligatoire.', 'error');
      return;
    }
    if (isVilla && assignInterv1 === assignInterv2) {
      addToast('Veuillez choisir deux intervenantes distinctes pour une Villa / Riad.', 'error');
      return;
    }

    setActionBusy(true);
    try {
      await assignerCommandeAirbnb(activeCmd.id, {
        intervenante_id: Number(assignInterv1),
        intervenante_2_id: isVilla && assignInterv2 ? Number(assignInterv2) : null,
        runner_id: assignRunner ? Number(assignRunner) : null,
      });
      addToast('Équipe assignée avec succès.', 'success');
      setIsAssignModalOpen(false);
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de l’assignation de l’équipe.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const uploadedClotureCount = cloturePhotos.filter((p) => p.trim().length > 0).length;

  const handleClotureSubmit = async () => {
    if (!activeCmd) return;
    const validPhotos = cloturePhotos.filter((p) => p.trim().length > 0);
    if (validPhotos.length < 4) {
      addToast('Les 4 photos de clôture obligatoires doivent être fournies.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await cloturerCommandeAirbnb(activeCmd.id, {
        photos: validPhotos,
        rapport_notes: clotureNotes.trim(),
      });
      addToast(`Commande ${activeCmd.numero} clôturée.`, 'success');
      setIsClotureModalOpen(false);
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la clôture de la mission.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleForcerPrixSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd) return;
    if (!forcePrixMenage || !forcePrixMotif.trim()) {
      addToast('Le prix ménage et le motif écrit sont obligatoires.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      const payload: { prix_menage: number; supplement_zone?: number | null; motif: string } = {
        prix_menage: Number(forcePrixMenage),
        motif: forcePrixMotif.trim(),
      };
      if (forceSuppZone !== '') {
        payload.supplement_zone = Number(forceSuppZone);
      }
      await forcerPrixCommandeAirbnb(activeCmd.id, payload);
      addToast('Prix forcé avec succès et consigné au journal d’audit.', 'success');
      setIsForcerPrixOpen(false);
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors du forçage du prix.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAnnulerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd || !cancelMotif.trim()) {
      addToast('Veuillez saisir un motif d’annulation.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await annulerCommandeAirbnb(activeCmd.id, {
        motif: cancelMotif.trim(),
        forcer_hors_delai: canDerogerAnnulation ? cancelForcerHorsDelai : false,
      });
      addToast(`Commande ${activeCmd.numero} annulée.`, 'info');
      setIsCancelOpen(false);
      setCancelMotif('');
      setCancelForcerHorsDelai(false);
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible d’annuler cette commande.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateSignalement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd || !sigDescription.trim()) {
      addToast('Veuillez décrire le signalement.', 'error');
      return;
    }
    const photos = [sigPhoto1, sigPhoto2].filter((u) => u.trim().length > 0);
    setActionBusy(true);
    try {
      await createSignalementCommande({
        commande: activeCmd.id,
        motif: sigMotif,
        description: sigDescription.trim(),
        photos,
      });
      addToast('Signalement enregistré et horodaté.', 'success');
      setIsSignalementModalOpen(false);
      setSigDescription('');
      setSigPhoto1('');
      setSigPhoto2('');
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la création du signalement.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitValiderRemise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd) return;
    const heuresVal = Number(remiseHeures) || 1;
    setActionBusy(true);
    try {
      await validerRemiseEnEtat(activeCmd.id, {
        heures: heuresVal,
        montant: heuresVal * tarifRemiseHeure,
      });
      addToast(`Remise en état validée par les opérations (${tarifRemiseHeure} DH/h).`, 'success');
      setIsValiderRemiseOpen(false);
      await refreshActiveDossier();
    } catch (err) {
      addToast(
        getApiErrorMessage(err, 'Erreur lors de la validation de la remise en état.'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitAccordClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accordTarget) return;
    const preuve = accordPreuveUrl.trim() || accordPreuveText.trim();
    if (accordDecision === 'accepte' && !preuve) {
      addToast('Une preuve écrite (texte ou capture WhatsApp/email) est obligatoire pour un accord.', 'error');
      return;
    }
    const heuresNum = Number(accordHeures) || 1;
    setActionBusy(true);
    try {
      if (accordTarget.kind === 'remise') {
        await accordRemiseEnEtat(accordTarget.commandeId, {
          decision: accordDecision === 'accepte' ? 'accepte' : 'refusee',
          accord_preuve: preuve,
          montant: accordDecision === 'accepte' ? heuresNum * tarifRemiseHeure : 0,
        });
        addToast(
          accordDecision === 'accepte'
            ? 'Accord écrit enregistré : supplément remise en état ajouté.'
            : 'Refus client enregistré : intervention sans supplément.',
          'success'
        );
      } else {
        await accordClientSignalement(accordTarget.signalementId, {
          accord_client: accordDecision,
          accord_preuve: preuve,
          montant: accordDecision === 'accepte' ? heuresNum * tarifRemiseHeure : 0,
        });
        addToast('Réponse client enregistrée sur le signalement.', 'success');
      }
      setAccordTarget(null);
      setAccordPreuveText('');
      setAccordPreuveUrl('');
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible d’enregistrer l’accord client.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitArbitrage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arbitrageSig) return;
    setActionBusy(true);
    try {
      const decisionCmd = arbitrageDecision === 'aucune' ? undefined : arbitrageDecision;
      if (arbitrageSig.statut === 'ouvert' || arbitrageSig.statut === 'validee_ops') {
        await arbitrerSignalement(arbitrageSig.id, {
          commentaire: arbitrageNote.trim(),
          decision_commande: decisionCmd,
        });
      }
      await cloreSignalement(arbitrageSig.id, {
        decision_commande: decisionCmd,
      });
      addToast('Signalement arbitré et clos.', 'success');
      setArbitrageSig(null);
      setArbitrageNote('');
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de l’arbitrage du signalement.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateObjetTrouve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCmd || !objDesc.trim()) {
      addToast('Description de l’objet oublié requise.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      await createObjetTrouve({
        commande: activeCmd.id,
        bien: activeCmd.bien,
        description: objDesc.trim(),
        piece: objLieu.trim(),
        photo_url: objPhotoDecouverte || undefined,
      });
      addToast('Objet trouvé enregistré au registre.', 'success');
      setIsObjetModalOpen(false);
      setObjDesc('');
      setObjLieu('');
      setObjPhotoDecouverte('');
      await refreshActiveDossier();
    } catch (err) {
      addToast(
        getApiErrorMessage(err, 'Erreur lors de la déclaration de l’objet trouvé.'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitObjetAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!objetAction) return;
    setActionBusy(true);
    try {
      if (objetAction.kind === 'securite') {
        if (!objActionPhoto.trim()) {
          addToast('Photo de mise en sécurité obligatoire.', 'error');
          setActionBusy(false);
          return;
        }
        await mettreEnSecuriteObjetTrouve(objetAction.obj.id, {
          photo_mise_en_securite: objActionPhoto.trim(),
        });
        addToast('Objet mis en sécurité au bureau avec photo.', 'success');
      } else if (objetAction.kind === 'instruction') {
        if (!objActionText.trim()) {
          addToast('Veuillez saisir l’instruction du client.', 'error');
          setActionBusy(false);
          return;
        }
        await indiquerInstructionObjetTrouve(objetAction.obj.id, {
          instruction_client: objActionText.trim(),
        });
        addToast('Instruction client enregistrée.', 'success');
      } else {
        if (!objActionText.trim()) {
          addToast('Veuillez préciser à qui l’objet a été remis.', 'error');
          setActionBusy(false);
          return;
        }
        await restituerObjetTrouve(objetAction.obj.id, { remis_a: objActionText.trim() });
        addToast('Objet restitué et dossier clos.', 'success');
      }
      setObjetAction(null);
      setObjActionPhoto('');
      setObjActionText('');
      await refreshActiveDossier();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la mise à jour de l’objet trouvé.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const renderLimitingArticle = (filet: FiletLinge) => {
    if (filet.details_articles?.article_limitant) {
      return filet.details_articles.article_limitant;
    }
    const counts = filet.comptage_laverie && Object.keys(filet.comptage_laverie).length > 0
      ? filet.comptage_laverie
      : filet.comptage_runner;
    if (!counts) return null;

    const req: Record<string, { label: string; perSet: number; aliases: string[] }> = {
      housses: { label: 'Housse de couette', perSet: 1, aliases: ['housses', 'housses_couette', 'housse_couette'] },
      draps: { label: 'Drap plat', perSet: 1, aliases: ['draps', 'draps_plats', 'drap_plat'] },
      taies: { label: "Taie d'oreiller", perSet: 2, aliases: ['taies', 'taies_oreiller'] },
      grandes_serviettes: { label: 'Grande serviette', perSet: 2, aliases: ['grandes_serviettes', 'serviettes_grandes'] },
      petites_serviettes: { label: 'Petite serviette', perSet: 2, aliases: ['petites_serviettes', 'serviettes_petites'] },
    };
    let minRatio = Infinity;
    let limitingLabel = '';
    Object.values(req).forEach((info) => {
      const qty = info.aliases.reduce((acc, alias) => acc + (counts[alias] || 0), 0);
      const ratio = Math.floor(qty / info.perSet);
      if (ratio < minRatio) {
        minRatio = ratio;
        limitingLabel = `${info.label} (${qty}/${info.perSet})`;
      }
    });
    return limitingLabel || null;
  };

  const filetsRamasses = activeCmd?.filets_ramasses || [];
  const filetsDeposes = activeCmd?.filets_deposes || [];
  const signalements = activeCmd?.signalements || [];
  const objetsTrouves = activeCmd?.objets_trouves || [];

  const statusInfo = activeCmd
    ? STATUT_BADGE_MAP[activeCmd.statut] || { cls: 'saisie', label: activeCmd.statut }
    : null;

  const photoLabels =
    activeCmd?.bien_details?.photos_attendues && activeCmd.bien_details.photos_attendues.length >= 4
      ? activeCmd.bien_details.photos_attendues
      : ['Salon', 'Cuisine', 'Salle de bain', 'Chambre principale'];

  return (
    <div className="dc-container">
      {/* Toolbar: Search, Status Filter & Commande Selector */}
      <div className="dc-toolbar">
        <div className="dc-toolbar-left" style={{ flex: 1 }}>
          <div className="dc-search-wrapper" style={{ minWidth: 220 }}>
            <Search size={15} className="dc-search-icon" />
            <input
              type="text"
              className="dc-search-input"
              placeholder="N°, code bien (GBE001), client..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="dc-filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Tous statuts</option>
            {Object.entries(STATUT_BADGE_MAP).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            className="dc-filter-select"
            style={{ minWidth: 280, fontWeight: 700 }}
            value={activeCmd?.id || selectedId}
            onChange={(e) => handleSelectCommande(e.target.value)}
            disabled={loadingList || filteredCommandes.length === 0}
          >
            {filteredCommandes.length === 0 ? (
              <option value="">Aucune commande trouvée</option>
            ) : (
              filteredCommandes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} · {c.bien_code || 'Bien'} · {c.date_prestation} ({c.statut})
                </option>
              ))
            )}
          </select>
        </div>

        <button
          className="dc-btn"
          onClick={() => refreshActiveDossier()}
          disabled={loadingDetail || loadingList}
          title="Actualiser"
        >
          <RefreshCw size={15} className={loadingDetail ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      {/* Subtabs */}
      <nav className="dc-subtabs-nav" aria-label="Onglets du dossier commande">
        <button
          className={`dc-subtab-btn ${activeSubtab === 'dossier' ? 'active' : ''}`}
          onClick={() => setActiveSubtab('dossier')}
        >
          <FileText size={15} />
          Dossier 360°
        </button>
        <button
          className={`dc-subtab-btn ${activeSubtab === 'linge' ? 'active' : ''}`}
          onClick={() => setActiveSubtab('linge')}
        >
          <Shirt size={15} />
          Chaîne du Linge ({filetsRamasses.length + filetsDeposes.length})
        </button>
        <button
          className={`dc-subtab-btn ${activeSubtab === 'incidents' ? 'active' : ''}`}
          onClick={() => setActiveSubtab('incidents')}
        >
          <ShieldAlert size={15} />
          Signalements, Remise en état &amp; Objets ({signalements.length + objetsTrouves.length})
        </button>
        {canReadAudit && (
          <button
            className={`dc-subtab-btn ${activeSubtab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('audit')}
          >
            <History size={15} />
            Journal d’Audit ({auditLogs.length})
          </button>
        )}
      </nav>

      {!activeCmd ? (
        <div className="dc-info-card" style={{ textAlign: 'center', padding: '3rem' }}>
          {loadingList
            ? 'Chargement des dossiers de commande...'
            : 'Sélectionnez une commande dans la liste ci-dessus ou créez une nouvelle commande.'}
        </div>
      ) : (
        <>
          {/* Header Banner & Action Bar */}
          <div className="dc-action-bar">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
                marginRight: 'auto',
              }}
            >
              <span className="cb-code-badge">{activeCmd.numero}</span>
              <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>
                {activeCmd.bien_code} — {activeCmd.bien_nom}
              </strong>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                {activeCmd.date_prestation} à {activeCmd.heure_prestation?.slice(0, 5)}
              </span>
              {statusInfo && (
                <span className={`dc-status-badge ${statusInfo.cls}`}>{statusInfo.label}</span>
              )}
              {isVilla && <span className="cb-pill amber">Villa / Riad (2 intervenantes)</span>}
            </div>

            {activeCmd.statut === 'proposition' && canConfirmIcalOrCommande && (
              <>
                <button
                  className="dc-btn primary"
                  disabled={actionBusy}
                  onClick={() =>
                    runSimpleAction(
                      () => confirmerPropositionIcal(activeCmd.id),
                      'Proposition iCal confirmée.',
                      'Impossible de confirmer la proposition iCal.'
                    )
                  }
                >
                  <CheckCircle2 size={15} /> Confirmer proposition iCal
                </button>
                <button
                  className="dc-btn danger"
                  disabled={actionBusy}
                  onClick={() =>
                    runSimpleAction(
                      () => rejeterPropositionIcal(activeCmd.id),
                      'Proposition iCal rejetée.',
                      'Erreur lors du rejet de la proposition.'
                    )
                  }
                >
                  <XCircle size={15} /> Rejeter
                </button>
              </>
            )}

            {activeCmd.statut === 'brouillon' && canConfirmIcalOrCommande && (
              <button
                className="dc-btn primary"
                disabled={actionBusy}
                onClick={() =>
                  runSimpleAction(
                    () => confirmerCommandeAirbnb(activeCmd.id),
                    'Commande confirmée.',
                    'Impossible de confirmer la commande.'
                  )
                }
              >
                <CheckCircle2 size={15} /> Confirmer commande
              </button>
            )}

            {(activeCmd.statut === 'confirmee' || activeCmd.statut === 'saisie') && canOpsExecute && (
              <button
                className="dc-btn teal"
                disabled={actionBusy}
                onClick={() =>
                  runSimpleAction(
                    () => remonterTdbCommande(activeCmd.id),
                    'Commande remontée au tableau de bord opérationnel.',
                    'Impossible de remonter au TDB.'
                  )
                }
              >
                <ArrowRight size={15} /> Remonter au TDB
              </button>
            )}

            {['confirmee', 'saisie', 'remontee_tdb', 'assignee'].includes(activeCmd.statut) &&
              canOpsExecute && (
                <button
                  className="dc-btn primary"
                  disabled={actionBusy}
                  onClick={handleOpenAssignModal}
                >
                  <UserPlus size={15} /> Affecter équipe
                </button>
              )}

            {activeCmd.statut === 'assignee' && canOpsExecute && (
              <button
                className="dc-btn teal"
                disabled={actionBusy}
                onClick={() =>
                  runSimpleAction(
                    () => demarrerCommandeAirbnb(activeCmd.id),
                    'Intervention démarrée.',
                    'Erreur lors du démarrage.'
                  )
                }
              >
                <Play size={15} /> Démarrer
              </button>
            )}

            {['assignee', 'en_cours'].includes(activeCmd.statut) && canOpsExecute && (
              <button
                className="dc-btn primary"
                disabled={actionBusy}
                onClick={() => setIsClotureModalOpen(true)}
              >
                <Camera size={15} /> Clôturer (4/4 photos)
              </button>
            )}

            {activeCmd.statut === 'annulee' &&
              activeCmd.reactivable_apres_suspension &&
              canReactiver && (
                <button
                  className="dc-btn primary"
                  disabled={actionBusy}
                  onClick={() =>
                    runSimpleAction(
                      () => reactiverCommandeAirbnb(activeCmd.id),
                      'Commande réactivée après levée de suspension.',
                      'Impossible de réactiver cette commande.'
                    )
                  }
                >
                  <RotateCcw size={15} /> Réactiver commande
                </button>
              )}

            {!['cloturee', 'facturable', 'facturee', 'annulee'].includes(activeCmd.statut) &&
              canAnnuler && (
                <button
                  className="dc-btn danger"
                  disabled={actionBusy}
                  onClick={() => setIsCancelOpen(true)}
                >
                  <Ban size={15} /> Annuler
                </button>
              )}

            {canDownloadPdf && (
              <button className="dc-btn" disabled={actionBusy} onClick={handleDownloadPdf}>
                <Download size={15} /> Fiche Mission PDF
              </button>
            )}

            {canForcerPrix && (
              <button
                className="dc-btn amber"
                disabled={actionBusy}
                onClick={() => {
                  setForcePrixMenage(String(activeCmd.prix_menage ?? ''));
                  setForceSuppZone(String(activeCmd.supplement_zone ?? '0'));
                  setForcePrixMotif('');
                  setIsForcerPrixOpen(true);
                }}
              >
                <DollarSign size={15} /> Forcer Prix
              </button>
            )}
          </div>

          {activeCmd.statut === 'suspendue' && (
            <div className="dc-alert-strip danger">
              <AlertTriangle size={18} />
              <div>
                <strong>Commande suspendue suite à un incident / signalement :</strong> Arbitrez le
                signalement dans l’onglet dédié pour reprendre, reprogrammer ou annuler la mission.
              </div>
            </div>
          )}

          {/* ==================== SUBTAB 1: DOSSIER 360° ==================== */}
          {activeSubtab === 'dossier' && (
            <div className="dc-dossier-layout">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* 6 Blocs Workflow Timeline */}
                <div className="dc-dossier-card">
                  <div className="dc-dossier-header">
                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800 }}>
                      Cycle de vie en 6 blocs (Données temps réel)
                    </h3>
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Source :{' '}
                      {activeCmd.source === 'ical_auto'
                        ? 'Calendrier iCal'
                        : activeCmd.source === 'portail_client'
                        ? 'Portail Conciergerie'
                        : 'Saisie manuelle'}
                    </span>
                  </div>
                  <div className="dc-dossier-body">
                    {/* Bloc 1 */}
                    <div className="dc-bloc-item done">
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">1. Création &amp; Tarification</span>
                        <span className="dc-bloc-actor">
                          {activeCmd.client_name || 'Commercial / Conciergerie'}
                        </span>
                      </div>
                      <div className="dc-bloc-desc">
                        Créée le {new Date(activeCmd.created_at).toLocaleString('fr-FR')} &middot; Nature
                        linge : <strong>{activeCmd.nature_linge}</strong>
                        {activeCmd.consigne_ponctuelle && (
                          <div style={{ marginTop: 4, color: '#00473E' }}>
                            Consigne ponctuelle : « {activeCmd.consigne_ponctuelle} »
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bloc 2 */}
                    <div
                      className={`dc-bloc-item ${
                        filetsDeposes.length > 0
                          ? 'done'
                          : activeCmd.nature_linge === 'sans_linge' ||
                            activeCmd.nature_linge === 'ramassage_seul'
                          ? 'pending'
                          : 'current'
                      }`}
                    >
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">2. Dépôt du filet propre</span>
                        <span className="dc-bloc-actor">
                          {activeCmd.runner_name || 'Runner non assigné'}
                        </span>
                      </div>
                      <div className="dc-bloc-desc">
                        {activeCmd.nature_linge === 'sans_linge' ||
                        activeCmd.nature_linge === 'ramassage_seul'
                          ? 'Aucun dépôt de filet prévu sur ce passage.'
                          : filetsDeposes.length > 0
                          ? `${filetsDeposes.length} filet(s) propre(s) associé(s) au dépôt.`
                          : 'En attente de préparation / dépôt par le runner.'}
                      </div>
                    </div>

                    {/* Bloc 3 */}
                    <div
                      className={`dc-bloc-item ${
                        filetsRamasses.length > 0
                          ? 'done'
                          : activeCmd.nature_linge === 'sans_linge' ||
                            activeCmd.nature_linge === 'depot_seul'
                          ? 'pending'
                          : 'current'
                      }`}
                    >
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">3. Comptage linge sale au ramassage</span>
                        <span className="dc-bloc-actor">{activeCmd.runner_name || 'Runner'}</span>
                      </div>
                      <div className="dc-bloc-desc">
                        {activeCmd.nature_linge === 'sans_linge' ||
                        activeCmd.nature_linge === 'depot_seul'
                          ? 'Aucun ramassage prévu sur cette commande.'
                          : filetsRamasses.length > 0
                          ? `${filetsRamasses.length} filet(s) ramassé(s) — ${filetsRamasses.reduce(
                              (acc, f) => acc + (f.total_pieces || 0),
                              0
                            )} pièce(s) comptée(s).`
                          : 'Comptage terrain non encore saisi.'}
                      </div>
                    </div>

                    {/* Bloc 4 */}
                    <div
                      className={`dc-bloc-item ${
                        filetsRamasses.some((f) => f.est_fige)
                          ? 'done'
                          : filetsRamasses.length > 0
                          ? 'current'
                          : 'pending'
                      }`}
                    >
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">
                          4. Recomptage laverie &amp; Montant linge figé
                        </span>
                        <span className="dc-bloc-actor">Responsable Linge</span>
                      </div>
                      <div className="dc-bloc-desc">
                        {filetsRamasses.length === 0
                          ? 'En attente de réception en laverie.'
                          : filetsRamasses.every((f) => f.est_fige)
                          ? `Recomptage validé et montant figé (${activeCmd.montant_linge ?? 0} DH).`
                          : 'Recomptage laverie en cours / écart éventuel à arbitrer.'}
                      </div>
                    </div>

                    {/* Bloc 5 */}
                    <div
                      className={`dc-bloc-item ${
                        (activeCmd.photos_cloture?.length || 0) >= 4
                          ? 'done'
                          : activeCmd.intervenante_name
                          ? 'current'
                          : 'pending'
                      }`}
                    >
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">5. Assignation &amp; Exécution sur place</span>
                        <span className="dc-bloc-actor">
                          {activeCmd.intervenante_name || 'À assigner'}
                        </span>
                      </div>
                      <div className="dc-bloc-desc">
                        Photos de clôture : {activeCmd.photos_cloture?.length || 0} / 4 reçues.
                      </div>
                    </div>

                    {/* Bloc 6 */}
                    <div
                      className={`dc-bloc-item ${
                        activeCmd.est_facturable || activeCmd.statut === 'facturee'
                          ? 'done'
                          : 'pending'
                      }`}
                    >
                      <div className="dc-bloc-head">
                        <span className="dc-bloc-title">6. Clôture &amp; Facturation</span>
                        <span className="dc-bloc-actor">Système &amp; Resp. Facturation</span>
                      </div>
                      <div className="dc-bloc-desc">
                        {activeCmd.statut === 'facturee'
                          ? 'Commande facturée.'
                          : activeCmd.est_facturable
                          ? 'Toutes les conditions sont réunies : commande facturable.'
                          : 'En attente des conditions de clôture (photos, linge, signalements).'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Équipe Assignée */}
                <div className="dc-info-card">
                  <div className="dc-info-card-title">
                    <UserPlus size={17} color="#00473E" />
                    <span>Affectation Équipe</span>
                    {canOpsExecute && (
                      <button
                        className="dc-btn sm primary"
                        style={{ marginLeft: 'auto' }}
                        onClick={handleOpenAssignModal}
                      >
                        Modifier / Assigner
                      </button>
                    )}
                  </div>

                  {isVilla && (!activeCmd.intervenante || !activeCmd.intervenante_2) && (
                    <div className="dc-alert-strip warn">
                      <AlertTriangle size={16} />
                      <span>
                        <strong>Villa / Riad :</strong> 2 intervenantes sont obligatoires.
                        L’affectation est incomplète tant que les deux intervenantes ne sont pas
                        renseignées.
                      </span>
                    </div>
                  )}

                  <div className="dc-section-grid">
                    <div>
                      <div className="dc-field-label">Intervenante 1</div>
                      <strong style={{ color: '#0f172a' }}>
                        {activeCmd.intervenante_name || 'Non assignée'}
                      </strong>
                    </div>
                    {isVilla && (
                      <div>
                        <div className="dc-field-label">Intervenante 2 (Villa / Riad)</div>
                        <strong style={{ color: '#0f172a' }}>
                          {activeCmd.intervenante_2_name || 'Non assignée'}
                        </strong>
                      </div>
                    )}
                    <div>
                      <div className="dc-field-label">Runner Linge</div>
                      <strong style={{ color: '#0f172a' }}>
                        {activeCmd.runner_name || 'Non assigné'}
                      </strong>
                    </div>
                  </div>

                  {canReadAddressAndCodes && activeCmd.bien_details && (
                    <div
                      style={{
                        fontSize: '0.83rem',
                        color: '#475569',
                        borderTop: '1px solid #f1f5f9',
                        paddingTop: '0.65rem',
                      }}
                    >
                      <strong>Adresse :</strong> {activeCmd.bien_details.adresse} (
                      {activeCmd.bien_details.quartier}, {activeCmd.bien_details.ville}) &middot;{' '}
                      <strong>Accès ({activeCmd.bien_details.acces_type}) :</strong>{' '}
                      {activeCmd.bien_details.acces_detail || '—'}
                    </div>
                  )}
                </div>

                {/* Photos de clôture (4/4 obligatoires) */}
                <div className="dc-info-card">
                  <div className="dc-info-card-title">
                    <Camera size={17} color="#00473E" />
                    <span>Photos de Clôture ({uploadedClotureCount} / 4 obligatoires)</span>
                  </div>

                  <div className="dc-photos-grid">
                    {cloturePhotos.map((url, idx) => (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {url ? (
                          <div>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: 4 }}>
                              {photoLabels[idx] || `Photo ${idx + 1}`}
                            </div>
                            <img
                              src={url}
                              alt={`Clôture ${idx + 1}`}
                              style={{
                                width: '100%',
                                height: 120,
                                objectFit: 'cover',
                                borderRadius: 8,
                                border: '1px solid #cbd5e1',
                                cursor: 'pointer',
                              }}
                              onClick={() => setLightboxUrl(url)}
                            />
                            {canOpsExecute &&
                              !['cloturee', 'facturable', 'facturee'].includes(activeCmd.statut) && (
                                <button
                                  type="button"
                                  className="dc-btn sm danger"
                                  style={{ marginTop: 4 }}
                                  onClick={() =>
                                    setCloturePhotos((prev) =>
                                      prev.map((p, i) => (i === idx ? '' : p))
                                    )
                                  }
                                >
                                  Retirer
                                </button>
                              )}
                          </div>
                        ) : canOpsExecute &&
                          !['cloturee', 'facturable', 'facturee'].includes(activeCmd.statut) ? (
                          <AirbnbPhotoUploader
                            label={photoLabels[idx] || `Photo ${idx + 1}`}
                            category="cloture"
                            value={url}
                            onChange={(val) =>
                              setCloturePhotos((prev) => prev.map((p, i) => (i === idx ? val : p)))
                            }
                            compact
                          />
                        ) : (
                          <div
                            style={{
                              height: 90,
                              borderRadius: 8,
                              border: '1px dashed #cbd5e1',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.78rem',
                              color: '#94a3b8',
                            }}
                          >
                            {photoLabels[idx] || `Photo ${idx + 1}`} manquante
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {canOpsExecute &&
                    !['cloturee', 'facturable', 'facturee', 'annulee'].includes(activeCmd.statut) && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.65rem',
                          marginTop: '0.5rem',
                        }}
                      >
                        <div>
                          <label className="dc-field-label">Notes de clôture</label>
                          <textarea
                            rows={2}
                            className="dc-textarea"
                            value={clotureNotes}
                            onChange={(e) => setClotureNotes(e.target.value)}
                            placeholder="Observations de fin d'intervention..."
                          />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="dc-btn primary"
                            disabled={uploadedClotureCount < 4 || actionBusy}
                            onClick={handleClotureSubmit}
                          >
                            <CheckCircle2 size={16} />
                            Clôturer la mission ({uploadedClotureCount}/4)
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              </div>

              {/* Right sidebar: Pricing, Facturation & Blockers */}
              <div className="dc-sidebar-col">
                {canReadPricing ? (
                  <div className="dc-price-card">
                    <div className="dc-price-card-title">
                      <DollarSign size={17} color="#34d399" />
                      <span>Décompte Financier</span>
                    </div>

                    <div className="dc-price-row">
                      <span>Ménage ({activeCmd.bien_details?.typologie || 'bien'})</span>
                      <strong>{activeCmd.prix_menage ?? 0} DH</strong>
                    </div>
                    <div className="dc-price-row">
                      <span>Supplément zone</span>
                      <strong>{activeCmd.supplement_zone ?? 0} DH</strong>
                    </div>
                    <div className="dc-price-row">
                      <span>
                        Options (
                        {activeCmd.options && activeCmd.options.length > 0
                          ? activeCmd.options.map((o) => o.label || o.code).join(', ')
                          : 'aucune'}
                        )
                      </span>
                      <strong>{activeCmd.prix_options ?? 0} DH</strong>
                    </div>
                    <div className="dc-price-row">
                      <span>Montant linge figé</span>
                      <strong>{activeCmd.montant_linge ?? 0} DH</strong>
                    </div>
                    <div className="dc-price-row">
                      <span>Remise en état</span>
                      <strong>{activeCmd.remise_en_etat ?? 0} DH</strong>
                    </div>

                    <div className="dc-price-total">
                      <span>Total Final TTC</span>
                      <strong>{activeCmd.total_ttc ?? 0} DH</strong>
                    </div>

                    {activeCmd.prix_force_par && (
                      <div
                        style={{
                          marginTop: '0.75rem',
                          fontSize: '0.75rem',
                          background: 'rgba(245, 158, 11, 0.18)',
                          padding: '0.5rem 0.7rem',
                          borderRadius: 6,
                          color: '#fde68a',
                        }}
                      >
                        Prix forcé manuellement : {activeCmd.prix_force_motif}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="dc-info-card">
                    <div className="dc-info-card-title">
                      <Lock size={15} /> Données tarifaires masquées
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                      Cloisonnement §2.2 : votre profil ne donne pas accès aux montants commerciaux.
                    </div>
                  </div>
                )}

                {/* Facturabilité & Blockers */}
                <div className="dc-info-card">
                  <div className="dc-info-card-title">
                    <Receipt size={16} color="#00473E" />
                    <span>Facturabilité</span>
                  </div>

                  {activeCmd.est_facturable ? (
                    <div className="dc-alert-strip success">
                      <CheckCircle2 size={17} />
                      <span>Commande prête et éligible à la facturation.</span>
                    </div>
                  ) : (
                    <div className="dc-alert-strip warn">
                      <AlertTriangle size={17} />
                      <div>
                        <strong>Non encore facturable</strong>
                        {activeCmd.est_facturable_details?.blockers &&
                          activeCmd.est_facturable_details.blockers.length > 0 && (
                            <ul style={{ margin: '0.35rem 0 0 1.1rem', padding: 0 }}>
                              {activeCmd.est_facturable_details.blockers.map((blk, i) => (
                                <li key={i}>{blk}</li>
                              ))}
                            </ul>
                          )}
                      </div>
                    </div>
                  )}

                  {canSeeFacturation && (
                    <Link
                      to="/airbnb/facturation"
                      className="dc-btn"
                      style={{ justifyContent: 'center' }}
                    >
                      <Receipt size={15} /> Aller à la Facturation Airbnb
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SUBTAB 2: CHAÎNE DU LINGE ==================== */}
          {activeSubtab === 'linge' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {activeCmd.bien_details?.ville === 'Rabat' && (
                <div className="dc-alert-strip warn">
                  <AlertTriangle size={18} />
                  <span>
                    <strong>Rabat :</strong> Ménage uniquement — module linge et ramassage désactivés.
                  </span>
                </div>
              )}

              <div className="dc-section-grid">
                {/* Filets Ramassés */}
                <div className="dc-info-card">
                  <div className="dc-info-card-title">
                    <Shirt size={16} color="#00473E" />
                    <span>Filets ramassés sur cette commande ({filetsRamasses.length})</span>
                  </div>

                  {filetsRamasses.length === 0 ? (
                    <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                      Aucun filet ramassé associé à cette commande.
                    </div>
                  ) : (
                    filetsRamasses.map((f) => {
                      const limitant = renderLimitingArticle(f);
                      return (
                        <div key={f.id} className="dc-laverie-card" style={{ padding: '1rem' }}>
                          <div className="dc-laverie-header" style={{ marginBottom: '0.6rem' }}>
                            <div>
                              <span className="cb-code-badge">{f.code_filet}</span>
                              <span style={{ marginLeft: 8, fontSize: '0.82rem', fontWeight: 700 }}>
                                {f.statut}
                              </span>
                            </div>
                            {f.est_fige ? (
                              <span className="cb-pill green">
                                <Lock size={12} /> Montant figé
                              </span>
                            ) : (
                              <span className="cb-pill amber">Non figé</span>
                            )}
                          </div>

                          <div
                            style={{
                              fontSize: '0.83rem',
                              color: '#334155',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <div>
                              <strong>Comptage :</strong> {f.total_pieces} pièce(s) &rarr;{' '}
                              {f.sets_calcules} set(s) complet(s) + {f.pieces_supp_calculees}{' '}
                              pièce(s) supp.
                            </div>
                            {limitant && (
                              <div style={{ color: '#92400e' }}>
                                <strong>Article limitant :</strong> {limitant}
                              </div>
                            )}
                            {canReadPricing && (
                              <div>
                                <strong>Montant linge :</strong> {f.montant ?? 0} DH
                              </div>
                            )}
                          </div>

                          {/* Observations linge abîmé */}
                          {f.observations && f.observations.length > 0 && (
                            <div
                              style={{
                                marginTop: '0.85rem',
                                borderTop: '1px solid #e2e8f0',
                                paddingTop: '0.75rem',
                              }}
                            >
                              <strong style={{ fontSize: '0.8rem', display: 'block', marginBottom: 6 }}>
                                Observations linge abîmé ({f.observations.length}) — Restitution
                                obligatoire au client :
                              </strong>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                {f.observations.map((obs: ObservationLinge) => (
                                  <div
                                    key={obs.id}
                                    style={{
                                      padding: '0.65rem',
                                      background: '#f8fafc',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: 8,
                                      fontSize: '0.8rem',
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        flexWrap: 'wrap',
                                        gap: 6,
                                      }}
                                    >
                                      <strong>
                                        {obs.motif} — {obs.quantite} &times; {obs.article}
                                      </strong>
                                      <span
                                        className={`cb-pill ${obs.facturee ? 'amber' : 'green'}`}
                                      >
                                        {obs.facturee
                                          ? 'Facturation activée'
                                          : 'Non facturé par défaut'}
                                      </span>
                                    </div>
                                    <div style={{ color: '#475569', marginTop: 4 }}>
                                      Pièce conservée dans le filet et restituée au client &middot;{' '}
                                      {obs.notifie_client_le
                                        ? `Client notifié le ${new Date(
                                            obs.notifie_client_le
                                          ).toLocaleDateString('fr-FR')}`
                                        : 'Client non encore notifié'}
                                    </div>
                                    {obs.note && (
                                      <div style={{ color: '#334155', marginTop: 3 }}>
                                        Note : {obs.note}
                                      </div>
                                    )}
                                    <div
                                      style={{
                                        display: 'flex',
                                        gap: 6,
                                        marginTop: 8,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      {canActiverFacturationLinge && (
                                        <button
                                          className="dc-btn sm"
                                          disabled={actionBusy}
                                          onClick={() =>
                                            runSimpleAction(
                                              () =>
                                                activerFacturationObservation(obs.id, {
                                                  facturee: !obs.facturee,
                                                }),
                                              obs.facturee
                                                ? 'Facturation désactivée (non facturé).'
                                                : 'Facturation activée pour cette pièce.',
                                              'Impossible de modifier la facturation.'
                                            )
                                          }
                                        >
                                          {obs.facturee
                                            ? 'Remettre non facturé'
                                            : 'Activer facturation'}
                                        </button>
                                      )}
                                      {canNotifierClientCommercial && !obs.notifie_client_le && (
                                        <button
                                          className="dc-btn sm primary"
                                          disabled={actionBusy}
                                          onClick={() =>
                                            runSimpleAction(
                                              () => notifierClientObservation(obs.id),
                                              'Client notifié de l’observation linge.',
                                              'Erreur lors de la notification client.'
                                            )
                                          }
                                        >
                                          <Send size={12} /> Notifier le client
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Filets Déposés */}
                <div className="dc-info-card">
                  <div className="dc-info-card-title">
                    <Shirt size={16} color="#0d9488" />
                    <span>Filets propres déposés ({filetsDeposes.length})</span>
                  </div>
                  {filetsDeposes.length === 0 ? (
                    <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                      Aucun filet propre déposé sur cette commande (ex : 1er passage ou sans dépôt).
                    </div>
                  ) : (
                    filetsDeposes.map((f) => (
                      <div key={f.id} className="dc-laverie-card" style={{ padding: '1rem' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span className="cb-code-badge">{f.code_filet}</span>
                          <span className="cb-pill teal">{f.statut}</span>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: 6 }}>
                          {f.total_pieces} pièce(s) &middot; {f.sets_calcules} set(s) complet(s)
                          (dépôt issu du lavage précédent, non facturé).
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SUBTAB 3: SIGNALEMENTS, REMISE EN ÉTAT & OBJETS TROUVÉS ==================== */}
          {activeSubtab === 'incidents' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Remise en état */}
              <div className="dc-info-card">
                <div className="dc-info-card-title">
                  <AlertTriangle size={17} color="#d97706" />
                  <span>Remise en état (+60 DH/h — Accord écrit obligatoire)</span>
                </div>

                <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                  <strong>Statut :</strong> {activeCmd.remise_en_etat_statut || 'aucune'}
                  {activeCmd.remise_en_etat_heures
                    ? ` · ${activeCmd.remise_en_etat_heures}h estimée(s)`
                    : ''}
                  {activeCmd.remise_en_etat
                    ? ` · Montant appliqué : ${activeCmd.remise_en_etat} DH`
                    : ''}
                  {activeCmd.remise_en_etat_accord_preuve && (
                    <div style={{ marginTop: 4, color: '#065f46' }}>
                      Preuve d’accord écrit : {activeCmd.remise_en_etat_accord_preuve}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {canOpsExecute && (
                    <button
                      className="dc-btn amber"
                      disabled={actionBusy}
                      onClick={() => setIsValiderRemiseOpen(true)}
                    >
                      Valider remise en état (Ops)
                    </button>
                  )}
                  {canNotifierClientCommercial &&
                    activeCmd.remise_en_etat_statut &&
                    activeCmd.remise_en_etat_statut !== 'aucune' && (
                      <>
                        <button
                          className="dc-btn"
                          disabled={actionBusy}
                          onClick={() =>
                            runSimpleAction(
                              () => transmettreRemiseEnEtat(activeCmd.id),
                              'Estimation remise en état transmise au client.',
                              'Erreur lors de la transmission au client.'
                            )
                          }
                        >
                          <Send size={14} /> Transmettre au client
                        </button>
                        <button
                          className="dc-btn primary"
                          disabled={actionBusy}
                          onClick={() => {
                            setAccordTarget({ kind: 'remise', commandeId: activeCmd.id });
                            setAccordDecision('accepte');
                            setAccordPreuveText('');
                            setAccordPreuveUrl('');
                            setAccordHeures(String(activeCmd.remise_en_etat_heures || '2'));
                          }}
                        >
                          <CheckCircle2 size={14} /> Enregistrer accord écrit client
                        </button>
                      </>
                    )}
                </div>
              </div>

              {/* Signalements */}
              <div className="dc-info-card">
                <div className="dc-info-card-title">
                  <ShieldAlert size={17} color="#dc2626" />
                  <span>Signalements ({signalements.length})</span>
                  {canOpsExecute && (
                    <button
                      className="dc-btn sm primary"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => setIsSignalementModalOpen(true)}
                    >
                      <Plus size={14} /> Nouveau Signalement
                    </button>
                  )}
                </div>

                {signalements.length === 0 ? (
                  <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                    Aucun signalement sur cette commande.
                  </div>
                ) : (
                  signalements.map((sig: SignalementCommande) => (
                    <div
                      key={sig.id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: 10,
                        padding: '0.9rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 8,
                        }}
                      >
                        <strong>{MOTIF_SIGNALEMENT_LABELS[sig.motif] || sig.motif}</strong>
                        <span className="cb-pill amber">{sig.statut}</span>
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#334155' }}>{sig.description}</div>
                      {sig.photos && sig.photos.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {sig.photos.map((url, idx) => (
                            <img
                              key={idx}
                              src={url}
                              alt="Signalement"
                              style={{
                                width: 84,
                                height: 64,
                                objectFit: 'cover',
                                borderRadius: 6,
                                cursor: 'pointer',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={() => setLightboxUrl(url)}
                            />
                          ))}
                        </div>
                      )}
                      {sig.accord_preuve && (
                        <div style={{ fontSize: '0.78rem', color: '#065f46' }}>
                          Accord client ({sig.accord_client}) : {sig.accord_preuve}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                        {canOpsExecute && sig.statut === 'ouvert' && (
                          <button
                            className="dc-btn sm"
                            disabled={actionBusy}
                            onClick={() =>
                              runSimpleAction(
                                () => validerSignalement(sig.id),
                                'Signalement validé par les opérations.',
                                'Erreur lors de la validation.'
                              )
                            }
                          >
                            Valider (Ops)
                          </button>
                        )}
                        {canNotifierClientCommercial && sig.statut === 'validee_ops' && (
                          <button
                            className="dc-btn sm"
                            disabled={actionBusy}
                            onClick={() =>
                              runSimpleAction(
                                () => transmettreSignalementClient(sig.id),
                                'Signalement transmis au client.',
                                'Erreur lors de la transmission.'
                              )
                            }
                          >
                            <Send size={12} /> Transmettre au client
                          </button>
                        )}
                        {canNotifierClientCommercial &&
                          ['validee_ops', 'transmis_client'].includes(sig.statut) && (
                            <button
                              className="dc-btn sm primary"
                              disabled={actionBusy}
                              onClick={() => {
                                setAccordTarget({ kind: 'signalement', signalementId: sig.id });
                                setAccordDecision('accepte');
                                setAccordPreuveText('');
                                setAccordPreuveUrl('');
                                setAccordHeures(String(sig.heures_estimees || '1'));
                              }}
                            >
                              Enregistrer accord écrit
                            </button>
                          )}
                        {canOpsExecute && sig.statut !== 'clos' && (
                          <button
                            className="dc-btn sm amber"
                            disabled={actionBusy}
                            onClick={() => {
                              setArbitrageSig(sig);
                              setArbitrageDecision(
                                activeCmd.statut === 'suspendue' ? 'reprendre' : 'aucune'
                              );
                              setArbitrageNote('');
                            }}
                          >
                            Arbitrer &amp; Clore
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Objets trouvés */}
              <div className="dc-info-card">
                <div className="dc-info-card-title">
                  <PackageSearch size={17} color="#00473E" />
                  <span>Registre des Objets Trouvés ({objetsTrouves.length})</span>
                  {canOpsExecute && (
                    <button
                      className="dc-btn sm primary"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => setIsObjetModalOpen(true)}
                    >
                      <Plus size={14} /> Déclarer Objet Trouvé
                    </button>
                  )}
                </div>

                {objetsTrouves.length === 0 ? (
                  <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                    Aucun objet trouvé enregistré sur cette commande.
                  </div>
                ) : (
                  objetsTrouves.map((obj: ObjetTrouve) => (
                    <div
                      key={obj.id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: 10,
                        padding: '0.9rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 8,
                        }}
                      >
                        <strong>{obj.description}</strong>
                        <span className="cb-pill teal">{obj.statut}</span>
                      </div>
                      {obj.piece && (
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                          Lieu de découverte : {obj.piece}
                        </div>
                      )}
                      {obj.instruction_client && (
                        <div style={{ fontSize: '0.8rem', color: '#00473E' }}>
                          Instruction client : {obj.instruction_client}
                        </div>
                      )}
                      {obj.remis_a && (
                        <div style={{ fontSize: '0.8rem', color: '#065f46' }}>
                          Restitué à : {obj.remis_a}
                        </div>
                      )}
                      {(obj.photo_url || obj.photo_mise_en_securite) && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {obj.photo_url && (
                            <img
                              src={obj.photo_url}
                              alt="Objet trouvé"
                              style={{
                                width: 90,
                                height: 68,
                                objectFit: 'cover',
                                borderRadius: 6,
                                cursor: 'pointer',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={() => setLightboxUrl(obj.photo_url || null)}
                            />
                          )}
                          {obj.photo_mise_en_securite && (
                            <img
                              src={obj.photo_mise_en_securite}
                              alt="Mise en sécurité"
                              style={{
                                width: 90,
                                height: 68,
                                objectFit: 'cover',
                                borderRadius: 6,
                                cursor: 'pointer',
                                border: '1px solid #cbd5e1',
                              }}
                              onClick={() => setLightboxUrl(obj.photo_mise_en_securite || null)}
                            />
                          )}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {canOpsExecute && obj.statut === 'trouve' && (
                          <button
                            className="dc-btn sm"
                            disabled={actionBusy}
                            onClick={() => {
                              setObjetAction({ kind: 'securite', obj });
                              setObjActionPhoto('');
                              setObjActionText('');
                            }}
                          >
                            Mettre en sécurité
                          </button>
                        )}
                        {(canOpsExecute || canNotifierClientCommercial) &&
                          ['trouve', 'mis_en_securite'].includes(obj.statut) && (
                            <button
                              className="dc-btn sm primary"
                              disabled={actionBusy}
                              onClick={() =>
                                runSimpleAction(
                                  () => notifierClientObjetTrouve(obj.id),
                                  'Client notifié pour l’objet trouvé.',
                                  'Erreur lors de la notification.'
                                )
                              }
                            >
                              Notifier le client
                            </button>
                          )}
                        {canNotifierClientCommercial && obj.statut === 'signale_client' && (
                          <button
                            className="dc-btn sm"
                            disabled={actionBusy}
                            onClick={() => {
                              setObjetAction({ kind: 'instruction', obj });
                              setObjActionText(obj.instruction_client || '');
                            }}
                          >
                            Enregistrer instruction client
                          </button>
                        )}
                        {canOpsExecute && obj.statut !== 'restitue' && (
                          <button
                            className="dc-btn sm teal"
                            disabled={actionBusy}
                            onClick={() => {
                              setObjetAction({ kind: 'restituer', obj });
                              setObjActionText('');
                            }}
                          >
                            Marquer restitué
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ==================== SUBTAB 4: JOURNAL D'AUDIT ==================== */}
          {activeSubtab === 'audit' && canReadAudit && (
            <div className="dc-table-card">
              {auditLogs.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                  Aucune entrée dans le journal d’audit pour cette commande.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="dc-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Utilisateur</th>
                        <th>Action</th>
                        <th>Avant / Après</th>
                        <th>Motif</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}>
                            {new Date(log.timestamp).toLocaleString('fr-FR')}
                          </td>
                          <td>
                            <strong>{log.user_name || 'Système'}</strong>
                            {log.user_role && (
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                {log.user_role}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="cb-pill slate">{log.action}</span>
                          </td>
                          <td style={{ fontSize: '0.78rem', color: '#334155' }}>
                            {log.valeur_avant ? JSON.stringify(log.valeur_avant) : '—'} &rarr;{' '}
                            {log.valeur_apres ? JSON.stringify(log.valeur_apres) : '—'}
                          </td>
                          <td style={{ fontSize: '0.8rem', color: '#475569' }}>
                            {log.motif || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ==================== MODAL AFFECTATION ÉQUIPE (SUGGESTIONS) ==================== */}
      {isAssignModalOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsAssignModalOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                Affecter l’équipe — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsAssignModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmAssign}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
              >
                {isVilla && (
                  <div className="dc-alert-strip info">
                    <AlertTriangle size={16} />
                    <span>
                      <strong>Villa / Riad :</strong> Sélectionnez obligatoirement une Intervenante 1
                      et une Intervenante 2 distincte.
                    </span>
                  </div>
                )}

                <div>
                  <div className="dc-field-label">
                    Suggestions intelligentes (Continuité · Zone · Charge)
                  </div>
                  {loadingSuggestions ? (
                    <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                      Calcul des disponibilités...
                    </div>
                  ) : suggestions.length === 0 ? (
                    <div style={{ fontSize: '0.84rem', color: '#64748b' }}>
                      Aucune intervenante suggérée disponible.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                        maxHeight: 260,
                        overflowY: 'auto',
                      }}
                    >
                      {suggestions.map((s) => {
                        const sid = String(s.id);
                        const isSel1 = assignInterv1 === sid;
                        const isSel2 = assignInterv2 === sid;
                        const hasConflit = !s.disponible || (s.conflits && s.conflits.length > 0);
                        return (
                          <div
                            key={s.id}
                            className={`dc-suggestion-row ${isSel1 || isSel2 ? 'selected' : ''} ${
                              hasConflit ? 'conflict' : ''
                            }`}
                          >
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                                {s.full_name} &middot; Score {s.score}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                                {s.continuite_bien} passage(s) sur ce bien &middot;{' '}
                                {s.same_quartier || s.zone_recente ? 'Même zone' : 'Autre zone'}{' '}
                                &middot; {s.charge_jour} mission(s) le jour J
                                {hasConflit && (
                                  <span style={{ color: '#dc2626', fontWeight: 700 }}>
                                    {' '}
                                    &middot; Conflit / Indisponible
                                  </span>
                                )}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className={`dc-btn sm ${isSel1 ? 'primary' : ''}`}
                                onClick={() => setAssignInterv1(sid)}
                              >
                                {isSel1 ? 'Interv. 1 ✓' : 'Interv. 1'}
                              </button>
                              {isVilla && (
                                <button
                                  type="button"
                                  className={`dc-btn sm ${isSel2 ? 'teal' : ''}`}
                                  onClick={() => setAssignInterv2(sid)}
                                >
                                  {isSel2 ? 'Interv. 2 ✓' : 'Interv. 2'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="dc-field-label">Runner Linge (optionnel si sans linge)</label>
                  <select
                    className="dc-select"
                    value={assignRunner}
                    onChange={(e) => setAssignRunner(e.target.value)}
                  >
                    <option value="">-- Aucun / Non modifié --</option>
                    {runners.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.full_name || `${r.first_name} ${r.last_name}`} ({r.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dc-modal-footer">
                <button
                  type="button"
                  className="dc-btn"
                  onClick={() => setIsAssignModalOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  <CheckCircle2 size={15} /> Confirmer l’assignation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL CLÔTURE RAPIDE 4/4 ==================== */}
      {isClotureModalOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsClotureModalOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                Clôture 4/4 Photos — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsClotureModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div
              className="dc-modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
            >
              <div className="dc-photos-grid">
                {cloturePhotos.map((url, idx) => (
                  <AirbnbPhotoUploader
                    key={idx}
                    label={photoLabels[idx] || `Photo ${idx + 1}`}
                    category="cloture"
                    value={url}
                    onChange={(val) =>
                      setCloturePhotos((prev) => prev.map((p, i) => (i === idx ? val : p)))
                    }
                    compact
                  />
                ))}
              </div>
              <div>
                <label className="dc-field-label">Notes de clôture</label>
                <textarea
                  rows={2}
                  className="dc-textarea"
                  value={clotureNotes}
                  onChange={(e) => setClotureNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="dc-modal-footer">
              <button className="dc-btn" onClick={() => setIsClotureModalOpen(false)}>
                Fermer
              </button>
              <button
                className="dc-btn primary"
                disabled={uploadedClotureCount < 4 || actionBusy}
                onClick={handleClotureSubmit}
              >
                <CheckCircle2 size={15} /> Clôturer ({uploadedClotureCount}/4)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL FORCER PRIX (R.C. / ADMIN) ==================== */}
      {isForcerPrixOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsForcerPrixOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Forcer le Prix — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsForcerPrixOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleForcerPrixSubmit}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Nouveau prix ménage (DH) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    className="dc-input"
                    value={forcePrixMenage}
                    onChange={(e) => setForcePrixMenage(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="dc-field-label">Supplément zone (DH, optionnel)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    className="dc-input"
                    value={forceSuppZone}
                    onChange={(e) => setForceSuppZone(e.target.value)}
                  />
                </div>
                <div>
                  <label className="dc-field-label">Motif obligatoire (consigné en audit) *</label>
                  <textarea
                    rows={3}
                    className="dc-textarea"
                    value={forcePrixMotif}
                    onChange={(e) => setForcePrixMotif(e.target.value)}
                    placeholder="Justification commerciale..."
                    required
                  />
                </div>
              </div>
              <div className="dc-modal-footer">
                <button
                  type="button"
                  className="dc-btn"
                  onClick={() => setIsForcerPrixOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="dc-btn amber" disabled={actionBusy}>
                  Enregistrer le prix forcé
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ANNULER COMMANDE ==================== */}
      {isCancelOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsCancelOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Annuler la commande — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsCancelOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAnnulerSubmit}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Motif d’annulation *</label>
                  <textarea
                    rows={3}
                    className="dc-textarea"
                    value={cancelMotif}
                    onChange={(e) => setCancelMotif(e.target.value)}
                    required
                  />
                </div>
                {canDerogerAnnulation && (
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={cancelForcerHorsDelai}
                      onChange={(e) => setCancelForcerHorsDelai(e.target.checked)}
                    />
                    Forcer l’annulation hors délai cut-off (R.C. / Admin)
                  </label>
                )}
              </div>
              <div className="dc-modal-footer">
                <button type="button" className="dc-btn" onClick={() => setIsCancelOpen(false)}>
                  Fermer
                </button>
                <button type="submit" className="dc-btn danger" disabled={actionBusy}>
                  Confirmer l’annulation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL CRÉER SIGNALEMENT ==================== */}
      {isSignalementModalOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsSignalementModalOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Nouveau Signalement — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsSignalementModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSignalement}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Motif *</label>
                  <select
                    className="dc-select"
                    value={sigMotif}
                    onChange={(e) => setSigMotif(e.target.value as MotifSignalementCommande)}
                  >
                    {Object.entries(MOTIF_SIGNALEMENT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="dc-field-label">Description détaillée *</label>
                  <textarea
                    rows={3}
                    className="dc-textarea"
                    value={sigDescription}
                    onChange={(e) => setSigDescription(e.target.value)}
                    required
                  />
                </div>
                <div className="dc-photos-grid">
                  <AirbnbPhotoUploader
                    label="Photo preuve 1"
                    category="incident"
                    value={sigPhoto1}
                    onChange={setSigPhoto1}
                    compact
                  />
                  <AirbnbPhotoUploader
                    label="Photo preuve 2"
                    category="incident"
                    value={sigPhoto2}
                    onChange={setSigPhoto2}
                    compact
                  />
                </div>
              </div>
              <div className="dc-modal-footer">
                <button
                  type="button"
                  className="dc-btn"
                  onClick={() => setIsSignalementModalOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  Enregistrer signalement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL VALIDER REMISE EN ÉTAT (OPS) ==================== */}
      {isValiderRemiseOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsValiderRemiseOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Valider Remise en État (60 DH/h)
              </h2>
              <button className="cb-modal-close" onClick={() => setIsValiderRemiseOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitValiderRemise}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Nombre d’heures estimées</label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    className="dc-input"
                    value={remiseHeures}
                    onChange={(e) => setRemiseHeures(e.target.value)}
                  />
                </div>
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  Estimation : <strong>{(Number(remiseHeures) || 0) * 60} DH</strong> (tarif horaire
                  60 DH/h, facturé uniquement après accord écrit du client).
                </div>
              </div>
              <div className="dc-modal-footer">
                <button
                  type="button"
                  className="dc-btn"
                  onClick={() => setIsValiderRemiseOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="dc-btn amber" disabled={actionBusy}>
                  Valider (Ops)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ACCORD ÉCRIT CLIENT ==================== */}
      {accordTarget && (
        <div className="dc-modal-overlay" onClick={() => setAccordTarget(null)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Accord écrit du client (WhatsApp / Email)
              </h2>
              <button className="cb-modal-close" onClick={() => setAccordTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitAccordClient}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Décision du client</label>
                  <select
                    className="dc-select"
                    value={accordDecision}
                    onChange={(e) => setAccordDecision(e.target.value as 'accepte' | 'refuse')}
                  >
                    <option value="accepte">Accepté (avec supplément 60 DH/h)</option>
                    <option value="refuse">Refusé (intervention sans supplément)</option>
                  </select>
                </div>
                {accordDecision === 'accepte' && (
                  <div>
                    <label className="dc-field-label">Heures acceptées (60 DH/h)</label>
                    <input
                      type="number"
                      min={0.5}
                      step="0.5"
                      className="dc-input"
                      value={accordHeures}
                      onChange={(e) => setAccordHeures(e.target.value)}
                    />
                  </div>
                )}
                <div>
                  <label className="dc-field-label">Référence écrite (message WhatsApp / Email)</label>
                  <textarea
                    rows={2}
                    className="dc-textarea"
                    placeholder="Ex: Accord client par WhatsApp le 13/11 à 14h22 pour 2h..."
                    value={accordPreuveText}
                    onChange={(e) => setAccordPreuveText(e.target.value)}
                  />
                </div>
                <AirbnbPhotoUploader
                  label="Capture d’écran accord écrit (optionnel si texte ci-dessus)"
                  category="general"
                  value={accordPreuveUrl}
                  onChange={setAccordPreuveUrl}
                  compact
                />
              </div>
              <div className="dc-modal-footer">
                <button type="button" className="dc-btn" onClick={() => setAccordTarget(null)}>
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  Enregistrer l’accord
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ARBITRER / CLORE SIGNALEMENT ==================== */}
      {arbitrageSig && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setArbitrageSig(null)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Arbitrer &amp; Clore Signalement
              </h2>
              <button className="cb-modal-close" onClick={() => setArbitrageSig(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitArbitrage}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Décision sur la commande</label>
                  <select
                    className="dc-select"
                    value={arbitrageDecision}
                    onChange={(e) =>
                      setArbitrageDecision(
                        e.target.value as 'reprendre' | 'reprogrammer' | 'annuler' | 'aucune'
                      )
                    }
                  >
                    <option value="reprendre">Reprendre la commande</option>
                    <option value="reprogrammer">Reprogrammer l’intervention</option>
                    <option value="annuler">Annuler la commande</option>
                    <option value="aucune">Aucune action sur le statut</option>
                  </select>
                </div>
                <div>
                  <label className="dc-field-label">Note d’arbitrage</label>
                  <textarea
                    rows={3}
                    className="dc-textarea"
                    value={arbitrageNote}
                    onChange={(e) => setArbitrageNote(e.target.value)}
                  />
                </div>
              </div>
              <div className="dc-modal-footer">
                <button type="button" className="dc-btn" onClick={() => setArbitrageSig(null)}>
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  Confirmer &amp; Clore
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL DÉCLARER OBJET TROUVÉ ==================== */}
      {isObjetModalOpen && activeCmd && (
        <div className="dc-modal-overlay" onClick={() => setIsObjetModalOpen(false)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Déclarer un Objet Trouvé — {activeCmd.numero}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsObjetModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateObjetTrouve}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <label className="dc-field-label">Description de l’objet *</label>
                  <input
                    type="text"
                    className="dc-input"
                    placeholder="Ex: Chargeur MacBook blanc"
                    value={objDesc}
                    onChange={(e) => setObjDesc(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="dc-field-label">Pièce / Lieu exact de découverte</label>
                  <input
                    type="text"
                    className="dc-input"
                    placeholder="Ex: Table de chevet chambre principale"
                    value={objLieu}
                    onChange={(e) => setObjLieu(e.target.value)}
                  />
                </div>
                <AirbnbPhotoUploader
                  label="Photo prise à la découverte (avant déplacement)"
                  category="objet_trouve"
                  value={objPhotoDecouverte}
                  onChange={setObjPhotoDecouverte}
                  compact
                />
              </div>
              <div className="dc-modal-footer">
                <button
                  type="button"
                  className="dc-btn"
                  onClick={() => setIsObjetModalOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  Enregistrer au registre
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ACTION OBJET TROUVÉ ==================== */}
      {objetAction && (
        <div className="dc-modal-overlay" onClick={() => setObjetAction(null)}>
          <div className="dc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="dc-modal-header">
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                {objetAction.kind === 'securite'
                  ? 'Mise en sécurité au bureau'
                  : objetAction.kind === 'instruction'
                  ? 'Instruction du client'
                  : 'Restitution de l’objet'}
              </h2>
              <button className="cb-modal-close" onClick={() => setObjetAction(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitObjetAction}>
              <div
                className="dc-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                  Objet : <strong>{objetAction.obj.description}</strong>
                </div>
                {objetAction.kind === 'securite' ? (
                  <AirbnbPhotoUploader
                    label="Photo de mise en sécurité (obligatoire)"
                    category="objet_trouve"
                    value={objActionPhoto}
                    onChange={setObjActionPhoto}
                    required
                    compact
                  />
                ) : (
                  <div>
                    <label className="dc-field-label">
                      {objetAction.kind === 'instruction'
                        ? 'Instruction client *'
                        : 'Identité de la personne ayant reçu l’objet *'}
                    </label>
                    <input
                      type="text"
                      className="dc-input"
                      placeholder={
                        objetAction.kind === 'instruction'
                          ? 'Ex: Remettre au voyageur / conserver au bureau...'
                          : 'Ex: Remis au gérant conciergerie'
                      }
                      value={objActionText}
                      onChange={(e) => setObjActionText(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>
              <div className="dc-modal-footer">
                <button type="button" className="dc-btn" onClick={() => setObjetAction(null)}>
                  Annuler
                </button>
                <button type="submit" className="dc-btn primary" disabled={actionBusy}>
                  Confirmer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL LIGHTBOX ==================== */}
      {lightboxUrl && (
        <div
          className="dc-modal-overlay"
          style={{ background: 'rgba(15, 23, 42, 0.85)' }}
          onClick={() => setLightboxUrl(null)}
        >
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
            <button
              className="cb-modal-close"
              style={{ position: 'absolute', top: -12, right: -12 }}
              onClick={() => setLightboxUrl(null)}
            >
              <X size={18} />
            </button>
            <img
              src={resolveAirbnbMediaUrl(lightboxUrl)}
              alt="Aperçu"
              style={{ maxWidth: '88vw', maxHeight: '85vh', borderRadius: 12 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
