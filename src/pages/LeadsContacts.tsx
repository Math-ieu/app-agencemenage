import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightCircle,
  Building2,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Inbox,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  convertContactLead,
  deleteContactLead,
  getContactLeads,
  updateContactLead,
} from '../api/leads';
import type { ContactLead, ContactLeadStatus } from '../types/lead';
import { MarketingAttributionCard } from '../components/demandes/MarketingAttributionCard';
import { useToastStore } from '../store/toast';
import { useAuthStore } from '../store/auth';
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
  'Gestion RH',
  'Gestion intégrale 360°',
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

function isNonCommercialLead(lead: ContactLead): boolean {
  const seg = (lead.segment || '').toLowerCase();
  const ch = (lead.channel || '').toLowerCase();
  return seg === 'candidat' || seg === 'sav' || ch === 'recruitment_form' || ch === 'sav_form';
}

function getNonCommercialBadge(lead: ContactLead): string {
  const seg = (lead.segment || '').toLowerCase();
  const ch = (lead.channel || '').toLowerCase();
  if (seg === 'candidat' || ch === 'recruitment_form') return 'Candidature';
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
  const [statusFilter, setStatusFilter] = useState<'all' | ContactLeadStatus>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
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

  // Défilement automatique vers le bloc transformation si ouvert via « Transformer »
  useEffect(() => {
    if (selectedLead && focusConvertSection && convertSectionRef.current) {
      const timer = setTimeout(() => {
        convertSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [selectedLead, focusConvertSection]);

  const kpis = useMemo(() => {
    const total = leads.length;
    const nouveaux = leads.filter((l) => l.statut === 'nouveau').length;
    const enCours = leads.filter(
      (l) => l.statut === 'contacte' || l.statut === 'qualifie'
    ).length;
    const convertis = leads.filter((l) => l.statut === 'converti').length;
    return { total, nouveaux, enCours, convertis };
  }, [leads]);

  const availableSectors = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => {
      if (l.secteur_activite && l.secteur_activite.trim()) {
        set.add(l.secteur_activite.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.statut !== statusFilter) {
        return false;
      }
      if (sectorFilter !== 'all' && (lead.secteur_activite || '').trim() !== sectorFilter) {
        return false;
      }
      if (
        contactModeFilter !== 'all' &&
        (lead.mode_contact_prefere || '').trim().toLowerCase() !== contactModeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return [
        lead.entity_name,
        lead.contact_name,
        lead.phone,
        lead.email,
        lead.city,
        lead.service,
        lead.secteur_activite,
        lead.mode_contact_prefere,
        lead.notes,
        lead.utm_source,
        lead.utm_campaign,
        lead.gclid,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [leads, statusFilter, sectorFilter, contactModeFilter, search]);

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

      {selectedLead && (
        <div
          className="lead-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLead(null);
          }}
        >
          <div
            className="lead-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lead-modal-title"
          >
            <div className="lead-modal-header">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Contact #{selectedLead.id}
                  </span>
                  <span className={`lead-status-badge lead-status-${selectedLead.statut}`}>
                    {STATUS_LABELS[selectedLead.statut] || selectedLead.statut}
                  </span>
                </div>
                <h2 id="lead-modal-title" className="lead-modal-title">
                  {selectedLead.entity_name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reçu le {formatDateTime(selectedLead.created_at)} ·{' '}
                  {selectedLead.channel_display || selectedLead.channel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="lead-modal-close"
                aria-label="Fermer la fenêtre"
              >
                <X size={18} />
              </button>
            </div>

            <div className="lead-modal-body">
              <div className="lead-info-grid">
                <div className="min-w-0">
                  <div className="lead-info-label">Téléphone</div>
                  <div className="lead-info-value font-bold">
                    <a href={`tel:${selectedLead.phone}`} className="text-teal-800 hover:underline">
                      {selectedLead.phone}
                    </a>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="lead-info-label">Ville / Sites</div>
                  <div className="lead-info-value">{selectedLead.city || '—'}</div>
                </div>
                <div className="min-w-0">
                  <div className="lead-info-label">Service demandé</div>
                  <div className="lead-info-value">{selectedLead.service || '—'}</div>
                </div>
                <div className="min-w-0">
                  <div className="lead-info-label">Secteur d&apos;activité</div>
                  <div className="lead-info-value">{selectedLead.secteur_activite || '—'}</div>
                </div>
                <div className="min-w-0">
                  <div className="lead-info-label">Mode de contact préféré</div>
                  <div className="lead-info-value">
                    {selectedLead.mode_contact_prefere
                      ? CONTACT_MODE_LABELS[selectedLead.mode_contact_prefere.toLowerCase()] ||
                        selectedLead.mode_contact_prefere
                      : '—'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="lead-info-label">Email / Contact</div>
                  <div className="lead-info-value break-all">
                    {selectedLead.email || selectedLead.contact_name || '—'}
                  </div>
                </div>
                {selectedLead.notes && (
                  <div className="sm:col-span-2 min-w-0">
                    <div className="lead-info-label mb-1">Précisions saisies par le prospect</div>
                    <div className="lead-notes-box">{selectedLead.notes}</div>
                  </div>
                )}
                <div className="sm:col-span-2 pt-2 border-t border-slate-200 min-w-0">
                  <div className="lead-info-label mb-1.5">Provenance marketing</div>
                  <MarketingAttributionCard
                    compact
                    attribution={selectedLead.marketing_attribution}
                    fallback={{
                      utm_source: selectedLead.utm_source,
                      utm_medium: selectedLead.utm_medium,
                      utm_campaign: selectedLead.utm_campaign,
                      gclid: selectedLead.gclid,
                      gbraid: selectedLead.gbraid,
                      wbraid: selectedLead.wbraid,
                      fbclid: selectedLead.fbclid,
                      landing_url: selectedLead.landing_url,
                      referrer: selectedLead.referrer,
                    }}
                  />
                </div>
              </div>

              <section className="lead-modal-section">
                <h3 className="lead-section-heading">Suivi commercial</h3>
                <div className="space-y-3">
                  {selectedLead.statut !== 'converti' && (
                    <div>
                      <label htmlFor="lead-edit-statut" className="block text-xs font-bold text-slate-700 mb-1">
                        Statut
                      </label>
                      <select
                        id="lead-edit-statut"
                        value={editStatut}
                        onChange={(e) => setEditStatut(e.target.value as ContactLeadStatus)}
                        className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                      >
                        <option value="nouveau">Nouveau</option>
                        <option value="contacte">Contacté</option>
                        <option value="qualifie">Qualifié</option>
                        <option value="archive">Archivé / Sans suite</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="lead-edit-notes" className="block text-xs font-bold text-slate-700 mb-1">
                      Notes de suivi
                    </label>
                    <textarea
                      id="lead-edit-notes"
                      rows={3}
                      value={editCommercialNotes}
                      onChange={(e) => setEditCommercialNotes(e.target.value)}
                      placeholder="Compte-rendu d'appel, date de visite technique, remarques..."
                      className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveFollowUp}
                      disabled={saving}
                      className="lead-btn-secondary"
                    >
                      {saving ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Save size={14} />
                      )}
                      Enregistrer le suivi
                    </button>
                  </div>
                </div>
              </section>

              <div ref={convertSectionRef}>
                {selectedLead.converted_demande ? (
                  <div className="lead-converted-box">
                    <div>
                      <div className="text-sm font-bold text-emerald-900">
                        Converti en Demande #{selectedLead.converted_demande}
                      </div>
                      <div className="text-xs text-emerald-700 mt-0.5">
                        Le {formatDateTime(selectedLead.converted_at)}
                        {selectedLead.converted_by_name
                          ? ` par ${selectedLead.converted_by_name}`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLead(null);
                        navigate('/demandes');
                      }}
                      className="lead-btn-primary"
                    >
                      Voir dans Demandes
                      <ExternalLink size={14} />
                    </button>
                  </div>
                ) : isNonCommercialLead(selectedLead) ? (
                  <div className="lead-info-banner">
                    <Info size={16} className="shrink-0 mt-0.5 text-slate-500" />
                    <span>
                      Ce contact correspond à une <strong>{getNonCommercialBadge(selectedLead).toLowerCase()}</strong> et
                      ne peut pas être transformé en demande commerciale. Vous pouvez suivre son traitement via le
                      statut et les notes ci-dessus.
                    </span>
                  </div>
                ) : (
                  canConvert && (
                    <section
                      className={`lead-convert-box ${focusConvertSection ? 'is-highlighted' : ''}`}
                    >
                      <div className="lead-convert-title">
                        Transformer ce contact en demande
                      </div>
                      <p className="lead-convert-hint">
                        Vérifiez le service souhaité puis confirmez : une fiche demande et le dossier client associé seront créés.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <select
                          aria-label="Service de la demande"
                          value={convertService}
                          onChange={(e) => setConvertService(e.target.value)}
                          className="flex-1 p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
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
                        <button
                          type="button"
                          onClick={() => handleConvert(selectedLead, convertService)}
                          disabled={convertingId === selectedLead.id}
                          className="lead-btn-primary"
                        >
                          {convertingId === selectedLead.id ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <ArrowRightCircle size={15} />
                          )}
                          Confirmer la transformation
                        </button>
                      </div>
                    </section>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
