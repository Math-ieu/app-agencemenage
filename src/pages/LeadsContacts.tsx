import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileText,
  Inbox,
  Info,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  convertContactLead,
  deleteContactLead,
  eraseLeadCndp,
  getContactLeads,
  updateContactLead,
  withdrawLeadConsent,
} from '../api/leads';
import type { ContactLead, ContactLeadStatus } from '../types/lead';
import { MarketingAttributionCard } from '../components/demandes/MarketingAttributionCard';
import { useToastStore } from '../store/toast';
import { useAuthStore } from '../store/auth';
import { matchesNormalizedPhone } from '../utils/phoneSearch';
import { hasPermission } from '../utils/permissions';
import './LeadsContacts.css';

const STATUS_LABELS: Record<ContactLeadStatus, string> = {
  nouveau: 'Nouveau',
  contacte: 'Contacté',
  qualifie: 'Qualifié',
  converti: 'Converti',
  archive: 'Archivé',
};

const FILTER_TABS: Array<{ key: 'all' | ContactLeadStatus; label: string }> = [
  { key: 'all', label: 'Tous' },
  { key: 'nouveau', label: 'Nouveaux' },
  { key: 'contacte', label: 'Contactés' },
  { key: 'qualifie', label: 'Qualifiés' },
  { key: 'converti', label: 'Convertis' },
  { key: 'archive', label: 'Archivés' },
];

const SERVICE_OPTIONS = [
  'Ménage de bureaux',
  'Personnel de ménage dédié',
  'Nettoyage clé en main',
  'Fin de chantier entreprises',
  'Post-sinistre entreprises',
  'Ménage standard',
  'Grand ménage',
  'Fin de chantier particuliers',
  'Post-sinistre particuliers',
  'Ménage Airbnb',
  'Visite technique',
];

const CONTACT_MODE_LABELS: Record<string, string> = {
  telephone: 'Téléphone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
};

const EDITABLE_STATUSES: Array<{ value: ContactLeadStatus; label: string }> = [
  { value: 'nouveau', label: 'Nouveau' },
  { value: 'contacte', label: 'Contacté' },
  { value: 'qualifie', label: 'Qualifié' },
  { value: 'archive', label: 'Sans suite' },
];

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] || '';
  const second = parts.length > 1 ? parts[1][0] || '' : parts[0][1] || '';
  return (first + second).toUpperCase();
}

function isRecruitmentLead(lead: ContactLead): boolean {
  const seg = (lead.segment || '').toLowerCase();
  const ch = (lead.channel || '').toLowerCase();
  const src = (lead.source_page || '').toLowerCase();
  const srv = (lead.service || '').toLowerCase();
  return (
    seg === 'candidat' ||
    ch === 'recruitment_form' ||
    src.startsWith('/espace-employe') ||
    src.includes('profil=job') ||
    srv.includes('candidature') ||
    srv.includes('recrutement')
  );
}

function isSavLead(lead: ContactLead): boolean {
  const seg = (lead.segment || '').toLowerCase();
  const ch = (lead.channel || '').toLowerCase();
  const src = (lead.source_page || '').toLowerCase();
  const srv = (lead.service || '').toLowerCase();
  const notes = (lead.notes || '').toLowerCase();
  return (
    seg === 'sav' ||
    ch === 'sav_form' ||
    src.includes('profil=existing') ||
    srv === 'sav' ||
    srv === 'service client' ||
    notes.startsWith('[sav]')
  );
}

function isNonCommercialLead(lead: ContactLead): boolean {
  return isRecruitmentLead(lead) || isSavLead(lead);
}

