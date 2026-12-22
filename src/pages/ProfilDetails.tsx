import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getAgent, getMissions, getFeedbacks,
  updateAgent, deleteAgent, revokeAgentConsent, fetchSecureDocBlob, getDemandes, sendProfilToDemande,
  getAgentHistory, getDemandesHistorique, API_URL, toSameOriginApiUrl
} from '../api/client';
import { decodeId, encodeId } from '../utils/obfuscation';
import {
  ChevronDown, User, FileText,
  MessageSquare, History, ArrowLeft,
  Download, Eye, Star, Briefcase, ShieldAlert, CheckCircle,
  ClipboardCheck, Search, Send, PlusCircle, Image, Pause, RotateCcw, Trash2
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { renderStatusBadge, renderPaymentStatusBadge } from '../utils/statusUtils';
import { getDemandeStartDate } from '../utils/pricing';
import { Agent } from '../types';
import { useToastStore } from '../store/toast';
import { useAuthStore } from '../store/auth';
import { checkPermission, hasPermission } from '../utils/permissions';
import AddProfileModal from './ProfilEditModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

/* ═══════════════════════════════════════════════════════════
   Color palette
   ═══════════════════════════════════════════════════════════ */
const C = {
  teal: '#037265',
  coral: '#E16E53',
  orange: '#F0A24A',
  tan: '#D1A784',
  sage: '#B7D9C6',
  lime: '#BADF00',
};

/* ─── Accordion Section ─── */
interface AccordionProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  color: string;
  badge?: string | number;
}

function Accordion({ title, icon, children, isOpen, onToggle, color, badge }: AccordionProps) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div
        onClick={onToggle}
        style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '10px 18px', cursor: 'pointer', borderRadius: 12,
          backgroundColor: color, color: 'white', fontWeight: 700,
          fontSize: 15, letterSpacing: '-0.01em', userSelect: 'none',
          transition: 'all 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ padding: 5, background: 'rgba(255,255,255,0.2)', borderRadius: 8, display: 'flex' }}>
            {icon}
          </div>
          <span>
            {title}
            {badge !== undefined && badge !== null && (
              <span style={{
                marginLeft: 8, padding: '2px 8px', background: 'rgba(255,255,255,0.3)',
                borderRadius: 99, fontSize: 11, fontWeight: 800,
              }}>{badge}</span>
            )}
          </span>
        </div>
        <ChevronDown size={18} style={{
          opacity: 0.8, transition: 'transform 0.3s',
          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
        }} />
      </div>
      {isOpen && (
        <div style={{
          marginTop: 4, border: '1px solid #e2e8f0', borderRadius: 12,
          background: 'white', padding: '24px 32px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}>
          {children}
        </div>
      )}
    </div>
  );
}

/* ─── Info Field ─── */
function InfoField({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div style={{ padding: '8px 0' }}>
      <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
        {label}
      </p>
      <p style={{ fontWeight: 700, color: '#1e293b', fontSize: 15 }}>
        {value || '—'}
      </p>
    </div>
  );
}

/* ─── Badge ─── */
function Badge({ children, bg, color: textColor, style }: { children: React.ReactNode; bg: string; color: string; style?: React.CSSProperties }) {
  return (
    <span style={{
      display: 'inline-block', padding: '4px 14px', borderRadius: 99,
      fontSize: 12, fontWeight: 700, backgroundColor: bg, color: textColor,
      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
      ...style,
    }}>
      {children}
    </span>
  );
}

