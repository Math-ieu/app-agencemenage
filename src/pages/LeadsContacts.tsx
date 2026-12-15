import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightCircle,
  CheckCircle2,
  ExternalLink,
  Inbox,
  Loader2,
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
  converti: 'Converti en demande',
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
  'Entretien de bureaux',
  'Gestion RH',
  'Gestion intégrale 360°',
  'Fin de chantier entreprises',
  'Visite technique',
  'Ménage standard',
  'Grand ménage',
  'Ménage Airbnb',
  'Garde-malade',
  'Nettoyage d’urgence',
];

const CONTACT_MODE_LABELS: Record<string, string> = {
  telephone: 'Téléphone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
};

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
  const [editStatut, setEditStatut] = useState<ContactLeadStatus>('nouveau');
  const [editCommercialNotes, setEditCommercialNotes] = useState('');
  const [convertService, setConvertService] = useState('Entretien de bureaux');
  const [saving, setSaving] = useState(false);
  const [convertingId, setConvertingId] = useState<number | null>(null);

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
      addToast('Erreur lors du chargement des leads & contacts.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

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

  const openDetailModal = (lead: ContactLead) => {
    setSelectedLead(lead);
    setEditStatut(lead.statut);
    setEditCommercialNotes(lead.commercial_notes || '');
    setConvertService(lead.service || 'Entretien de bureaux');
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
      addToast('Suivi du lead mis à jour.', 'success');
    } catch {
      addToast('Impossible de mettre à jour ce lead.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (lead: ContactLead, targetService?: string) => {
    if (!canConvert || lead.converted_demande) return;
    setConvertingId(lead.id);
    try {
      const { data } = await convertContactLead(lead.id, {
        service: (targetService || lead.service || 'Entretien de bureaux').trim(),
      });
      setLeads((prev) =>
        prev.map((item) => (item.id === data.lead.id ? data.lead : item))
      );
      if (selectedLead && selectedLead.id === data.lead.id) {
        setSelectedLead(data.lead);
        setEditStatut(data.lead.statut);
      }
      addToast(
        `Lead #${lead.id} transformé en demande #${data.demande_id}.`,
        'success'
      );
    } catch {
      addToast('Erreur lors de la transformation en demande.', 'error');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDelete = async (lead: ContactLead) => {
    if (!canDelete) return;
    if (!window.confirm(`Supprimer le lead « ${lead.entity_name} » ?`)) return;
    try {
      await deleteContactLead(lead.id);
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      if (selectedLead?.id === lead.id) {
        setSelectedLead(null);
      }
      addToast('Lead supprimé.', 'success');
    } catch {
      addToast('Impossible de supprimer ce lead.', 'error');
    }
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
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrer par secteur d'activité"
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700"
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
              className="text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700"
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
                placeholder="Rechercher entreprise, téléphone, secteur, ville, UTM..."
                className="leads-search-input"
              />
            </div>
          </div>
        </div>

        <div className="leads-card">
          {loading ? (
            <div className="p-10 text-center text-slate-500 flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              Chargement des leads...
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              Aucun lead ne correspond aux filtres sélectionnés.
            </div>
          ) : (
            <div className="leads-table-scroll">
              <table className="leads-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Société / Contact</th>
                    <th>Téléphone</th>
                    <th>Ville / Sites</th>
                    <th>Service</th>
                    <th>Origine / UTM</th>
                    <th>Statut</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => {
                    const waHref = formatWaHref(lead.phone);
                    const isConverting = convertingId === lead.id;
                    return (
                      <tr key={lead.id}>
                        <td className="whitespace-nowrap text-slate-600">
                          <div className="font-semibold text-slate-800">
                            #{lead.id}
                          </div>
                          <div className="text-xs">
                            {formatDateTime(lead.created_at)}
                          </div>
                        </td>
                        <td>
                          <div className="font-bold text-slate-900">
                            {lead.entity_name}
                          </div>
                          {lead.contact_name &&
                            lead.contact_name !== lead.entity_name && (
                              <div className="text-xs text-slate-500">
                                Contact : {lead.contact_name}
                              </div>
                            )}
                          {lead.notes && (
                            <div
                              className="text-xs text-slate-500 max-w-[240px] truncate"
                              title={lead.notes}
                            >
                              {lead.notes}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:${lead.phone}`}
                              className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
                            >
                              <Phone size={13} />
                              {lead.phone}
                            </a>
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Écrire sur WhatsApp"
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              >
                                <MessageCircle size={13} />
                              </a>
                            )}
                          </div>
                        </td>
                        <td>{lead.city || '—'}</td>
                        <td>
                          <div className="font-medium text-slate-800">
                            {lead.service || '—'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {lead.channel_display || lead.channel}
                          </div>
                          {(lead.secteur_activite || lead.mode_contact_prefere) && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {lead.secteur_activite && (
                                <span className="lead-utm-pill">
                                  {lead.secteur_activite}
                                </span>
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
                        </td>
                        <td>
                          {lead.utm_source || lead.utm_campaign || lead.gclid ? (
                            <div className="flex flex-wrap gap-1">
                              {lead.utm_source && (
                                <span className="lead-utm-pill">
                                  {lead.utm_source}
                                </span>
                              )}
                              {lead.utm_campaign && (
                                <span className="lead-utm-pill">
                                  {lead.utm_campaign}
                                </span>
                              )}
                              {lead.gclid && (
                                <span className="lead-utm-pill">Google Ads</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Direct / Organique
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`lead-status-badge lead-status-${lead.statut}`}
                          >
                            {STATUS_LABELS[lead.statut] || lead.statut}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openDetailModal(lead)}
                              className="lead-btn-secondary"
                            >
                              Suivi
                            </button>
                            {lead.converted_demande ? (
                              <button
                                type="button"
                                onClick={() => navigate('/demandes')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                              >
                                <CheckCircle2 size={13} />
                                Demande #{lead.converted_demande}
                                <ExternalLink size={12} />
                              </button>
                            ) : (
                              canConvert && (
                                <button
                                  type="button"
                                  onClick={() => handleConvert(lead)}
                                  disabled={isConverting}
                                  className="lead-btn-primary"
                                >
                                  {isConverting ? (
                                    <Loader2 size={13} className="animate-spin" />
                                  ) : (
                                    <ArrowRightCircle size={13} />
                                  )}
                                  Transformer en demande
                                </button>
                              )
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(lead)}
                                title="Supprimer"
                                className="lead-btn-danger"
                              >
                                <Trash2 size={14} />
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

      {selectedLead && (
        <div
          className="lead-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLead(null);
          }}
        >
          <div className="lead-modal">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Lead #{selectedLead.id}
                  </span>
                  <span
                    className={`lead-status-badge lead-status-${selectedLead.statut}`}
                  >
                    {STATUS_LABELS[selectedLead.statut] || selectedLead.statut}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-1">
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
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 border-0 cursor-pointer"
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4">
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Téléphone
                </div>
                <div className="font-bold text-slate-900">
                  {selectedLead.phone}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Ville / Sites
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedLead.city || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Service demandé
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedLead.service || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Secteur d&apos;activité
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedLead.secteur_activite || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Mode de contact préféré
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedLead.mode_contact_prefere
                    ? CONTACT_MODE_LABELS[selectedLead.mode_contact_prefere.toLowerCase()] ||
                      selectedLead.mode_contact_prefere
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Email / Contact
                </div>
                <div className="font-semibold text-slate-900">
                  {selectedLead.email || selectedLead.contact_name || '—'}
                </div>
              </div>
              {selectedLead.notes && (
                <div className="sm:col-span-2">
                  <div className="text-xs font-semibold text-slate-500 mb-1">
                    Précisions saisies par le prospect
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-slate-800 whitespace-pre-wrap">
                    {selectedLead.notes}
                  </div>
                </div>
              )}
              <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-500 mb-1.5">
                  Provenance marketing
                </div>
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

            <div className="space-y-3 mb-5">
              {selectedLead.statut !== 'converti' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Statut commercial
                  </label>
                  <select
                    value={editStatut}
                    onChange={(e) =>
                      setEditStatut(e.target.value as ContactLeadStatus)
                    }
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
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notes de suivi commercial
                </label>
                <textarea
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

            {selectedLead.converted_demande ? (
              <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <div>
                  <div className="text-sm font-bold text-emerald-900">
                    Converti en Demande #{selectedLead.converted_demande}
                  </div>
                  <div className="text-xs text-emerald-700">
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
            ) : (
              canConvert && (
                <div className="border-t border-slate-200 pt-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    Transformer ce contact en vraie demande
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <select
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
                      onClick={() =>
                        handleConvert(selectedLead, convertService)
                      }
                      disabled={convertingId === selectedLead.id}
                      className="lead-btn-primary"
                    >
                      {convertingId === selectedLead.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <ArrowRightCircle size={15} />
                      )}
                      Transformer en demande
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