function getNonCommercialBadge(lead: ContactLead): string {
  if (isRecruitmentLead(lead)) return 'Candidature';
  return 'Service client';
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(iso: string | null): string {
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

function formatWaHref(phone: string): string | null {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('0') ? `212${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

export default function LeadsContacts() {
  const { addToast } = useToastStore();
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [leads, setLeads] = useState<ContactLead[]>([]);
  const [loading, setLoading] = useState(true);
  // CRM-A06 / T02 : routage séparé Commercial (par défaut) vs Candidatures vs SAV
  const [routingView, setRoutingView] = useState<'commercial' | 'candidatures' | 'sav'>('commercial');
  const [statusFilter, setStatusFilter] = useState<'all' | ContactLeadStatus>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [contactModeFilter, setContactModeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [selectedLead, setSelectedLead] = useState<ContactLead | null>(null);
  const [focusConvertSection, setFocusConvertSection] = useState(false);
  const [editStatut, setEditStatut] = useState<ContactLeadStatus>('nouveau');
  const [editCommercialNotes, setEditCommercialNotes] = useState('');
  const [convertService, setConvertService] = useState('Ménage de bureaux');
  const [saving, setSaving] = useState(false);
  const [convertingId, setConvertingId] = useState<number | null>(null);

  const convertSectionRef = useRef<HTMLDivElement | null>(null);

  const canConvert =
    hasPermission(user, 'creer_demande') ||
    hasPermission(user, 'creer_valider_demande') ||
    hasPermission(user, 'traiter_demandes_affectees');

  const canDelete =
    hasPermission(user, 'supprimer_demande_dashboard') ||
    hasPermission(user, 'parametres_globaux');

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContactLeads({ no_page: 'true' });
      const data = res.data;
      const items = Array.isArray(data) ? data : data?.results || [];
      setLeads(items);
    } catch {
      addToast('Impossible de charger la liste des contacts pour le moment. Veuillez réessayer.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  // Fermeture par touche Échap
  useEffect(() => {
    if (!selectedLead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLead(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLead]);

  // Bloque le défilement de la page derrière la fenêtre ouverte
  useEffect(() => {
    if (!selectedLead) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, [selectedLead]);

  // Défilement automatique vers le bloc transformation si ouvert via « Transformer »
  useEffect(() => {
    if (selectedLead && focusConvertSection && convertSectionRef.current) {
      const timer = setTimeout(() => {
        convertSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [selectedLead, focusConvertSection]);

  const routingCounts = useMemo(() => {
    const commercial = leads.filter((l) => !isNonCommercialLead(l));
    const candidatures = leads.filter((l) => isRecruitmentLead(l));
    const sav = leads.filter((l) => !isRecruitmentLead(l) && isSavLead(l));
    return {
      commercial: commercial.length,
      candidatures: candidatures.length,
      sav: sav.length,
      commercialItems: commercial,
    };
  }, [leads]);

  const kpis = useMemo(() => {
    // KPIs commerciaux strictement séparés des candidatures et du SAV (CRM-A06)
    const comm = routingCounts.commercialItems;
    const total = comm.length;
    const nouveaux = comm.filter((l) => l.statut === 'nouveau').length;
    const enCours = comm.filter(
      (l) => l.statut === 'contacte' || l.statut === 'qualifie'
    ).length;
    const convertis = comm.filter((l) => l.statut === 'converti').length;
    return { total, nouveaux, enCours, convertis };
  }, [routingCounts]);

  // CRM-A05 : pré-alimenter la liste Secteur avec le référentiel B2B officiel + secteurs dynamiques présents en base
  const availableSectors = useMemo(() => {
    const defaults = [
      'Automobile',
      'Banques et assurances',
      'Bureaux / Services',
      'Commerce',
      'Éducation',
      'Entreprises',
      'Hôtellerie',
      'Immobilier',
      'Industrie',
      'Logistique',
      'Restauration',
      'Santé',
      'Transport',
      'Autre',
    ];
    const seen = new Map<string, string>();
    for (const s of defaults) {
      seen.set(s.toLowerCase(), s);
    }
    leads.forEach((l) => {
      if (l.secteur_activite && l.secteur_activite.trim()) {
        const clean = l.secteur_activite.trim();
        const key = clean.toLowerCase();
        if (!seen.has(key)) seen.set(key, clean);
      }
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (routingView === 'commercial' && isNonCommercialLead(lead)) {
        return false;
      }
      if (routingView === 'candidatures' && !isRecruitmentLead(lead)) {
        return false;
      }
      if (routingView === 'sav' && (isRecruitmentLead(lead) || !isSavLead(lead))) {
        return false;
      }
      if (statusFilter !== 'all' && lead.statut !== statusFilter) {
        return false;
      }
      if (
        sectorFilter !== 'all' &&
        (lead.secteur_activite || '').trim().toLowerCase() !== sectorFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (channelFilter !== 'all' && (lead.channel || '').trim().toLowerCase() !== channelFilter) {
        return false;
      }
      if (
        contactModeFilter !== 'all' &&
        (lead.mode_contact_prefere || '').trim().toLowerCase() !== contactModeFilter
      ) {
        return false;
      }
      if (!q) return true;
      if (matchesNormalizedPhone(lead.phone, search)) return true;
      return [
        lead.entity_name,
        lead.contact_name,
        lead.phone,
        lead.email,
        lead.city,
        lead.service,
        lead.secteur_activite,
        lead.mode_contact_prefere,
        lead.channel,
        lead.notes,
        lead.utm_source,
        lead.utm_campaign,
        lead.gclid,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [leads, routingView, statusFilter, sectorFilter, channelFilter, contactModeFilter, search]);

  const openDetailModal = (lead: ContactLead, focusConvert = false) => {
    setSelectedLead(lead);
    setFocusConvertSection(focusConvert);
    setEditStatut(lead.statut);
    setEditCommercialNotes(lead.commercial_notes || '');
    setConvertService(lead.service || 'Ménage de bureaux');
  };

  const handleSaveFollowUp = async () => {
    if (!selectedLead) return;
    setSaving(true);
    try {
      const payload: {
        statut?: ContactLeadStatus;
        commercial_notes: string;
      } = {
        commercial_notes: editCommercialNotes,
      };
      if (selectedLead.statut !== 'converti' && editStatut !== 'converti') {
        payload.statut = editStatut;
      }
      const { data } = await updateContactLead(selectedLead.id, payload);
      setLeads((prev) => prev.map((item) => (item.id === data.id ? data : item)));
      setSelectedLead(data);
      addToast('Suivi enregistré avec succès.', 'success');
    } catch {
      addToast("Impossible d'enregistrer le suivi pour le moment. Vérifiez votre connexion et réessayez.", 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (lead: ContactLead, targetService?: string) => {
    if (!canConvert || lead.converted_demande || isNonCommercialLead(lead)) return;
    setConvertingId(lead.id);
    try {
      const { data } = await convertContactLead(lead.id, {
        service: (targetService || lead.service || 'Ménage de bureaux').trim(),
      });
      setLeads((prev) =>
        prev.map((item) => (item.id === data.lead.id ? data.lead : item))
      );
      if (selectedLead && selectedLead.id === data.lead.id) {
        setSelectedLead(data.lead);
        setEditStatut(data.lead.statut);
        setFocusConvertSection(false);
      }
      addToast(
        `Contact transformé en demande #${data.demande_id}.`,
        'success'
      );
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 403) {
        addToast("Vous n'avez pas l'autorisation de transformer ce contact en demande.", 'error');
      } else if (status === 400) {
        addToast('Ce contact ne peut pas être transformé en demande (déjà converti ou non commercial).', 'error');
      } else {
        addToast('Impossible de transformer ce contact en demande pour le moment. Veuillez réessayer.', 'error');
      }
    } finally {
      setConvertingId(null);
    }
  };

  const handleDelete = async (lead: ContactLead) => {
    if (!canDelete) return;
    if (!window.confirm(`Supprimer le contact « ${lead.entity_name} » ?`)) return;
    try {
      await deleteContactLead(lead.id);
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      if (selectedLead?.id === lead.id) {
        setSelectedLead(null);
      }
      addToast('Contact supprimé.', 'success');
    } catch {
      addToast('Impossible de supprimer ce contact pour le moment. Veuillez réessayer.', 'error');
    }
  };

  const [cndpBusyId, setCndpBusyId] = useState<number | null>(null);

  const handleWithdrawRhConsent = async (lead: ContactLead, closeApplication: boolean) => {
    const confirmMsg = closeApplication
      ? `Clôturer la candidature #${lead.id} (${lead.entity_name}) ? Sans accord pour futures missions, les données seront purgées/anonymisées conformément à CNDP-06.`
      : `Enregistrer le retrait d'accord « futures missions 2 ans » pour la candidature #${lead.id} (${lead.entity_name}) ?`;
    if (!window.confirm(confirmMsg)) return;
    setCndpBusyId(lead.id);
    try {
      const { data } = await withdrawLeadConsent(lead.id, closeApplication);
      if (data.erased) {
        setLeads((prev) => prev.filter((item) => item.id !== lead.id));
        if (selectedLead?.id === lead.id) setSelectedLead(null);
        addToast('Candidature clôturée et purgée (aucun accord futur).', 'success');
      } else if (data.lead) {
        setLeads((prev) => prev.map((item) => (item.id === data.lead!.id ? data.lead! : item)));
        if (selectedLead?.id === data.lead.id) setSelectedLead(data.lead);
        addToast(
          closeApplication
            ? 'Clôture enregistrée (retrait tracé).'
            : "Retrait d'accord futures missions enregistré.",
          'success'
        );
      } else {
        await fetchLeads();
        addToast('Action CNDP enregistrée.', 'success');
      }
    } catch {
      addToast("Impossible d'enregistrer le retrait ou la clôture pour le moment.", 'error');
    } finally {
      setCndpBusyId(null);
    }
  };

  const handleEraseLeadCndp = async (lead: ContactLead) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Confirmer l'effacement CNDP définitif du dossier #${lead.id} (${lead.entity_name}) ? Cette action anonymise les données personnelles et inscrit l'empreinte non nominative au registre anti-réapparition (CNDP-14).`
      )
    ) {
      return;
    }
    setCndpBusyId(lead.id);
    try {
      await eraseLeadCndp(lead.id, 'demande_personne_concernee');
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      if (selectedLead?.id === lead.id) setSelectedLead(null);
      addToast('Effacement CNDP effectué et inscrit au registre anti-réapparition.', 'success');
    } catch {
      addToast("Impossible d'exécuter l'effacement CNDP pour le moment.", 'error');
    } finally {
      setCndpBusyId(null);
    }
  };

  const renderLeadActions = (lead: ContactLead, compact = false) => {
    const nonCommercial = isNonCommercialLead(lead);
    const isConverting = convertingId === lead.id;

    return (
      <div className={`lead-actions-group ${compact ? 'is-compact' : ''}`}>
        <button
          type="button"
          onClick={() => openDetailModal(lead, false)}
          className="lead-btn-secondary"
        >
          <ClipboardList size={14} />
          Suivi
        </button>

        {lead.converted_demande ? (
          <button
            type="button"
            onClick={() => navigate('/demandes')}
            className="lead-btn-converted"
          >
            <CheckCircle2 size={14} />
            Demande #{lead.converted_demande}
            <ExternalLink size={12} />
          </button>
        ) : nonCommercial ? (
          <span className="lead-noncommercial-pill" title="Non convertible en demande commerciale">
            {getNonCommercialBadge(lead)}
          </span>
        ) : (
          canConvert && (
            <button
              type="button"
              onClick={() => openDetailModal(lead, true)}
              disabled={isConverting}
              className="lead-btn-primary"
            >
              {isConverting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ArrowRightCircle size={14} />
              )}
              {compact ? 'Transformer' : 'Transformer en demande'}
            </button>
          )
        )}

        {canDelete && (
          <button
            type="button"
            onClick={() => handleDelete(lead)}
            title="Supprimer"
            aria-label={`Supprimer ${lead.entity_name}`}
            className="lead-btn-danger"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="leads-wrapper">
      <div className="leads-container">
        <div className="leads-header">
          <div className="leads-header-left">
            <div className="leads-header-icon">
              <Inbox size={22} />
            </div>
            <div>
              <h1 className="leads-title">Leads & Contacts</h1>
              <p className="leads-subtitle">
                Prises de contact et demandes de devis rapides issues du site web, avant transformation en demande.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchLeads}
            className="lead-btn-secondary"
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>

        <div className="leads-kpis">
          <div className="leads-kpi-card">
            <span className="leads-kpi-label">Total leads</span>
            <span className="leads-kpi-value">{kpis.total}</span>
          </div>
          <div className="leads-kpi-card is-new">
            <span className="leads-kpi-label">Nouveaux</span>
            <span className="leads-kpi-value">{kpis.nouveaux}</span>
          </div>
          <div className="leads-kpi-card is-active">
            <span className="leads-kpi-label">Contactés / Qualifiés</span>
            <span className="leads-kpi-value">{kpis.enCours}</span>
          </div>
          <div className="leads-kpi-card is-converted">
            <span className="leads-kpi-label">Convertis en demande</span>
            <span className="leads-kpi-value">{kpis.convertis}</span>
          </div>
        </div>

        {/* CRM-A06 / T02 : Séparation explicite Leads commerciaux / Candidatures / SAV */}
        <div className="leads-tabs" style={{ marginBottom: '12px' }}>
          <button
            type="button"
            onClick={() => setRoutingView('commercial')}
            className={`leads-tab ${routingView === 'commercial' ? 'active' : ''}`}
          >
            Leads commerciaux ({routingCounts.commercial})
          </button>
          <button
            type="button"
            onClick={() => setRoutingView('candidatures')}
            className={`leads-tab ${routingView === 'candidatures' ? 'active' : ''}`}
          >
            Candidatures recrutement ({routingCounts.candidatures})
          </button>
          <button
            type="button"
            onClick={() => setRoutingView('sav')}
            className={`leads-tab ${routingView === 'sav' ? 'active' : ''}`}
          >
            Service client / SAV ({routingCounts.sav})
          </button>
        </div>

        <div className="leads-toolbar">
          <div className="leads-tabs">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`leads-tab ${statusFilter === tab.key ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="leads-filters-right">
            <select
              aria-label="Filtrer par secteur d'activité"
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="leads-select"
            >
              <option value="all">Tous les secteurs</option>
              {availableSectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrer par canal"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="leads-select"
            >
              <option value="all">Tous les canaux</option>
              <option value="b2b_quote_modal">Devis B2B / Entreprise</option>
              <option value="airbnb_form">Formulaire Airbnb</option>
              <option value="contact_form">Formulaire Contact</option>
              <option value="sav_form">Service client / SAV</option>
              <option value="recruitment_form">Recrutement</option>
              <option value="other">Autre</option>
            </select>
            <select
              aria-label="Filtrer par mode de contact préféré"
              value={contactModeFilter}
              onChange={(e) => setContactModeFilter(e.target.value)}
              className="leads-select"
            >
              <option value="all">Tous les contacts</option>
              <option value="telephone">Téléphone</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">E-mail</option>
            </select>
            <div className="leads-search-box">
              <Search size={15} className="leads-search-icon" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher société, tél, ville..."
                className="leads-search-input"
              />
            </div>
          </div>
        </div>

        <div className="leads-card">
          {loading ? (
            <div className="p-10 text-center text-slate-500 flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              Chargement des contacts...
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              Aucun contact ne correspond aux filtres sélectionnés.
            </div>
          ) : (
            <>
              {/* Vue tableau Desktop (compacte, 0 scroll horizontal à 1280px) */}
              <div className="leads-desktop-table-wrap">
                <table className="leads-table">
                  <thead>
                    <tr>
                      <th style={{ width: '27%' }}>Société / Contact</th>
                      <th style={{ width: '17%' }}>Téléphone</th>
                      <th style={{ width: '22%' }}>Service &amp; Ville</th>
                      <th style={{ width: '11%' }}>Statut</th>
                      <th style={{ width: '23%', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeads.map((lead) => {
                      const waHref = formatWaHref(lead.phone);
                      return (
                        <tr key={lead.id}>
                          <td>
                            <div className="lead-meta-top">
                              <span className="lead-id-tag">#{lead.id}</span>
                              <span className="lead-date-text">{formatShortDate(lead.created_at)}</span>
                              {(lead.utm_source || lead.gclid) && (
                                <span className="lead-utm-pill">
                                  {lead.gclid ? 'Google Ads' : lead.utm_source}
                                </span>
                              )}
                            </div>
                            <div className="lead-entity-name" title={lead.entity_name}>
                              {lead.entity_name}
                            </div>
                            {lead.contact_name && lead.contact_name !== lead.entity_name && (
                              <div className="lead-sub-line">Contact : {lead.contact_name}</div>
                            )}
                            {lead.notes && (
                              <div className="lead-notes-preview" title={lead.notes}>
                                {lead.notes}
                              </div>
                            )}
                          </td>

                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`tel:${lead.phone}`}
                                className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline text-xs"
                              >
                                <Phone size={12} />
                                {lead.phone}
                              </a>
                              {waHref && (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Écrire sur WhatsApp"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 shrink-0"
                                >
                                  <MessageCircle size={12} />
                                </a>
                              )}
                            </div>
                          </td>

                          <td>
                            <div className="font-semibold text-slate-800 text-xs leading-snug">
                              {lead.service || '—'}
                            </div>
                            <div className="lead-city-channel">
                              {lead.city && (
                                <span className="inline-flex items-center gap-0.5">
                                  <MapPin size={11} />
                                  {lead.city}
                                </span>
                              )}
                              {lead.city && (lead.channel_display || lead.channel) && <span>·</span>}
                              <span>{lead.channel_display || lead.channel}</span>
                            </div>
                            {(lead.secteur_activite || lead.mode_contact_prefere) && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {lead.secteur_activite && (
                                  <span className="lead-utm-pill">{lead.secteur_activite}</span>
                                )}
                                {lead.mode_contact_prefere && (
                                  <span className="lead-utm-pill">
                                    {CONTACT_MODE_LABELS[lead.mode_contact_prefere.toLowerCase()] ||
                                      lead.mode_contact_prefere}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td>
                            <span className={`lead-status-badge lead-status-${lead.statut}`}>
                              {STATUS_LABELS[lead.statut] || lead.statut}
                            </span>
                          </td>

                          <td style={{ textAlign: 'right' }}>
                            {renderLeadActions(lead, true)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Vue cartes responsive Mobile / Tablette (< 1024px) */}
              <div className="leads-mobile-cards">
                {filteredLeads.map((lead) => {
                  const waHref = formatWaHref(lead.phone);
                  return (
                    <article key={lead.id} className="lead-mobile-card">
                      <div className="lead-mobile-card-head">
                        <div className="min-w-0">
                          <div className="lead-meta-top">
                            <span className="lead-id-tag">#{lead.id}</span>
                            <span className="lead-date-text">{formatShortDate(lead.created_at)}</span>
                          </div>
                          <h3 className="lead-mobile-title">{lead.entity_name}</h3>
                        </div>
                        <span className={`lead-status-badge lead-status-${lead.statut} shrink-0`}>
                          {STATUS_LABELS[lead.statut] || lead.statut}
                        </span>
                      </div>

                      <div className="lead-mobile-details">
                        <div className="lead-mobile-row">
                          <Building2 size={13} className="text-slate-400 shrink-0" />
                          <span className="font-semibold text-slate-800">{lead.service || '—'}</span>
                          {lead.city && <span className="text-slate-500">· {lead.city}</span>}
                        </div>
                        <div className="lead-mobile-row">
                          <a
                            href={`tel:${lead.phone}`}
                            className="inline-flex items-center gap-1 font-semibold text-teal-800"
                          >
                            <Phone size={13} />
                            {lead.phone}
                          </a>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold"
                            >
                              <MessageCircle size={12} />
                              WhatsApp
                            </a>
                          )}
                        </div>
                        {(lead.secteur_activite || lead.mode_contact_prefere) && (
                          <div className="flex flex-wrap gap-1">
                            {lead.secteur_activite && (
                              <span className="lead-utm-pill">{lead.secteur_activite}</span>
                            )}
                            {lead.mode_contact_prefere && (
                              <span className="lead-utm-pill">
                                Contact :{' '}
                                {CONTACT_MODE_LABELS[lead.mode_contact_prefere.toLowerCase()] ||
                                  lead.mode_contact_prefere}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="lead-mobile-card-actions">
                        {renderLeadActions(lead, false)}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {selectedLead && (() => {
        const lead = selectedLead;
        const nonCommercial = isNonCommercialLead(lead);
        const waHref = formatWaHref(lead.phone);
        const contactMode = lead.mode_contact_prefere
          ? CONTACT_MODE_LABELS[lead.mode_contact_prefere.toLowerCase()] || lead.mode_contact_prefere
          : '';
        const isDirty =
          editCommercialNotes !== (lead.commercial_notes || '') ||
          (lead.statut !== 'converti' && editStatut !== lead.statut);
        const infoItems: Array<{ icon: React.ReactNode; label: string; value: React.ReactNode; wide?: boolean }> = [
          {
            icon: <Phone size={15} />,
            label: 'Téléphone',
            value: lead.phone ? (
              <a href={`tel:${lead.phone}`} className="lm-link">
                {lead.phone}
              </a>
            ) : '',
          },
          {
            icon: <Mail size={15} />,
            label: 'E-mail',
            value: lead.email ? (
              <a href={`mailto:${lead.email}`} className="lm-link lm-break">
                {lead.email}
              </a>
            ) : '',
          },
          { icon: <User size={15} />, label: 'Interlocuteur', value: lead.contact_name },
          { icon: <MapPin size={15} />, label: 'Ville / Sites', value: lead.city },
          { icon: <ClipboardList size={15} />, label: 'Service demandé', value: lead.service },
          { icon: <Building2 size={15} />, label: "Secteur d'activité", value: lead.secteur_activite },
          { icon: <MessageCircle size={15} />, label: 'Mode de contact préféré', value: contactMode },
        ];

        return (
          <div
            className="lm-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedLead(null);
            }}
          >
            <div className="lm" role="dialog" aria-modal="true" aria-labelledby="lead-modal-title">
              {/* En-tête */}
              <header className="lm-header">
                <div className="lm-header-main">
                  <div className="lm-avatar" aria-hidden="true">
                    {getInitials(lead.entity_name || lead.contact_name)}
                  </div>
                  <div className="lm-head-text">
                    <div className="lm-head-meta">
                      <span className="lm-id">Contact #{lead.id}</span>
                      <span className={`lead-status-badge lead-status-${lead.statut}`}>
                        {STATUS_LABELS[lead.statut] || lead.statut}
                      </span>
                    </div>
                    <h2 id="lead-modal-title" className="lm-title">
                      {lead.entity_name || lead.contact_name || 'Contact sans nom'}
                    </h2>
                    <p className="lm-subtitle">
                      Reçu le {formatDateTime(lead.created_at)}
                      {(lead.channel_display || lead.channel) && (
                        <>
                          <span className="lm-dot">•</span>
                          {lead.channel_display || lead.channel}
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedLead(null)}
                    className="lm-close"
                    aria-label="Fermer la fenêtre"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="lm-quick-actions">
                  {lead.phone && (
                    <a href={`tel:${lead.phone}`} className="lm-chip">
                      <Phone size={14} /> Appeler
                    </a>
                  )}
                  {waHref && (
                    <a href={waHref} target="_blank" rel="noopener noreferrer" className="lm-chip lm-chip-wa">
                      <MessageCircle size={14} /> WhatsApp
                    </a>
                  )}
                  {lead.email && (
                    <a href={`mailto:${lead.email}`} className="lm-chip">
                      <Mail size={14} /> E-mail
                    </a>
                  )}
                </div>
              </header>

              <div className="lm-body">
                {/* Informations */}
                <section className="lm-card">
                  <h3 className="lm-card-title">Informations du contact</h3>
                  <dl className="lm-info-grid">
                    {infoItems.map((item) => (
                      <div key={item.label} className="lm-info-item">
                        <span className="lm-info-icon">{item.icon}</span>
                        <div className="lm-info-text">
                          <dt className="lm-info-label">{item.label}</dt>
                          <dd className={`lm-info-value ${item.value ? '' : 'is-empty'}`}>
                            {item.value || 'Non renseigné'}
                          </dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  {lead.notes && (
                    <div className="lm-quote">
                      <div className="lm-quote-label">Message du prospect</div>
                      <p className="lm-quote-text">{lead.notes}</p>
                    </div>
                  )}

                  {Array.isArray(lead.private_attachments) && lead.private_attachments.length > 0 && (
                    <div className="lm-quote" style={{ marginTop: 12 }}>
                      <div className="lm-quote-label">
                        Pièces jointes privées ({lead.private_attachments.length})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                        {lead.private_attachments.map((att) => (
                          <div
                            key={att.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              padding: '8px 12px',
                              borderRadius: 8,
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <FileText size={16} style={{ color: '#0f766e', flexShrink: 0 }} />
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: '#0f172a',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={att.original_name}
                                >
                                  {att.original_name}
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b' }}>
                                  {att.size_bytes >= 1024 * 1024
                                    ? `${(att.size_bytes / (1024 * 1024)).toFixed(2)} Mo`
                                    : `${Math.max(1, Math.round(att.size_bytes / 1024))} Ko`}
                                  {' · '}
                                  {att.mime_type}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigate(`/attachments/${att.id}`)}
                              className="lm-chip"
                              style={{
                                background: '#0f766e',
                                color: '#ffffff',
                                border: 'none',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <ExternalLink size={13} /> Consulter
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <details className="lm-disclosure">
                    <summary>
                      <span>Provenance marketing</span>
                      <ChevronDown size={16} className="lm-disclosure-icon" />
                    </summary>
                    <div className="lm-disclosure-body">
                      <MarketingAttributionCard
                        compact
                        attribution={lead.marketing_attribution}
                        fallback={{
                          utm_source: lead.utm_source,
                          utm_medium: lead.utm_medium,
                          utm_campaign: lead.utm_campaign,
                          gclid: lead.gclid,
                          gbraid: lead.gbraid,
                          wbraid: lead.wbraid,
                          fbclid: lead.fbclid,
                          landing_url: lead.landing_url,
                          referrer: lead.referrer,
                        }}
                      />
                    </div>
                  </details>
                </section>

                {/* Suivi commercial */}
                <section className="lm-card">
                  <h3 className="lm-card-title">Suivi commercial</h3>

                  {lead.statut !== 'converti' && (
                    <div className="lm-field">
                      <span className="lm-label" id="lead-status-label">
                        Statut
                      </span>
                      <div className="lm-status-picker" role="radiogroup" aria-labelledby="lead-status-label">
                        {EDITABLE_STATUSES.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            role="radio"
                            aria-checked={editStatut === s.value}
                            className={`lm-status-option is-${s.value} ${editStatut === s.value ? 'is-active' : ''}`}
                            onClick={() => setEditStatut(s.value)}
                          >
                            <span className="lm-status-dot" />
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="lm-field">
                    <label htmlFor="lead-edit-notes" className="lm-label">
                      Notes de suivi
                    </label>
                    <textarea
                      id="lead-edit-notes"
                      rows={4}
                      value={editCommercialNotes}
                      onChange={(e) => setEditCommercialNotes(e.target.value)}
                      placeholder="Compte-rendu d'appel, date de visite technique, remarques…"
                      className="lm-textarea"
                    />
                  </div>

                  <div className="lm-card-footer">
                    <span className={`lm-save-hint ${isDirty ? 'is-dirty' : ''}`}>
                      {isDirty ? 'Modifications non enregistrées' : 'Aucune modification en attente'}
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveFollowUp}
                      disabled={saving || !isDirty}
                      className="lm-btn lm-btn-dark"
                    >
                      {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                      Enregistrer
                    </button>
                  </div>
                </section>

                {/* Transformation */}
                <div ref={convertSectionRef}>
                  {lead.converted_demande ? (
                    <section className="lm-state lm-state-success">
                      <span className="lm-state-icon">
                        <CheckCircle2 size={20} />
                      </span>
                      <div className="lm-state-text">
                        <div className="lm-state-title">Converti en demande #{lead.converted_demande}</div>
                        <div className="lm-state-sub">
                          Le {formatDateTime(lead.converted_at)}
                          {lead.converted_by_name ? ` par ${lead.converted_by_name}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLead(null);
                          navigate('/demandes');
                        }}
                        className="lm-btn lm-btn-success"
                      >
                        Voir la demande
                        <ExternalLink size={14} />
                      </button>
                    </section>
                  ) : nonCommercial ? (
                    <>
                      <section className="lm-state lm-state-info">
                        <span className="lm-state-icon">
                          <Info size={18} />
                        </span>
                        <div className="lm-state-text">
                          <div className="lm-state-title">{getNonCommercialBadge(lead)}</div>
                          <div className="lm-state-sub">
                            Ce contact ne peut pas être transformé en demande commerciale. Suivez son traitement avec le
                            statut et les notes ci-dessus.
                          </div>
                        </div>
                      </section>

                      {isRecruitmentLead(lead) && (
                        <section className="lm-card" style={{ marginTop: 12 }}>
                          <h3 className="lm-card-title">Consentements &amp; conservation RH (CNDP-06 / CNDP-07)</h3>
                          <dl className="lm-info-grid">
                            <div className="lm-info-item">
                              <div className="lm-info-text">
                                <dt className="lm-info-label">Accord candidature en cours</dt>
                                <dd className="lm-info-value">
                                  {lead.consent_application ? 'Oui' : 'Non renseigné'}
                                </dd>
                              </div>
                            </div>
                            <div className="lm-info-item">
                              <div className="lm-info-text">
                                <dt className="lm-info-label">Accord futures missions (2 ans max)</dt>
                                <dd className="lm-info-value">
                                  {lead.consent_withdrawn_at
                                    ? `Retiré le ${formatDateTime(lead.consent_withdrawn_at)}`
                                    : lead.consent_future_missions
                                      ? 'Oui (accordé)'
                                      : 'Non (refusé)'}
                                </dd>
                              </div>
                            </div>
                            <div className="lm-info-item">
                              <div className="lm-info-text">
                                <dt className="lm-info-label">Langue / version</dt>
                                <dd className="lm-info-value">
                                  {[lead.consent_language || 'fr', lead.consent_policy_version].filter(Boolean).join(' · ')}
                                </dd>
                              </div>
                            </div>
                            <div className="lm-info-item">
                              <div className="lm-info-text">
                                <dt className="lm-info-label">Échéance max dossier hors CV</dt>
                                <dd className="lm-info-value">
                                  {lead.retention_delete_after ? formatDateTime(lead.retention_delete_after) : 'Clôture / retrait'}
                                </dd>
                              </div>
                            </div>
                          </dl>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                            <button
                              type="button"
                              disabled={cndpBusyId === lead.id}
                              onClick={() => handleWithdrawRhConsent(lead, false)}
                              className="lm-btn lm-btn-dark"
                            >
                              Enregistrer retrait accord futur
                            </button>
                            <button
                              type="button"
                              disabled={cndpBusyId === lead.id}
                              onClick={() => handleWithdrawRhConsent(lead, true)}
                              style={{
                                padding: '8px 14px',
                                borderRadius: 8,
                                border: '1px solid #fca5a5',
                                backgroundColor: '#fef2f2',
                                color: '#b91c1c',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Clôturer candidature (purge si sans accord)
                            </button>
                          </div>
                        </section>
                      )}
                    </>
                  ) : (
                    canConvert && (
                      <section className={`lm-convert ${focusConvertSection ? 'is-highlighted' : ''}`}>
                        <div className="lm-convert-head">
                          <span className="lm-convert-icon">
                            <ArrowRightCircle size={20} />
                          </span>
                          <div>
                            <h3 className="lm-convert-title">Transformer en demande</h3>
                            <p className="lm-convert-hint">
                              Une fiche demande et le dossier client associé seront créés automatiquement.
                            </p>
                          </div>
                        </div>

                        <div className="lm-field">
                          <label htmlFor="lead-convert-service" className="lm-label">
                            Service de la demande
                          </label>
                          <div className="lm-select-wrap">
                            <div className="lm-select-display" aria-hidden="true">
                              <span className="lm-select-value">{convertService}</span>
                              <ChevronDown size={16} className="lm-select-icon" />
                            </div>
                            <select
                              id="lead-convert-service"
                              value={convertService}
                              onChange={(e) => setConvertService(e.target.value)}
                              className="lm-select-native"
                            >
                              {!SERVICE_OPTIONS.includes(convertService) && (
                                <option value={convertService}>{convertService}</option>
                              )}
                              {SERVICE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleConvert(lead, convertService)}
                          disabled={convertingId === lead.id}
                          className="lm-btn lm-btn-primary lm-btn-block"
                        >
                          {convertingId === lead.id ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <ArrowRightCircle size={16} />
                          )}
                          Confirmer la transformation
                        </button>
                      </section>
                    )
                  )}
                </div>

                {canDelete && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <button
                      type="button"
                      disabled={cndpBusyId === lead.id}
                      onClick={() => handleEraseLeadCndp(lead)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid #fecaca',
                        backgroundColor: '#fff',
                        color: '#b91c1c',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={13} />
                      Effacement CNDP
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