/* ─── Table components ─── */
function Th({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return (
    <th style={{
      textAlign: center ? 'center' : 'left', padding: '14px 10px',
      fontWeight: 500, fontSize: 13, color: '#94a3b8',
      borderBottom: '1px solid #f1f5f9',
    }}>
      {children}
    </th>
  );
}

function Td({ children, bold, color: textColor, center, mono }: {
  children: React.ReactNode; bold?: boolean; color?: string; center?: boolean; mono?: boolean;
}) {
  return (
    <td style={{
      padding: '16px 10px', fontWeight: bold ? 700 : 500,
      color: textColor || '#475569', fontSize: 14,
      textAlign: center ? 'center' : 'left',
      fontFamily: mono ? 'monospace' : 'inherit',
    }}>
      {children}
    </td>
  );
}

function EmptyState({ text, colSpan }: { text: string; colSpan?: number }) {
  if (colSpan) {
    return (
      <tr>
        <td colSpan={colSpan} style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8', fontStyle: 'italic' }}>
          <ShieldAlert size={36} style={{ opacity: 0.2, marginBottom: 8, display: 'inline-block' }} />
          <p>{text}</p>
        </td>
      </tr>
    );
  }
  return (
    <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
      <ShieldAlert size={36} style={{ opacity: 0.2, marginBottom: 8 }} />
      <p style={{ fontStyle: 'italic', fontSize: 14 }}>{text}</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Main Component
   ═══════════════════════════════════════════════════════════ */
export default function ProfilDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { addToast } = useToastStore();

  const [agent, setAgent] = useState<Agent | null>(null);
  const [missions, setMissions] = useState<any[]>([]);
  const [historyDemandes, setHistoryDemandes] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recruiterNotes, setRecruiterNotes] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [activeSubscriptionCounts, setActiveSubscriptionCounts] = useState<Map<number, number>>(new Map());

  // Postuler modal state
  const [showPostulerModal, setShowPostulerModal] = useState(false);
  const [allDemandes, setAllDemandes] = useState<any[]>([]);
  const [demandesLoading, setDemandesLoading] = useState(false);
  const [demandesSearch, setDemandesSearch] = useState('');
  const [selectedDemande, setSelectedDemande] = useState<any | null>(null);
  const [sending, setSending] = useState(false);

  // History state
  const [history, setHistory] = useState<any[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [showBlacklistConfirm, setShowBlacklistConfirm] = useState(false);
  const [showPauseDropdown, setShowPauseDropdown] = useState(false);
  const [showStandbyModal, setShowStandbyModal] = useState(false);
  const [standbyDays, setStandbyDays] = useState(7);
  const [showResumeConfirm, setShowResumeConfirm] = useState(false);
  const [showReactivateConfirm, setShowReactivateConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    info: true,
    notes: true,
    media: true,
    consents: true,
    finance: true,
    evaluation: true,
    missions: true,
    historique: true,
  });

  const [consentSaving, setConsentSaving] = useState(false);
  const [consentForm, setConsentForm] = useState({
    consent_mission_photo: false,
    consent_public_site: false,
    consent_public_site_expires_at: '',
    consent_public_organic: false,
    consent_public_organic_expires_at: '',
    consent_public_paid_ads: false,
    consent_public_paid_ads_expires_at: '',
    consent_public_print: false,
    consent_public_print_expires_at: '',
  });

  useEffect(() => {
    if (!agent) return;
    setConsentForm({
      consent_mission_photo: Boolean(agent.consent_mission_photo),
      consent_public_site: Boolean(agent.consent_public_site),
      consent_public_site_expires_at: agent.consent_public_site_expires_at ? agent.consent_public_site_expires_at.slice(0, 10) : '',
      consent_public_organic: Boolean(agent.consent_public_organic),
      consent_public_organic_expires_at: agent.consent_public_organic_expires_at ? agent.consent_public_organic_expires_at.slice(0, 10) : '',
      consent_public_paid_ads: Boolean(agent.consent_public_paid_ads),
      consent_public_paid_ads_expires_at: agent.consent_public_paid_ads_expires_at ? agent.consent_public_paid_ads_expires_at.slice(0, 10) : '',
      consent_public_print: Boolean(agent.consent_public_print),
      consent_public_print_expires_at: agent.consent_public_print_expires_at ? agent.consent_public_print_expires_at.slice(0, 10) : '',
    });
  }, [agent]);

  const handleSaveImageConsents = async () => {
    if (!agent) return;
    setConsentSaving(true);
    try {
      const payload: Record<string, unknown> = {
        consent_mission_photo: consentForm.consent_mission_photo,
        consent_public_site: consentForm.consent_public_site,
        consent_public_site_expires_at: consentForm.consent_public_site_expires_at || null,
        consent_public_organic: consentForm.consent_public_organic,
        consent_public_organic_expires_at: consentForm.consent_public_organic_expires_at || null,
        consent_public_paid_ads: consentForm.consent_public_paid_ads,
        consent_public_paid_ads_expires_at: consentForm.consent_public_paid_ads_expires_at || null,
        consent_public_print: consentForm.consent_public_print,
        consent_public_print_expires_at: consentForm.consent_public_print_expires_at || null,
      };
      const res = await updateAgent(agent.id, payload);
      setAgent(res.data);
      addToast('Autorisations d’image enregistrées', 'success');
    } catch (err) {
      console.error('Error saving image consents:', err);
      addToast("Erreur lors de l'enregistrement des autorisations d'image", 'error');
    } finally {
      setConsentSaving(false);
    }
  };

  const handleRevokeImageConsent = async (
    channel: 'mission_photo' | 'public_site' | 'public_organic' | 'public_paid_ads' | 'public_print',
    label: string
  ) => {
    if (!agent) return;
    if (!window.confirm(`Révoquer l'autorisation « ${label} » pour ${agent.full_name || agent.first_name} ?`)) return;
    setConsentSaving(true);
    try {
      const res = await revokeAgentConsent(agent.id, channel);
      if (res.data?.agent) {
        setAgent(res.data.agent);
      } else {
        await fetchData();
      }
      addToast(`Autorisation « ${label} » révoquée`, 'success');
    } catch (err) {
      console.error('Error revoking image consent:', err);
      addToast("Erreur lors de la révocation de l'autorisation", 'error');
    } finally {
      setConsentSaving(false);
    }
  };

  const fetchData = async () => {
    if (!id) return;
    const realId = decodeId(id);
    if (!realId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [agentRes, feedbackRes, historyRes] = await Promise.all([
        getAgent(realId),
        getFeedbacks({ mission__agent: realId }).catch(err => {
          console.warn('Error fetching agent feedbacks:', err);
          return { data: [] };
        }),
        getAgentHistory(realId).catch(err => {
          console.warn('Error fetching agent history:', err);
          return { data: [] };
        })
      ]);

      setAgent(agentRes.data);
      setRecruiterNotes(agentRes.data.recruiter_notes || '');

      const fetchAllMissions = async (params: Record<string, string | number>) => {
        const rows: any[] = [];
        let page = 1;
        while (true) {
          try {
            const response = await getMissions({ ...params, page });
            const data = response.data;
            const pageRows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
            rows.push(...pageRows);
            if (!data?.next || pageRows.length === 0) break;
            page += 1;
          } catch (err) {
            console.warn('Error fetching missions page:', err);
            break;
          }
        }
        return rows;
      };

      const fetchAllDemands = async () => {
        const rows: any[] = [];
        let page = 1;
        while (true) {
          try {
            const response = await getDemandesHistorique({ page });
            if (!response?.data) break;
            const data = response.data;
            const pageRows = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
            rows.push(...pageRows);
            if (!data?.next || pageRows.length === 0) break;
            page += 1;
          } catch { break; }
        }
        return rows;
      };

      const [agentMissions, delegueMissions, intervenantMissions, allDemandsRaw, dashDemandsRes] = await Promise.all([
        fetchAllMissions({ agent: realId }).catch(() => []),
        fetchAllMissions({ delegue: realId }).catch(() => []),
        fetchAllMissions({ intervenants: realId }).catch(() => []),
        fetchAllDemands().catch(() => []),
        getDemandes({ no_page: 'true' }).catch(() => ({ data: [] }))
      ]);

      const dashDemandsRaw = Array.isArray(dashDemandsRes?.data?.results) ? dashDemandsRes.data.results : (Array.isArray(dashDemandsRes?.data) ? dashDemandsRes.data : []);
      const dashDemandsMap = new Map<number, any>();
      dashDemandsRaw.forEach((d: any) => {
        if (d.id) dashDemandsMap.set(Number(d.id), d);
      });

      // Enrichir allDemandsRaw avec les données Dashboard complètes
      allDemandsRaw.forEach((d: any) => {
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

      const missionsById = new Map<number, any>();
      for (const mission of [...agentMissions, ...delegueMissions, ...intervenantMissions]) {
        if (mission?.id) missionsById.set(mission.id, mission);
      }

      const filteredDemands = allDemandsRaw.filter((d: any) => {
        const fact = d?.formulaire_data?.facturation || {};
        const parts = Array.isArray(fact.parts_repartition) ? fact.parts_repartition : (Array.isArray(d.parts_repartition) ? d.parts_repartition : []);
        if (parts.some((p: any) => Number(p.profile_id) === realId)) return true;
        if (fact.profil_id && Number(fact.profil_id) === realId) return true;
        // Also include demandes where the profile was assigned via profils_envoyes
        // This catches cancelled demandes where parts_repartition was never populated
        const profilsEnvoyes = Array.isArray(d.profils_envoyes) ? d.profils_envoyes : [];
        if (profilsEnvoyes.some((p: any) => Number(p.id || p) === realId)) return true;
        return false;
      });

      const feedbackData = feedbackRes.data.results || feedbackRes.data;
      const feedbacksProcessed = (Array.isArray(feedbackData) ? feedbackData : []).map((f: any) => {
        if (!f.client && f.demande) {
          const matchingDemand = allDemandsRaw.find((d: any) => d.id === f.demande);
          if (matchingDemand) {
            return { ...f, client: matchingDemand.client };
          }
        }
        return f;
      });

      setMissions(Array.from(missionsById.values()));
      setHistoryDemandes(filteredDemands);
      setFeedbacks(feedbacksProcessed);
      setHistory(Array.isArray(historyRes.data) ? historyRes.data : []);

      // Calculate activeSubscriptionCounts for profiles' CA total allocation
      const subCounts = new Map<number, number>();
      const subscriptionGroups = new Map<number, any[]>();
      for (const d of allDemandsRaw) {
        const subId = d.parent_demande || d.parent_demande_id || (d.frequency === 'abonnement' ? d.id : null);
        if (subId) {
          if (!subscriptionGroups.has(subId)) {
            subscriptionGroups.set(subId, []);
          }
          subscriptionGroups.get(subId)!.push(d);
        }
      }

      for (const [subId, groupDemands] of subscriptionGroups.entries()) {
        const activeCount = groupDemands.filter(d => {
          const fact = d.formulaire_data?.facturation || {};
          const isAnn = d.statut === 'annule' ||
                        fact.facturation_annulee === true ||
                        fact.statut_paiement_ui === 'facturation_annulee' ||
                        fact.statut_paiement_ui === 'intervention_gratuite';
          if (isAnn) return false;

          const parts = fact.parts_repartition || d.parts_repartition || [];
          const hasProfile = fact.profil_id || 
                             parts.length > 0 || 
                             (d.profil_name && d.profil_name !== '—' && d.profil_name !== 'Profil inconnu');
          return hasProfile;
        }).length;
        subCounts.set(subId, activeCount || 1);
      }
      setActiveSubscriptionCounts(subCounts);
    } catch (err) {
      console.error('Error fetching agent details:', err);
      addToast('Erreur lors du chargement des données.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const toggle = (s: string) => setOpenSections(p => ({ ...p, [s]: !p[s] }));

  const handleToggleBlacklist = () => {
    if (!agent) return;
    const perm = checkPermission(user, 'blacklist_profile');
    if (!perm.allowed) {
      addToast(perm.message || 'Action non autorisée', 'error');
      return;
    }
    setShowBlacklistConfirm(true);
  };

  const executeToggleBlacklist = async () => {
    if (!agent) return;
    try {
      const nextStatus = !agent.is_blacklisted;
      await updateAgent(agent.id, { is_blacklisted: nextStatus });
      addToast(`Profil ${nextStatus ? 'blacklisté' : 'retiré de la blacklist'} avec succès`, 'success');
      fetchData();
    } catch (err) {
      console.error(err);
      addToast(`Erreur lors du changement de statut de la blacklist`, 'error');
    } finally {
      setShowBlacklistConfirm(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest && target.closest('.pause-dropdown-container')) {
        return;
      }
      setShowPauseDropdown(false);
    };
    if (showPauseDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showPauseDropdown]);

  const handleTogglePause = () => {
    if (!agent) return;
    const perm = checkPermission(user, 'mettre_standby_profil');
    if (!perm.allowed) {
      addToast(perm.message || 'Action non autorisée', 'error');
      return;
    }
    if (agent.statut === 'stand_by') {
      setShowResumeConfirm(true);
    } else {
      setShowStandbyModal(true);
      setStandbyDays(7);
    }
  };

  const confirmStandby = async () => {
    if (!agent) return;
    try {
      await updateAgent(agent.id, { statut: 'stand_by', standby_days: standbyDays } as any);
      addToast('Profil mis en pause avec succès !', 'success');
      setShowStandbyModal(false);
      fetchData();
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de la mise en pause du profil.', 'error');
    }
  };

  const confirmResume = async () => {
    if (!agent) return;
    try {
      await updateAgent(agent.id, { statut: 'active', standby_days: null, standby_until: null } as any);
      addToast('Profil réactivé avec succès !', 'success');
      setShowResumeConfirm(false);
      fetchData();
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de la réactivation du profil.', 'error');
    }
  };

  const confirmReactivate = async () => {
    if (!agent) return;
    try {
      await updateAgent(agent.id, { statut: 'active' } as any);
      addToast('Compte réactivé avec succès !', 'success');
      setShowReactivateConfirm(false);
      fetchData();
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de la réactivation du compte.', 'error');
    }
  };

  const handleDeleteAgentClick = () => {
    const perm = checkPermission(user, 'delete_profile');
    if (!perm.allowed) {
      addToast(perm.message || 'Action non autorisée', 'error');
      return;
    }
    setShowDeleteConfirm(true);
  };

  const confirmDeleteAgent = async () => {
    if (!agent) return;
    const wasDeactivated = agent.statut === 'desactive';
    try {
      await deleteAgent(agent.id);
      addToast('Profil archivé avec succès', 'success');
      setShowDeleteConfirm(false);
      navigate(wasDeactivated ? '/profils?tab=desactives' : '/profils');
    } catch (err) {
      console.error('Error deleting agent:', err);
      addToast("Erreur lors de l'archivage du profil", 'error');
    }
  };

  // Fetch all demandes when Postuler modal opens
  useEffect(() => {
    if (!showPostulerModal) return;
    setDemandesLoading(true);
    getDemandes({ no_page: 'true' })
      .then(res => {
        const data = res.data;
        setAllDemandes(Array.isArray(data?.results) ? data.results : (Array.isArray(data) ? data : []));
      })
      .catch(console.error)
      .finally(() => setDemandesLoading(false));
  }, [showPostulerModal]);

  const handleEnvoyerProfil = async () => {
    if (!agent || !selectedDemande) return;
    setSending(true);
    try {
      await sendProfilToDemande(selectedDemande.id, agent.id);
      addToast(`Profil envoyé pour la demande #${selectedDemande.id} avec succès !`, 'success');
      setShowPostulerModal(false);
      setSelectedDemande(null);
      setDemandesSearch('');
    } catch (err) {
      console.error(err);
      addToast("Erreur lors de l'envoi du profil.", 'error');
    } finally {
      setSending(false);
    }
  };

  const getPaymentUiValue = (statutPaiement: string, facturationAnnulee: boolean): string => {
    if (facturationAnnulee) return 'facturation_annulee';
    if (statutPaiement === 'integral') return 'paye';
    if (statutPaiement === 'acompte') return 'paiement_en_attente';
    if (statutPaiement === 'partiel') return 'paiement_partiel';
    return 'non_confirme';
  };

  const getStatutBadge = (statut: string, cao?: boolean) => {
    return renderStatusBadge(statut, cao);
  };

  const renderPaymentStatus = (demande: any, sourceData: any) => {
    const facturation = demande.formulaire_data?.facturation || {};
    let rawStatutPaiementUi = facturation.statut_paiement_ui || sourceData.paiement_client_statut;
    
    if (facturation.facturation_annulee === true) {
      rawStatutPaiementUi = 'facturation_annulee';
    } else if (demande.statut === 'annule') {
      rawStatutPaiementUi = 'intervention_annulee';
    } else if (demande.cao === 'reporte') {
      rawStatutPaiementUi = 'reporte';
    } else if (!rawStatutPaiementUi) {
      rawStatutPaiementUi = (demande.statut_paiement === 'integral' ? 'paye' : demande.statut_paiement === 'acompte' ? 'paiement_en_attente' : demande.statut_paiement === 'partiel' ? 'paiement_partiel' : 'non_paye');
    }
    
    return renderPaymentStatusBadge(rawStatutPaiementUi);
  };

  const formatAction = (log: any) => {
    const { action, extra_data } = log;
    if (action === 'envoyer_profil' || (typeof action === 'string' && action.startsWith('envoyer_profil:'))) {
      const demandId = extra_data?.object_id || log.object_id;
      const clientName = extra_data?.client_name || 'Client';
      return `Profil envoyé pour la demande #${demandId} — ${clientName}`;
    }
    if (action === 'Mission créée') {
      return `Mission créée pour la demande #${extra_data?.demande_id} — ${extra_data?.client_name || 'Client'}`;
    }
    if (action === 'Feedback reçu') {
      return `Note de ${extra_data?.note}/5 reçue — ${extra_data?.client_name || 'Client'}`;
    }
    return action;
  };

  const filteredHistory = history.filter(log => {
    if (!historySearch) return true;
    const q = historySearch.toLowerCase();
    const actionDesc = formatAction(log).toLowerCase();
    return actionDesc.includes(q) || (log.user_name || '').toLowerCase().includes(q);
  });

  const filteredDemandes = allDemandes.filter(d => {
    // Exclure les demandes "en attente" ou déjà traitées/terminées
    if (d.statut === 'en_attente' || d.statut === 'pres_terminee' || d.statut === 'termine') return false;
    
    const facturation = d.formulaire_data?.facturation || {};
    const statutUi = facturation.statut_paiement_ui || d.statut_paiement_ui || getPaymentUiValue(d.statut_paiement || 'non_paye', Boolean(facturation.facturation_annulee));
    
    const isAnnule = d.statut === 'annule' || statutUi === 'facturation_annulee' || facturation.facturation_annulee;
    if (isAnnule) {
      const profilSeraPaye = d.profil_sera_paye !== undefined ? Boolean(d.profil_sera_paye) : Boolean(facturation.profil_sera_paye);
      if (profilSeraPaye) {
        let allProfilesPaid = false;
        const parts = d.parts_repartition || facturation.parts_repartition || d.formulaire_data?.parts_repartition || [];
        if (Array.isArray(parts) && parts.length > 0) {
          allProfilesPaid = parts.every((p: any) => p.part_profil_versee);
        } else {
          allProfilesPaid = Boolean(facturation.part_profil_versee);
        }
        if (!allProfilesPaid) {
          if (!demandesSearch) return true;
          const q = demandesSearch.toLowerCase();
          return (
            String(d.id).includes(q) ||
            (d.client_name || '').toLowerCase().includes(q) ||
            (d.service || '').toLowerCase().includes(q) ||
            (d.client_phone || '').includes(q)
          );
        }
      }
      return false;
    }

    if (statutUi === 'paye') return false;

    if (!demandesSearch) return true;
    const q = demandesSearch.toLowerCase();
    return (
      String(d.id).includes(q) ||
      (d.client_name || '').toLowerCase().includes(q) ||
      (d.service || '').toLowerCase().includes(q) ||
      (d.client_phone || '').includes(q)
    );
  });

  const handleSaveNotes = async () => {
    if (!agent) return;
    const perm = checkPermission(user, 'edit_candidat');
    if (!perm.allowed) {
      addToast(perm.message || 'Action non autorisée', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateAgent(agent.id, { recruiter_notes: recruiterNotes } as any);
      addToast('Remarques enregistrées avec succès !', 'success');
    } catch (err) {
      console.error(err);
      addToast('Erreur lors de l\'enregistrement des remarques.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return '—';
    const birth = new Date(birthDate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return `${age} ans`;
  };

  const money = (value: number): string => `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)} DH`;

  const toNumber = (value: unknown): number => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };

    const financeStats = useMemo(() => {
    let totalCa = 0;
    let cumulProfil = 0;
    let profilDoitAgence = 0;
    let agenceDoitProfil = 0;
    let nombreMissions = 0;
    let totalPerte = 0;
    let nbAnnulees = 0;

    if (!agent) return { totalCa: 0, cumulProfil: 0, nombreMissions: 0, profilDoitAgence: 0, agenceDoitProfil: 0, totalPerte: 0, nbAnnulees: 0 };


    const processItem = (sourceData: any, isMission: boolean) => {
      const demande = isMission ? sourceData.demande_detail || {} : sourceData;
      const facturation = demande.formulaire_data?.facturation || {};

      let partsRep: any[] = Array.isArray(facturation.parts_repartition) ? facturation.parts_repartition : (Array.isArray(demande.parts_repartition) ? demande.parts_repartition : []);
      let hasExplicitParts = true;
      if ((!partsRep || partsRep.length === 0) && demande.profils_envoyes && demande.profils_envoyes.length > 0) {
        hasExplicitParts = false;
        const count = demande.profils_envoyes.length;
        const partProfil = Number(facturation.part_profil ?? 0);
        const defaultAmount = partProfil / count;
        partsRep = demande.profils_envoyes.map((p: any, idx: number) => ({
          profile_id: p.id,
          amount: defaultAmount,
          is_delegate: idx === 0,
        }));
      }

      // Check if this agent is assigned to this mission
      let myPart: any = null;
      if (partsRep.length > 0) {
        myPart = partsRep.find((p: any) => Number(p.profile_id) === agent.id);
      } else {
        const agentId = Number(sourceData.agent_id || sourceData.agent || demande.agent_id || demande.agent);
        if (agentId === agent.id) {
          myPart = {
            profile_id: agent.id,
            amount: Number(facturation.part_profil ?? 0),
            is_delegate: true
          };
        }
      }

      if (!myPart) {
        // This agent is not on this mission, skip it completely!
        return;
      }

      // Detection of cancellation compensation
      const isAnnule = demande.statut === 'annule' || 
                       (isMission && sourceData.statut === 'annulee') ||
                       facturation.facturation_annulee === true || 
                       sourceData.paiement_client_statut === 'facturation_annulee';

      const partProfilVersee = isMission 
        ? (sourceData.part_profil_versee || sourceData.part_agence_reversee || false)
        : (facturation.part_profil_versee || facturation.part_agence_reversee || false);

      if (isAnnule) {
        nbAnnulees += 1;

        // Calculate the total compensation for this mission
        const compensationGlobal = Number(
          sourceData.montant_agence_doit_profil || 
          sourceData.montant_profil_annulation || 
          facturation.montant_profil_annulation ||
          facturation.montant_agence_doit_profil ||
          facturation.part_profil || 
          0
        );

        // Calculate this profile's portion
        let compensation = 0;
        if (partsRep.length > 0) {
          const portion = Number(myPart.amount || 0);
          const totalProfilsAmount = partsRep.reduce((s: number, p: any) => s + Number(p.amount || 0), 0) || 1;
          const ratio = portion / totalProfilsAmount;
          compensation = compensationGlobal * ratio;
        } else {
          compensation = compensationGlobal;
        }

        totalPerte += compensation;

        // If the compensation has already been paid, it's part of the profil's net income
        // If not, it's still owed by the agency
        if (compensation > 0) {
          if (partProfilVersee) {
            cumulProfil += compensation;
          } else {
            agenceDoitProfil += compensation;
          }
        }
        nombreMissions += 1;
        return;
      }

      const rawStatutPaiementUi =
        facturation.statut_paiement_ui ||
        sourceData.paiement_client_statut ||
        (demande.statut_paiement === 'integral' ? 'paye' :
          demande.statut_paiement === 'acompte' ? 'paiement_en_attente' :
            demande.statut_paiement === 'partiel' ? 'paiement_partiel' :
              'non_paye');
      let encaissePar = (sourceData.encaisse_par === 'profil' || demande.mode_paiement === 'sur_place') ? 'Profil' : 'Agence';
      if (['profil_paye_client', 'Profil payé / Client'].includes(rawStatutPaiementUi)) encaissePar = 'Profil';
      else if (['agence_payee_client', 'Agence payée / Client'].includes(rawStatutPaiementUi)) encaissePar = 'Agence';
      else if (['paye', 'integral', 'effectue'].includes(rawStatutPaiementUi)) {
        if (sourceData.part_agence_reversee || facturation.part_agence_reversee) encaissePar = 'Profil';
        else if (sourceData.part_profil_versee || facturation.part_profil_versee) encaissePar = 'Agence';
      }

      const reglementInterne = partProfilVersee ? 'Réglé' : 'Non réglé';
      const isPaidOrPartiel = !['non_paye', 'non_confirme', 'en_attente'].includes(rawStatutPaiementUi);
      const partAgenceGlobal = Number(demande.part_agence ?? facturation.part_agence ?? 0);
      const isConfirmed = demande.statut !== 'en_attente';

      const amount = Number(myPart.amount);
      const isDelegate = myPart === (partsRep.find((p: any) => p.is_delegate) || partsRep[0]);

      nombreMissions += 1;
      // Partage équitable du CA total généré entre tous les profils affectés
      let demandPrice = Number(demande.prix ?? 0);
      const subId = demande.parent_demande || demande.parent_demande_id || (demande.frequency === 'abonnement' ? demande.id : null);
      if (subId) {
        const activeCount = activeSubscriptionCounts.get(subId) || 1;
        demandPrice = demandPrice / activeCount;
      }
      const sharedCa = demandPrice / (partsRep.length || 1);
      totalCa += sharedCa;
      if (isConfirmed && hasExplicitParts) {
        cumulProfil += amount;
      }

      const isVirEsp = (demande.mode_paiement === 'virement_especes' || facturation.mode_paiement === 'virement_especes' || rawStatutPaiementUi === 'paiement_partiel');
      if (isVirEsp && reglementInterne !== 'Réglé' && isConfirmed) {
        const agenceDoit = Number(sourceData.montant_agence_doit_profil ?? demande.montant_agence_doit_profil ?? facturation.montant_agence_doit_profil ?? 0);
        const profilDoit = Number(sourceData.montant_profil_doit_agence ?? demande.montant_profil_doit_agence ?? facturation.montant_profil_doit_agence ?? 0);
        if (agenceDoit > 0) {
          agenceDoitProfil += agenceDoit;
        }
        if (profilDoit > 0 && isDelegate) {
          profilDoitAgence += profilDoit;
        }
      } else if (encaissePar === 'Agence' && reglementInterne !== 'Réglé' && isPaidOrPartiel && isConfirmed && hasExplicitParts) {
        agenceDoitProfil += amount;
      } else if (encaissePar === 'Profil' && reglementInterne !== 'Réglé' && isDelegate && isPaidOrPartiel && isConfirmed && hasExplicitParts) {
        profilDoitAgence += partAgenceGlobal;
      }
    };

    // Traiter les missions
    const missionDemandeIds = new Set();
    missions.forEach(m => {
      if (m.demande_detail?.id) missionDemandeIds.add(String(m.demande_detail.id));
      processItem(m, true);
    });

    // Traiter l'historique non couvert par les missions
    historyDemandes.forEach(d => {
      if (!missionDemandeIds.has(String(d.id))) {
        processItem(d, false);
      }
    });

    return { totalCa, cumulProfil, nombreMissions, profilDoitAgence, agenceDoitProfil, totalPerte, nbAnnulees };
  }, [agent, missions, historyDemandes, activeSubscriptionCounts]);

  const formatMissionStatus = (status?: string): string => {
    const map: Record<string, string> = {
      en_attente: 'En attente',
      confirmee: 'Confirmée',
      en_cours: 'Nouveau besoin',
      terminee: 'Terminée',
      annulee: 'Annulée',
    };
    return map[status || ''] || status || '—';
  };

  const handleDownload = async (url: string, baseName?: string) => {
    if (!url) return;
    try {
      const parsed = new URL(url, window.location.origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return;
      }
      const host = parsed.hostname.toLowerCase();
      const isLocalOrSameOrigin =
        host === window.location.hostname.toLowerCase() ||
        host === 'localhost' ||
        host === '127.0.0.1';
      // Si c'est une URL absolue externe, on l'ouvre directement de manière sécurisée
      if ((url.startsWith('http://') || url.startsWith('https://')) && !isLocalOrSameOrigin) {
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
        return;
      }
      const { blobUrl, mimeType } = await fetchSecureDocBlob(url);
      
      // Déterminer l'extension
      let extension = '';
      if (mimeType.includes('pdf')) extension = '.pdf';
      else if (mimeType.includes('image/jpeg')) extension = '.jpg';
      else if (mimeType.includes('image/png')) extension = '.png';
      else if (mimeType.includes('image/webp')) extension = '.webp';
      else if (mimeType.includes('image')) extension = '.jpg';

      // Téléchargement forcé
      const a = document.createElement('a');
      a.href = blobUrl;
      const fileName = baseName ? (baseName.endsWith(extension) ? baseName : `${baseName}${extension}`) : (url.split('/').pop() || 'document');
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error('Download error:', err);
      const finalUrl = (url.startsWith('/') && !url.startsWith('//')) ? `${API_URL}${url}` : toSameOriginApiUrl(url);
      if (finalUrl.startsWith('http://') || finalUrl.startsWith('https://')) {
        window.open(finalUrl, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const getMediaIcon = (url?: string, defaultIcon?: React.ReactNode) => {
    if (!url) return defaultIcon;
    const ext = url.split('?')[0].split('.').pop()?.toLowerCase();
    if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext || '')) {
      return <Image size={40} color={C.teal} />;
    }
    return defaultIcon;
  };

  const combinedHistorique = useMemo(() => {
    const list: any[] = [];
    const missionDemandeIds = new Set(missions.map(m => m.demande_detail?.id).filter(Boolean));

    missions.forEach(m => list.push({ type: 'mission', data: m }));
    historyDemandes.forEach(d => {
      if (!missionDemandeIds.has(d.id)) {
        list.push({ type: 'demande', data: d });
      }
    });

    list.sort((a, b) => {
      const getD = (item: any) => {
        if (item.type === 'mission') return item.data.demande_detail?.date_intervention || item.data.date_debut || item.data.created_at;
        return item.data.date_intervention || item.data.created_at;
      };
      const dA = new Date(getD(a)).getTime() || 0;
      const dB = new Date(getD(b)).getTime() || 0;
      return dB - dA;
    });
    return list;
  }, [missions, historyDemandes]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <div className="spinner" />
    </div>
  );

  if (!agent) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: '#94a3b8', fontSize: 18 }}>
      Profil introuvable.
    </div>
  );

  return (
    <div style={{ background: '#F8F9FA', minHeight: '100vh', paddingBottom: 64, fontFamily: 'Inter, sans-serif' }}>

      {/* ══════════════ HEADER ══════════════ */}
      <div style={{
        background: 'white', borderBottom: '1px solid #e2e8f0',
        padding: '12px 0', position: 'sticky', top: 0, zIndex: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} className="flex-wrap gap-4">
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <button
              onClick={() => navigate(agent?.statut === 'desactive' ? '/profils?tab=desactives' : '/profils')}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 16px', background: 'white',
                border: '1px solid #e2e8f0', borderRadius: 8,
                color: '#475569', fontSize: 14, fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.2s',
              }}
            >
              <ArrowLeft size={16} /> Retour
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {agent.photo ? (
                <img
                  src={agent.photo}
                  alt={`${agent.first_name || ''} ${agent.last_name || ''}`}
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 14,
                    objectFit: 'cover',
                    border: '2px solid #e2e8f0',
                    flexShrink: 0,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
                  }}
                />
              ) : (
                <div style={{
                  width: 52, height: 52, borderRadius: 14,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'white', fontSize: 18, fontWeight: 700,
                  backgroundColor: C.teal,
                  flexShrink: 0,
                  boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
                }}>
                  {`${agent.first_name?.[0] || ''}${agent.last_name?.[0] || ''}`.toUpperCase() || (agent.last_name || 'P')[0].toUpperCase()}
                </div>
              )}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1a202c', margin: 0 }}>
                    {agent.last_name} {agent.first_name}
                  </h1>
                  {agent.average_rating !== undefined && agent.average_rating !== null && (
                    <Badge bg="#FEF3C7" color="#D97706" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Star size={12} fill="#D97706" /> {agent.average_rating}/5
                    </Badge>
                  )}
                  <span className={`badge ${
                    agent.statut === 'nouveau' ? 'badge-blue' :
                    agent.statut === 'active' ? 'badge-lime' :
                    agent.statut === 'blacklist' ? 'badge-red' :
                    agent.statut === 'stand_by' ? 'badge-orange' :
                    agent.statut === 'en_conge' ? 'badge-purple' :
                    agent.statut === 'malade' ? 'badge-red' :
                    agent.statut === 'desactive' ? 'badge-gray' :
                    'badge-gray'
                  }`} style={{ fontSize: '11px', padding: '2px 10px', fontWeight: 700, borderRadius: 99 }}>
                    {agent.statut === 'nouveau' ? 'Nouveau' :
                     agent.statut === 'active' ? 'Active (Binômage)' :
                     agent.statut === 'blacklist' ? 'Blacklisté' :
                     agent.statut === 'stand_by' ? `Stand by (${agent.standby_days || 0}j)` :
                     agent.statut === 'en_conge' ? 'En congé' :
                     agent.statut === 'malade' ? 'Malade' :
                     agent.statut === 'desactive' ? 'Désactivé' :
                     agent.statut || 'Nouveau'}
                  </span>
                  
                  <span className={`badge ${
                    agent.disponibilite_intervention === 'disponible' ? 'badge-lime' :
                    agent.disponibilite_intervention === 'occupee' ? 'badge-orange' :
                    'badge-red'
                  }`} style={{ 
                    fontSize: '11px', 
                    padding: '2px 10px',
                    fontWeight: 700,
                    borderRadius: 99,
                    backgroundColor: agent.disponibilite_intervention === 'occupee' ? '#f59e0b' : undefined,
                    color: agent.disponibilite_intervention === 'occupee' ? 'white' : undefined,
                  }}>
                    {agent.disponibilite_intervention === 'disponible' ? 'Disponible' :
                     agent.disponibilite_intervention === 'occupee' ? 'Occupé (Mission)' :
                     'Non disponible'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>
                    {agent.poste === 'femme_menage' ? 'Femme de ménage' :
                      agent.poste === 'garde_malade' ? 'Garde malade' :
                        agent.poste === 'auxiliaire_vie' ? 'Auxiliaire de vie' :
                          agent.poste === 'nounou' ? 'Nounou' : agent.poste}
                  </span>
                  <span style={{ color: '#e2e8f0' }}>•</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>{agent.phone}</span>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }} className="flex-wrap">
            {hasPermission(user, 'modifier_agents') && (
              <button
                onClick={() => {
                  const perm = checkPermission(user, 'edit_candidat');
                  if (!perm.allowed) {
                    addToast(perm.message || 'Action non autorisée', 'error');
                    return;
                  }
                  setShowEditModal(true);
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 18px', border: '1px solid #e2e8f0',
                  borderRadius: 8, background: 'white', color: '#475569',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                }}
              >
                <FileText size={16} color={C.teal} /> Éditer
              </button>
            )}
            {agent.statut === 'desactive' && hasPermission(user, 'modifier_agents') && (
              <button
                onClick={() => setShowReactivateConfirm(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 20px',
                  backgroundColor: '#059669',
                  color: 'white',
                  borderRadius: 8, border: 'none', fontWeight: 700,
                  fontSize: 14, cursor: 'pointer',
                }}
                title="Réactiver ce compte"
              >
                <RotateCcw size={16} /> Réactiver le compte
              </button>
            )}
            {agent.statut !== 'desactive' && (hasPermission(user, 'postuler_demande') || hasPermission(user, 'modifier_agents')) && (
              <button
                onClick={() => {
                  setShowPostulerModal(true);
                  setSelectedDemande(null);
                  setDemandesSearch('');
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 20px',
                  backgroundColor: C.teal,
                  color: 'white',
                  borderRadius: 8, border: 'none', fontWeight: 700,
                  fontSize: 14, cursor: 'pointer',
                }}
                title="Postuler à une demande"
              >
                <PlusCircle size={16} /> Postuler
              </button>
            )}
            {agent.statut !== 'desactive' && (hasPermission(user, 'blacklister_agents') || hasPermission(user, 'mettre_standby_profil')) && (
              <div className="pause-dropdown-container relative" style={{ display: 'inline-block' }}>
                <button
                  onClick={() => setShowPauseDropdown(!showPauseDropdown)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '8px 18px',
                    border: '1px solid #FEB2B2',
                    borderRadius: 8,
                    background: '#FFF5F5',
                    color: '#C53030',
                    fontSize: 14, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  <Pause size={16} />
                  Mise en pause
                </button>

                {showPauseDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      right: 0,
                      marginTop: '4px',
                      width: '150px',
                      backgroundColor: 'white',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                      zIndex: 100,
                      overflow: 'hidden',
                    }}
                  >
                    {hasPermission(user, 'blacklister_agents') && (
                      <button
                        onClick={() => {
                          setShowPauseDropdown(false);
                          handleToggleBlacklist();
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          width: '100%',
                          padding: '10px 14px',
                          border: 'none',
                          background: 'none',
                          textAlign: 'left',
                          fontSize: '13px',
                          color: '#334155',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <ShieldAlert size={14} className="text-red-500" />
                        <span>{agent.is_blacklisted ? 'Déblacklister' : 'Blacklisté'}</span>
                      </button>
                    )}
                    {hasPermission(user, 'mettre_standby_profil') && (
                      <button
                        onClick={() => {
                          setShowPauseDropdown(false);
                          handleTogglePause();
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          width: '100%',
                          padding: '10px 14px',
                          border: 'none',
                          background: 'none',
                          textAlign: 'left',
                          fontSize: '13px',
                          color: '#334155',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <Pause size={14} className="text-amber-500" />
                        <span>{agent.statut === 'stand_by' ? 'Reprendre' : 'Stand-by'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {!agent.is_blacklisted && hasPermission(user, 'supprimer_profil') && (
              <button
                onClick={handleDeleteAgentClick}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '8px 14px',
                  border: '1px solid #fecaca',
                  borderRadius: 8,
                  background: 'white',
                  color: '#dc2626',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                }}
                title="Supprimer le profil"
              >
                <Trash2 size={16} /> Supprimer
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 24px' }}>

        {agent.statut === 'desactive' && (
          <div style={{
            marginBottom: 20,
            padding: '14px 18px',
            borderRadius: 12,
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            color: '#334155',
            fontSize: 13.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}>
            <div>
              <strong>Compte désactivé :</strong> ce profil est retiré de la liste active/publique, sa disponibilité d'intervention est définie sur <strong>« Non disponible »</strong> et il est archivé dans l'onglet <strong>« Comptes désactivés »</strong>.
            </div>
          </div>
        )}

        {/* ── 1. Informations du profil ── */}
        <Accordion title="Informations du profil" icon={<User size={18} />} isOpen={openSections.info} onToggle={() => toggle('info')} color={C.teal}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px 32px' }}>
            <InfoField label="DATE D'ENREGISTREMENT" value={agent.registration_date ? new Date(agent.registration_date).toLocaleDateString('fr-FR') : undefined} />
            <InfoField label="NOM" value={agent.last_name} />
            <InfoField label="PRÉNOM" value={agent.first_name} />
            <InfoField label="SEXE" value={agent.gender === 'femme' ? 'Femme' : 'Homme'} />
            <InfoField label="DATE DE NAISSANCE" value={agent.birth_date ? new Date(agent.birth_date).toLocaleDateString('fr-FR') : undefined} />
            <InfoField label="ÂGE" value={calculateAge(agent.birth_date)} />
            <InfoField label="CIN" value={agent.cin} />
            <InfoField label="TÉLÉPHONE" value={agent.phone} />
            <InfoField label="WHATSAPP" value={agent.whatsapp} />
            <InfoField label="VILLE" value={agent.city} />
            <InfoField label="QUARTIER" value={agent.neighborhood} />
            <InfoField label="NATIONALITÉ" value={agent.nationality} />
            <InfoField label="SITUATION MATRIMONIALE" value={agent.situation} />
            <InfoField label="ENFANTS" value={agent.has_children ? 'Oui' : 'Non'} />
            <InfoField label="LANGUES" value={agent.languages?.join(', ')} />
            <InfoField label="EXPÉRIENCE TOTALE" value={`${agent.experience_years} an(s) ${agent.experience_months} mois`} />
            <InfoField label="TYPE DE PROFIL" value={agent.type_profil} />
            <InfoField label="CATÉGORIE" value={agent.categorie === 'interne' ? 'Interne' : 'Externe'} />
            <InfoField label="SAIT LIRE ET ÉCRIRE" value={agent.can_read_write ? 'Oui' : 'Non'} />
            <InfoField label="MALADIE / HANDICAP" value={agent.health_issues} />
            <InfoField label="PRÉSENTATION PHYSIQUE" value={agent.physical_appearance} />
            <InfoField label="CORPULENCE" value={agent.corpulence} />
            <InfoField label="ALLERGIE AUX ANIMAUX" value={agent.allergy_animals ? 'Oui' : 'Non'} />
            <InfoField label="POINTURE DE CHAUSSURES" value={agent.shoe_size} />
            <InfoField label="FUME" value={agent.is_smoking ? 'Oui' : 'Non'} />
            {agent.statut === 'stand_by' && (
              <InfoField label="STANDBY JUSQU'AU" value={agent.standby_until ? new Date(agent.standby_until).toLocaleDateString('fr-FR') : 'Non définie'} />
            )}
            {agent.statut === 'en_conge' && (
              <InfoField label="CONGÉ DE / À" value={agent.leave_start && agent.leave_end ? `${new Date(agent.leave_start).toLocaleDateString('fr-FR')} au ${new Date(agent.leave_end).toLocaleDateString('fr-FR')}` : 'Non définie'} />
            )}
          </div>

          <div style={{ marginTop: 24 }}>
            <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
              CALENDRIER DE DISPONIBILITÉ
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12, marginBottom: 20 }}>
              {['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].map(day => {
                const dayData = agent.availability_calendar?.[day];
                const active = dayData?.active;
                return (
                  <div key={day} style={{ 
                    padding: '12px', 
                    borderRadius: 10, 
                    border: '1px solid',
                    borderColor: active ? '#b7d9c6' : '#e2e8f0',
                    background: active ? '#f0fff4' : '#f8fafc',
                    textAlign: 'center',
                    opacity: active ? 1 : 0.6,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{ fontWeight: 700, fontSize: 13, textTransform: 'capitalize', color: active ? '#2f855a' : '#64748b' }}>
                      {day}
                    </div>
                    <div style={{ fontSize: 11, marginTop: 4, fontWeight: 600, color: active ? '#276749' : '#94a3b8' }}>
                      {active ? `${dayData.start} - ${dayData.end}` : 'Non disponible'}
                    </div>
                  </div>
                );
              })}
            </div>

            <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
              DISPONIBILITÉS ADDITIONNELLES
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {agent.avail_emergencies && <Badge bg="#EBF8FF" color="#2B6CB0">Urgences</Badge>}
              {agent.avail_evening && <Badge bg="#FAF5FF" color="#6B46C1">Soirée (après 18h)</Badge>}
              {agent.avail_holidays && <Badge bg="#FFF5F5" color="#C53030">Jours fériés</Badge>}
              {!agent.avail_emergencies && !agent.avail_evening && !agent.avail_holidays && (
                <span style={{ fontSize: 13, fontStyle: 'italic', color: '#94a3b8' }}>Aucune</span>
              )}
            </div>
          </div>

          {/* Expériences section (like the screenshot) */}
          <div style={{ marginTop: 32 }}>
            <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16 }}>
              EXPÉRIENCES
            </p>
            <div style={{ padding: 20, background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
              {/* This would be a map over agent.experiences if they were passed separately, 
                  but in the screenshot it shows a specialized list */}
              <div style={{ fontSize: 15, fontWeight: 700, color: '#1e293b', marginBottom: 12 }}>Femme de ménage</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {['Hôtel', 'Faire le lit', 'Laver le sol', 'Nettoyer les vitres', 'Ranger les placards'].map(task => (
                  <span key={task} style={{ padding: '4px 12px', background: '#ecfdf5', color: '#065f46', borderRadius: 6, fontSize: 12, fontWeight: 500 }}>{task}</span>
                ))}
                <span style={{ padding: '4px 12px', background: '#ecfdf5', color: '#065f46', borderRadius: 6, fontSize: 12, fontWeight: 500 }}>...</span>
              </div>
            </div>
          </div>
        </Accordion>

        {/* ── 2. Remarque du recruteur ── */}
        <Accordion title="Remarque du recruteur" icon={<MessageSquare size={18} />} isOpen={openSections.notes} onToggle={() => toggle('notes')} color={C.sage}>
          <textarea
            style={{ width: '100%', minHeight: 120, padding: 16, border: '1px solid #e2e8f0', borderRadius: 12, fontSize: 14, outline: 'none', marginBottom: 16, resize: 'vertical' }}
            value={recruiterNotes}
            onChange={(e) => setRecruiterNotes(e.target.value)}
            placeholder="Saisir une remarque sur ce profil..."
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={handleSaveNotes}
              disabled={saving}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 20px', background: C.teal, color: 'white',
                border: 'none', borderRadius: 8, fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1,
              }}
            >
              <ClipboardCheck size={18} />
              Enregistrer
            </button>
          </div>
        </Accordion>

        {/* ── 3. Média ── */}
        {hasPermission(user, 'consulter_docs_confidentiels') && (
          <Accordion title="Média" icon={<Eye size={18} />} isOpen={openSections.media} onToggle={() => toggle('media')} color={C.teal}>
            <div className="media-layout-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 20 }}>
              {[
                { label: 'PHOTO DE PROFIL 1', file: agent.photo, isImage: true, name: 'Photo1' },
                { label: 'PHOTO DE PROFIL 2', file: agent.photo2, isImage: true, name: 'Photo2' },
                { label: 'CIN RECTO', file: agent.cin_file, isImage: false, name: 'CIN_Recto' },
                { label: 'CIN VERSO', file: agent.cin_verso_file, isImage: false, name: 'CIN_Verso' },
                { label: 'ATTESTATION', file: agent.attestation_file, isImage: false, name: 'Attestation' },
                { label: 'FICHE ANTROPOMÉTRIQUE', file: agent.fiche_antropometrique, isImage: false, name: 'Fiche_Antropometrique' },
              ].map(({ label, file, isImage, name }) => (
                <div key={label} style={{ textAlign: 'center', position: 'relative' }}>
                  <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</p>
                  <div style={{ width: 130, height: 130, margin: '0 auto 16px', background: '#f1f5f9', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                    {isImage ? (
                      file ? <img src={file} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <User size={40} color="#cbd5e1" />
                    ) : (
                      getMediaIcon(file, <FileText size={40} color={file ? C.teal : "#cbd5e1"} />)
                    )}
                    {file && (
                      <div style={{ position: 'absolute', top: 5, right: 5, background: '#10B981', color: 'white', borderRadius: '50%', padding: 2, display: 'flex', border: '2px solid white' }}>
                        <CheckCircle size={12} />
                      </div>
                    )}
                  </div>
                  <button disabled={!file} onClick={() => file && handleDownload(file, `${name}_${agent.full_name || agent.id}`)} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 auto', padding: '6px 14px', border: '1px solid #e2e8f0', borderRadius: 8, background: 'white', color: file ? '#475569' : '#cbd5e1', fontSize: 12, fontWeight: 700, cursor: file ? 'pointer' : 'not-allowed' }}>
                    <Download size={12} /> {file ? 'Télécharger' : 'Indisponible'}
                  </button>
                </div>
              ))}
            </div>
          </Accordion>
        )}

        {/* ── 3 bis. Autorisations d'image & portraits (CNDP-08 / CNDP-09) ── */}
        <Accordion
          title="Autorisations d’image & portraits (CNDP)"
          icon={<Image size={18} />}
          isOpen={Boolean(openSections.consents)}
          onToggle={() => toggle('consents')}
          color={C.teal}
        >
          <p style={{ fontSize: 13, color: '#475569', marginTop: 0, marginBottom: 16 }}>
            La photo de <strong>fiche de mission</strong> (client affecté uniquement) est strictement distincte des{' '}
            <strong>4 autorisations de portraits publics</strong> (site web, publications organiques, campagnes publicitaires, imprimés).
          </p>

          {/* Photo de fiche de mission (CNDP-08) */}
          <div style={{
            padding: '14px 16px',
            borderRadius: 10,
            border: '1px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            marginBottom: 16,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={consentForm.consent_mission_photo}
                onChange={(e) => setConsentForm((prev) => ({ ...prev, consent_mission_photo: e.target.checked }))}
                style={{ width: 18, height: 18 }}
              />
              <span>Photo autorisée sur la fiche de mission (client affecté)</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#64748b' }}>
              {agent.consent_mission_photo_revoked_at && (
                <span style={{ color: '#b91c1c', fontWeight: 600 }}>
                  Révoquée le {new Date(agent.consent_mission_photo_revoked_at).toLocaleDateString('fr-FR')}
                </span>
              )}
              {agent.consent_mission_photo && (
                <button
                  type="button"
                  disabled={consentSaving}
                  onClick={() => handleRevokeImageConsent('mission_photo', 'Photo fiche de mission')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #fca5a5',
                    backgroundColor: '#fef2f2',
                    color: '#b91c1c',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Révoquer
                </button>
              )}
            </div>
          </div>

          {/* 4 autorisations portraits publics séparées (CNDP-09) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 16 }}>
            {(
              [
                {
                  key: 'consent_public_site' as const,
                  expKey: 'consent_public_site_expires_at' as const,
                  revokedAt: agent.consent_public_site_revoked_at,
                  channel: 'public_site' as const,
                  label: '1. Site web (agencemenage.ma)',
                },
                {
                  key: 'consent_public_organic' as const,
                  expKey: 'consent_public_organic_expires_at' as const,
                  revokedAt: agent.consent_public_organic_revoked_at,
                  channel: 'public_organic' as const,
                  label: '2. Publications organiques (réseaux)',
                },
                {
                  key: 'consent_public_paid_ads' as const,
                  expKey: 'consent_public_paid_ads_expires_at' as const,
                  revokedAt: agent.consent_public_paid_ads_revoked_at,
                  channel: 'public_paid_ads' as const,
                  label: '3. Campagnes publicitaires payantes',
                },
                {
                  key: 'consent_public_print' as const,
                  expKey: 'consent_public_print_expires_at' as const,
                  revokedAt: agent.consent_public_print_revoked_at,
                  channel: 'public_print' as const,
                  label: '4. Supports imprimés / brochures',
                },
              ]
            ).map((item) => (
              <div
                key={item.key}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: '#1e293b', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={consentForm[item.key]}
                    onChange={(e) => setConsentForm((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    style={{ width: 16, height: 16 }}
                  />
                  <span>{item.label}</span>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#64748b' }}>
                  <span>Échéance (optionnelle)</span>
                  <input
                    type="date"
                    value={consentForm[item.expKey]}
                    onChange={(e) => setConsentForm((prev) => ({ ...prev, [item.expKey]: e.target.value }))}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      fontSize: 12,
                      color: '#334155',
                    }}
                  />
                </label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                  <span style={{ fontSize: 11, color: item.revokedAt ? '#b91c1c' : '#64748b' }}>
                    {item.revokedAt
                      ? `Retiré le ${new Date(item.revokedAt).toLocaleDateString('fr-FR')}`
                      : agent[item.key]
                        ? 'Actif'
                        : 'Non autorisé'}
                  </span>
                  {agent[item.key] && (
                    <button
                      type="button"
                      disabled={consentSaving}
                      onClick={() => handleRevokeImageConsent(item.channel, item.label)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: '1px solid #fca5a5',
                        backgroundColor: '#fef2f2',
                        color: '#b91c1c',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Retirer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              disabled={consentSaving}
              onClick={handleSaveImageConsents}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 18px',
                borderRadius: 10,
                border: 'none',
                backgroundColor: C.teal,
                color: 'white',
                fontSize: 13,
                fontWeight: 700,
                cursor: consentSaving ? 'not-allowed' : 'pointer',
                opacity: consentSaving ? 0.6 : 1,
              }}
            >
              <ClipboardCheck size={16} />
              {consentSaving ? 'Enregistrement…' : 'Enregistrer les autorisations'}
            </button>
          </div>
        </Accordion>

        {/* ── 4. Solde financier ── */}
        <Accordion title="Solde financier" icon={<ArrowLeft size={18} />} isOpen={openSections.finance} onToggle={() => toggle('finance')} color={C.tan}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            <FinancialCard label="TOTAL CA GÉNÉRÉ" value={money(financeStats.totalCa)} color="#f1f5f9" textColor="#1e293b" />
            <FinancialCard label="NOMBRE DE MISSIONS" value={String(financeStats.nombreMissions)} color="#f1f5f9" textColor="#1e293b" />
            <FinancialCard
              label="LE PROFIL DOIT À L'AGENCE"
              value={financeStats.profilDoitAgence > 0 ? money(financeStats.profilDoitAgence) : '—'}
              color="#FFF5F5"
              textColor="#C53030"
              subtext="Part agence non reversée"
            />
            <FinancialCard
              label="L'AGENCE DOIT AU PROFIL"
              value={financeStats.agenceDoitProfil > 0 ? money(financeStats.agenceDoitProfil) : '—'}
              color="#EBF8FF"
              textColor="#2B6CB0"
              subtext="Part profil non versée"
            />
            <FinancialCard
              label="TOTAL PERTE"
              value={money(financeStats.totalPerte)}
              color="#FFF5F5"
              textColor="#C53030"
              subtext={`${financeStats.nbAnnulees} facturation(s) annulée(s)`}
            />
            <FinancialCard
              label="SOLDE NET PROFIL"
              value={money(financeStats.cumulProfil)}
              color="#F0FFF4"
              textColor="#2F855A"
              subtext="Total cumulé des missions"
            />
          </div>
        </Accordion>

        {/* ── 5. Évaluation Profil ── */}
        <Accordion title="Évaluation Profil" icon={<Star size={18} />} isOpen={openSections.evaluation} onToggle={() => toggle('evaluation')} color={C.coral}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                <Th>Date</Th><Th>Client</Th><Th>Étoiles</Th><Th>Satisfaction</Th><Th>Statut</Th>
              </tr></thead>
              <tbody>
                {feedbacks.map((f, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <Td>{f.date ? new Date(f.date).toLocaleDateString('fr-FR') : '—'}</Td>
                    <Td bold>
                      <Link 
                        to={f.client ? `/clients/${encodeId(f.client)}` : '#'} 
                        style={{ color: C.teal, textDecoration: 'none', cursor: f.client ? 'pointer' : 'default' }}
                      >
                        {f.client_name || 'Client'}
                      </Link>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', gap: 2 }}>
                        {[...Array(5)].map((_, j) => {
                          const note = f.note_intervenant || 0;
                          return <Star key={j} size={14} fill={j < note ? '#F6E05E' : 'none'} color={j < note ? '#F6E05E' : '#e2e8f0'} />;
                        })}
                      </div>
                    </Td>
                    <Td>
                      {f.note_intervenant >= 4 ? <Badge bg="#F0FFF4" color="#2F855A">Satisfait</Badge> :
                        f.note_intervenant === 3 ? <Badge bg="#FEF3C7" color="#D97706">Moyen</Badge> :
                          <Badge bg="#FFF5F5" color="#C53030">Pas satisfait</Badge>}
                    </Td>
                    <Td>
                      {f.note_intervenant >= 4 ? <Badge bg="#F0FFF4" color="#2F855A">Positif</Badge> :
                        f.note_intervenant === 3 ? <Badge bg="#FEF3C7" color="#D97706">Neutre</Badge> :
                          <Badge bg="#FFF5F5" color="#C53030">Négatif</Badge>}
                    </Td>
                  </tr>
                ))}
                {feedbacks.length === 0 && <EmptyState text="Aucune évaluation trouvée." colSpan={5} />}
              </tbody>
            </table>
          </div>
        </Accordion>

        {/* ── 6. Historique Mission ── */}
        <Accordion title="Historique Mission" icon={<Briefcase size={18} />} isOpen={openSections.missions} onToggle={() => toggle('missions')} color={C.sage}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                <Th>N°</Th><Th>Date</Th><Th>Client</Th><Th>Service</Th><Th>Montant</Th><Th>Statut</Th><Th>Paiement</Th>
              </tr></thead>
              <tbody>
                {combinedHistorique.map((item, i) => {
                  const isMission = item.type === 'mission';
                  const d = isMission ? item.data.demande_detail : item.data;
                  if (!d) return null;

                  return (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <Td mono>{isMission ? `MSN-${String(item.data.id).padStart(5, '0')}` : `#${d.id}`}</Td>
                      <Td>{(() => { const sd = getDemandeStartDate(d) || (isMission ? item.data.date_debut : ''); return sd ? new Date(sd).toLocaleDateString('fr-FR') : '—'; })()}</Td>
                      <Td bold color="#475569">
                        {d.client ? (
                          <Link to={`/clients/${encodeId(d.client)}`} style={{ color: '#037265', textDecoration: 'none' }}>
                            {d.client_name || '—'}
                          </Link>
                        ) : (
                          d.client_name || '—'
                        )}
                      </Td>
                      <Td>{d.service || '—'}</Td>
                      <Td bold color="#1e293b">{money(toNumber(d.prix))}</Td>
                      <Td>
                        {isMission ? (
                          <Badge bg="#f1f5f9" color="#475569">{formatMissionStatus(item.data.statut)}</Badge>
                        ) : (
                          getStatutBadge(d.statut, d.cao)
                        )}
                      </Td>
                      <Td>
                        {renderPaymentStatus(d, item.data)}
                      </Td>
                    </tr>
                  );
                })}
                {combinedHistorique.length === 0 && <EmptyState text="Aucun historique de mission trouvé." colSpan={6} />}
              </tbody>
            </table>
          </div>
        </Accordion>

        {/* ── 7. Historique ── */}
        <Accordion title="Historique" icon={<History size={18} />} isOpen={openSections.historique} onToggle={() => toggle('historique')} color={C.tan}>
          {/* Search bar */}
          <div style={{ padding: '0 0 16px 0' }}>
            <div style={{ position: 'relative', maxWidth: 350 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                placeholder="Rechercher une action..."
                style={{
                  width: '100%', height: 38, paddingLeft: 38, paddingRight: 12,
                  border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13,
                  outline: 'none', color: '#1e293b',
                }}
              />
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                <Th>Date</Th><Th>Action</Th><Th>Note</Th><Th>Utilisateur</Th>
              </tr></thead>
              <tbody>
                {filteredHistory.map((log, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <Td mono>{new Date(log.timestamp).toLocaleString('fr-FR', {
                      day: '2-digit', month: '2-digit', year: '2-digit',
                      hour: '2-digit', minute: '2-digit'
                    })}</Td>
                    <Td bold color="#475569">{formatAction(log)}</Td>
                    <Td color="#94a3b8">{log.extra_data?.notes || '—'}</Td>
                    <Td>{log.user_name || 'Opérateur'}</Td>
                  </tr>
                ))}
                {filteredHistory.length === 0 && <EmptyState text="Aucun historique trouvé." colSpan={4} />}
              </tbody>
            </table>
          </div>
        </Accordion>

      </div>

      {showEditModal && agent && (
        <AddProfileModal
          initialAgent={agent}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            setShowEditModal(false);
            fetchData();
          }}
        />
      )}

      {/* ── Postuler Modal ── */}
      {showPostulerModal && agent && (
        <div
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 200, backdropFilter: 'blur(2px)',
          }}
          onClick={() => { if (!selectedDemande) { setShowPostulerModal(false); } }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'white', borderRadius: 16, width: '100%', maxWidth: 660,
              maxHeight: '90vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)', overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid #f1f5f9' }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#1e293b', margin: 0 }}>
                {selectedDemande ? 'Aperçu avant envoi' : 'Affecter — Choisir une demande'}
              </h2>
              <button
                onClick={() => { setShowPostulerModal(false); setSelectedDemande(null); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 22, lineHeight: 1 }}
              >×</button>
            </div>

            {!selectedDemande ? (
              /* ── Step 1: Liste des demandes ── */
              <>
                {/* Search */}
                <div style={{ padding: '16px 24px', borderBottom: '1px solid #f1f5f9' }}>
                  <div style={{ position: 'relative' }}>
                    <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      autoFocus
                      value={demandesSearch}
                      onChange={e => setDemandesSearch(e.target.value)}
                      placeholder="Rechercher par nom, service, numéro..."
                      style={{
                        width: '100%', height: 44, paddingLeft: 38, paddingRight: 12,
                        border: '2px solid #0d9488', borderRadius: 10, fontSize: 14,
                        outline: 'none', boxSizing: 'border-box', color: '#1e293b',
                      }}
                    />
                  </div>
                </div>

                {/* List */}
                <div style={{ overflowY: 'auto', flex: 1 }}>
                  {demandesLoading ? (
                    <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>Chargement...</div>
                  ) : filteredDemandes.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8', fontStyle: 'italic' }}>Aucune demande trouvée.</div>
                  ) : filteredDemandes.map(d => {
                    const isAlreadyAssigned = d.profils_envoyes?.some((p: any) => p.id === agent.id);
                    return (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDemande(d)}
                        style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          padding: '14px 24px', borderBottom: '1px solid #f8fafc',
                          cursor: 'pointer',
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'white'; }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>#{d.id}</span>
                            <span style={{ fontWeight: 700, color: '#1e293b', fontSize: 15 }}>{d.client_name || 'Client inconnu'}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#64748b' }}>
                            <span className={`badge ${d.segment === 'particulier' ? 'badge-spp' : 'badge-spe'}`}>{d.segment === 'particulier' ? 'PARTICULIER' : 'ENTREPRISE'}</span>
                            <span>•</span>
                            <span>{d.client_details?.city || d.formulaire_data?.ville || 'N/A'}</span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {isAlreadyAssigned && (
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#d97706', backgroundColor: '#fffbeb', padding: '2px 8px', borderRadius: 6, border: '1px solid #fef3c7' }}>
                              Déjà affecté
                            </span>
                          )}
                          {getStatutBadge(d.statut, d.cao)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              /* ── Step 2: Confirmation ── */
              <div style={{ padding: 24, overflowY: 'auto' }}>
                {/* Back */}
                <button
                  onClick={() => setSelectedDemande(null)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#475569', fontWeight: 600, fontSize: 14, marginBottom: 20 }}
                >
                  ← Retour à la liste
                </button>

                {/* Demande card */}
                <div style={{ background: '#f8fafc', borderRadius: 12, padding: '16px 20px', marginBottom: 24 }}>
                  <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>Demande sélectionnée</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>#{selectedDemande.id}</span>
                    <span style={{ fontWeight: 700, color: '#1e293b', fontSize: 16 }}>{selectedDemande.client_name || 'Client inconnu'}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#64748b', marginTop: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 4, background: selectedDemande.segment === 'particulier' ? '#dbeafe' : '#f3e8ff', color: selectedDemande.segment === 'particulier' ? '#1e40af' : '#6b21a8' }}>
                      {selectedDemande.segment === 'particulier' ? 'SPP' : 'SPE'}
                    </span>
                    <span>•</span>
                    <span>{selectedDemande.client_details?.city || selectedDemande.formulaire_data?.ville || 'N/A'}</span>
                  </div>
                </div>

                {/* Agent preview */}
                <p style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16 }}>Profil à envoyer</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
                  {agent.photo ? (
                    <img
                      src={agent.photo}
                      alt=""
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 12,
                        objectFit: 'cover',
                        border: '1px solid #e2e8f0',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: C.teal, color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 20, flexShrink: 0 }}>
                      {`${agent.first_name?.[0] || ''}${agent.last_name?.[0] || ''}`.toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <p style={{ fontWeight: 700, fontSize: 17, color: '#1e293b', margin: 0 }}>{agent.last_name} {agent.first_name}</p>
                      {agent.categorie === 'interne' ? (
                        <span style={{ fontSize: 11, fontWeight: 600, color: '#0369A1', backgroundColor: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: 4, padding: '2px 8px' }}>
                          Interne
                        </span>
                      ) : (
                        <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: 4, padding: '2px 8px' }}>
                          Externe
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: 13, color: '#64748b', margin: '2px 0 0' }}>{agent.type_profil}</p>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px', marginBottom: 28 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#475569' }}>
                    <span>📞</span> {agent.phone}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#475569' }}>
                    <span>📍</span> {agent.neighborhood || '—'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#475569' }}>
                    <span>📅</span> {agent.experience_years} an(s) {agent.experience_months} mois d’expérience
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#475569' }}>
                    <span>👤</span> {agent.nationality || '—'}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                  <button
                    onClick={() => { setShowPostulerModal(false); setSelectedDemande(null); }}
                    style={{ padding: '10px 20px', border: '1px solid #e2e8f0', borderRadius: 8, background: 'white', color: '#475569', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleEnvoyerProfil}
                    disabled={sending}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', backgroundColor: C.teal, color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 14, cursor: sending ? 'not-allowed' : 'pointer', opacity: sending ? 0.7 : 1 }}
                  >
                    <Send size={16} />
                    {sending ? 'Envoi...' : 'Envoyer le profil'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showBlacklistConfirm && agent && (
        <ConfirmDialog
          isOpen={showBlacklistConfirm}
          onOpenChange={setShowBlacklistConfirm}
          title={agent.is_blacklisted ? "Déblacklister le profil ?" : "Blacklister le profil ?"}
          description={
            agent.is_blacklisted
              ? `Voulez-vous vraiment retirer le profil ${agent.last_name || ''} ${agent.first_name || ''} de la blacklist ? Il pourra de nouveau être affecté à des missions.`
              : `Voulez-vous vraiment ajouter le profil ${agent.last_name || ''} ${agent.first_name || ''} à la blacklist ? Cela l'exclura de futures affectations.`
          }
          confirmLabel={agent.is_blacklisted ? "Déblacklister" : "Blacklister"}
          onConfirm={executeToggleBlacklist}
          variant={agent.is_blacklisted ? "success" : "danger"}
        />
      )}
      {showResumeConfirm && agent && (
        <ConfirmDialog
          isOpen={showResumeConfirm}
          onOpenChange={setShowResumeConfirm}
          title="Reprendre l'activité ?"
          description={`Voulez-vous vraiment réactiver le profil ${agent.last_name || ''} ${agent.first_name || ''} ? Il ne sera plus en stand-by.`}
          confirmLabel="Confirmer"
          onConfirm={confirmResume}
          variant="success"
        />
      )}
      {showReactivateConfirm && agent && (
        <ConfirmDialog
          isOpen={showReactivateConfirm}
          onOpenChange={setShowReactivateConfirm}
          title="Réactiver le compte ?"
          description={`Voulez-vous vraiment réactiver le compte de ${agent.last_name || ''} ${agent.first_name || ''} ? Il réapparaîtra dans la liste des femmes de ménage.`}
          confirmLabel="Réactiver"
          onConfirm={confirmReactivate}
          variant="success"
        />
      )}
      {showDeleteConfirm && agent && (
        <ConfirmDialog
          isOpen={showDeleteConfirm}
          onOpenChange={setShowDeleteConfirm}
          title="Supprimer le profil ?"
          description={`Voulez-vous vraiment archiver le profil ${`${agent.first_name || ''} ${agent.last_name || ''}`.trim() || `#${agent.id}`} ?`}
          confirmLabel="Supprimer"
          onConfirm={confirmDeleteAgent}
          variant="danger"
        />
      )}

      {showStandbyModal && agent && (
        <div
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 300, backdropFilter: 'blur(2px)',
          }}
        >
          <div
            style={{
              background: 'white', borderRadius: 12, width: '100%', maxWidth: 400,
              padding: 24, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              position: 'relative'
            }}
          >
            <button
              onClick={() => setShowStandbyModal(false)}
              style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 20 }}
            >
              &times;
            </button>
            <h3 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', margin: '0 0 16px' }}>Mise en stand-by</h3>
            
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>Nombre de jours</label>
              <input
                type="number"
                min="1"
                value={standbyDays}
                onChange={e => setStandbyDays(parseInt(e.target.value, 10) || 1)}
                style={{
                  width: '100%', height: 40, padding: '0 12px', border: '2px solid #0d9488',
                  borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box'
                }}
              />
            </div>
            
            <p style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, margin: '0 0 24px' }}>
              Le profil reviendra automatiquement en statut « Active » à l'expiration.
            </p>
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button
                onClick={() => setShowStandbyModal(false)}
                className="btn btn-secondary"
                style={{ padding: '8px 16px', fontSize: 13 }}
              >
                Annuler
              </button>
              <button
                onClick={confirmStandby}
                className="btn btn-primary"
                style={{ padding: '8px 16px', fontSize: 13, backgroundColor: '#0d9488', border: 'none' }}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FinancialCard({ label, value, color, textColor, subtext }: { label: string; value: string; color: string; textColor: string; subtext?: string }) {
  return (
    <div style={{ padding: '24px 20px', background: color, borderRadius: 12, textAlign: 'center', border: '1px solid #e2e8f0' }}>
      <p style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>{label}</p>
      <p style={{ fontSize: 24, fontWeight: 800, color: textColor, margin: 0 }}>{value}</p>
      {subtext && <p style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, fontWeight: 500 }}>{subtext}</p>}
    </div>
  );
}

