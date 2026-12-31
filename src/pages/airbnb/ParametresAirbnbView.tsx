import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  History,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  createGrilleTarifaireVersion,
  extractResults,
  getActiveGrilleTarifaire,
  getCurrentAirbnbConfig,
  getGrillesTarifaires,
  getJournalAuditAirbnb,
  lancerCronAirbnb,
  updateAirbnbConfig,
} from '../../api/airbnb';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type {
  AirbnbConfig,
  GrilleTarifaireVersion,
  JournalAuditAirbnb,
} from '../../types/airbnb';
import './AirbnbCore.css';
import './AirbnbModule.css';
import './ParametresAirbnb.css';

type TabKey = 'config' | 'grilles' | 'crons' | 'audit';
type CronJobId =
  | 'remontee_tdb_18h'
  | 'dispatch_whatsapp_20h'
  | 'sync_ical_turnovers'
  | 'verifier_suspensions_clients'
  | 'generer_factures_airbnb'
  | 'relances_execution_airbnb'
  | 'verifier_seuil_conciergerie';

const CRON_DEFINITIONS: Array<{
  job: CronJobId;
  label: string;
  schedule: string;
  description: string;
  allowedRoles: string[];
}> = [
  {
    job: 'remontee_tdb_18h',
    label: 'Remontée TDB J+1 (18h00)',
    schedule: '18:00 quotidien',
    description: 'Fait remonter les commandes du lendemain dans le TDB Opérations.',
    allowedRoles: ['admin', 'responsable_operations', 'charge_operations'],
  },
  {
    job: 'dispatch_whatsapp_20h',
    label: 'Dispatch WhatsApp Équipes (20h00)',
    schedule: '20:00 quotidien',
    description: 'Envoie les fiches missions PDF & consignes aux intervenantes / runners.',
    allowedRoles: ['admin', 'responsable_operations', 'charge_operations'],
  },
  {
    job: 'sync_ical_turnovers',
    label: 'Synchronisation iCal Turnovers',
    schedule: '3× / jour',
    description: 'Lit tous les flux iCal actifs et crée les propositions de check-out.',
    allowedRoles: ['admin', 'responsable_operations', 'charge_operations'],
  },
  {
    job: 'relances_execution_airbnb',
    label: 'Relances Exécution (+2h, fin journée, J+1/J+7)',
    schedule: 'Toutes les heures',
    description: 'Détecte les démarrages en retard (+2h), clôtures manquantes et relances objets trouvés J+1 / J+7.',
    allowedRoles: ['admin', 'responsable_operations', 'charge_operations'],
  },
  {
    job: 'verifier_suspensions_clients',
    label: 'Vérification Suspensions & Impayés',
    schedule: 'Quotidien 08h00',
    description: 'Suspend automatiquement les comptes en facture échue et bloque les commandes futures.',
    allowedRoles: ['admin', 'responsable_facturation'],
  },
  {
    job: 'generer_factures_airbnb',
    label: 'Génération Factures de Cycle (11 / 26)',
    schedule: '11 & 26 du mois',
    description: 'Génère les factures fin de quinzaine / fin de mois et applique les bascules probatoires.',
    allowedRoles: ['admin', 'responsable_facturation'],
  },
  {
    job: 'verifier_seuil_conciergerie',
    label: 'Vérification Seuil Conciergerie (3 biens)',
    schedule: 'Mensuel / Quotidien',
    description: 'Contrôle le seuil des 3 biens actifs, émet les préavis 15j et reclasse si non régularisé.',
    allowedRoles: ['admin', 'responsable_commercial'],
  },
];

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
  torchon: 'Torchon',
  autre: 'Autre article',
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

export function ParametresAirbnbView() {
  const { user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const role = user?.role || '';
  const isAdmin = role === 'admin';
  const canReadAudit = [
    'admin',
    'moderateur',
    'responsable_commercial',
    'responsable_facturation',
    'responsable_operations',
  ].includes(role);

  const todayIso = useMemo(() => getTodayIso(), []);

  const [activeTab, setActiveTab] = useState<TabKey>('config');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const [config, setConfig] = useState<AirbnbConfig | null>(null);
  const [draft, setDraft] = useState<AirbnbConfig | null>(null);
  const [zonesText, setZonesText] = useState<string>('');
  const [grilles, setGrilles] = useState<GrilleTarifaireVersion[]>([]);
  const [activeGrille, setActiveGrille] = useState<GrilleTarifaireVersion | null>(null);
  const [auditLogs, setAuditLogs] = useState<JournalAuditAirbnb[]>([]);

  // Publish Grille Version Modal (Admin Only)
  const [publishOpen, setPublishOpen] = useState<boolean>(false);
  const [versionLabel, setVersionLabel] = useState<string>('');
  const [dateVigueur, setDateVigueur] = useState<string>(todayIso);
  const [publishing, setPublishing] = useState<boolean>(false);

  // Crons
  const [cronDate, setCronDate] = useState<string>(todayIso);
  const [runningCron, setRunningCron] = useState<CronJobId | null>(null);
  const [cronOutput, setCronOutput] = useState<{ job: string; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, grillesRes, activeRes] = await Promise.all([
        getCurrentAirbnbConfig(),
        getGrillesTarifaires(),
        getActiveGrilleTarifaire().catch(() => ({ data: null })),
      ]);
      setConfig(cfgRes.data);
      setDraft(cfgRes.data);
      setZonesText((cfgRes.data.zones_eloignees_list || []).join(', '));
      setGrilles(extractResults<GrilleTarifaireVersion>(grillesRes.data));
      setActiveGrille(activeRes.data);

      if (canReadAudit) {
        try {
          const audRes = await getJournalAuditAirbnb();
          setAuditLogs(extractResults<JournalAuditAirbnb>(audRes.data));
        } catch {
          setAuditLogs([]);
        }
      }
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors du chargement des paramètres Airbnb.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [canReadAudit, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleField = <K extends keyof AirbnbConfig>(key: K, value: AirbnbConfig[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSaveConfig = async () => {
    if (!isAdmin || !config || !draft) return;
    setSaving(true);
    try {
      const payload: Partial<AirbnbConfig> = {
        prix_studio: Number(draft.prix_studio),
        prix_1ch: Number(draft.prix_1ch),
        prix_2ch: Number(draft.prix_2ch),
        prix_3ch: Number(draft.prix_3ch),
        prix_4ch: Number(draft.prix_4ch),
        prix_5ch: Number(draft.prix_5ch),
        prix_villa_riad: Number(draft.prix_villa_riad),
        intervenantes_par_typologie: draft.intervenantes_par_typologie,
        seuil_biens_conciergerie: Number(draft.seuil_biens_conciergerie),
        tarif_repli_standard: Number(draft.tarif_repli_standard),
        delai_verif_seuil_mois: Number(draft.delai_verif_seuil_mois),
        preavis_reclassement_jours: Number(draft.preavis_reclassement_jours),
        supplement_zone_eloignee: Number(draft.supplement_zone_eloignee),
        zones_eloignees_list: zonesText
          .split(',')
          .map((z) => z.trim())
          .filter(Boolean),
        prix_reassort_essentiel: Number(draft.prix_reassort_essentiel),
        prix_reassort_confort: Number(draft.prix_reassort_confort),
        prix_video: Number(draft.prix_video),
        prix_materiel: Number(draft.prix_materiel),
        tarif_remise_en_etat_heure: Number(draft.tarif_remise_en_etat_heure),
        prix_set_linge_standard: Number(draft.prix_set_linge_standard),
        prix_piece_supp_linge: Number(draft.prix_piece_supp_linge),
        forfait_min_linge: Number(draft.forfait_min_linge),
        sets_rechange_requis: Number(draft.sets_rechange_requis),
        delai_lavage_heures: Number(draft.delai_lavage_heures),
        remplissage_max_filet_pct: Number(draft.remplissage_max_filet_pct),
        ecart_tolere_pieces: Number(draft.ecart_tolere_pieces),
        cutoff_matin: draft.cutoff_matin,
        cutoff_apres_midi: draft.cutoff_apres_midi,
        cutoff_apres_midi_illimite: draft.cutoff_apres_midi_illimite,
        jour_emission_mensuelle: Number(draft.jour_emission_mensuelle),
        delai_paiement_jours: Number(draft.delai_paiement_jours),
        duree_probatoire_mois: Number(draft.duree_probatoire_mois),
        ical_frequence_jour: Number(draft.ical_frequence_jour),
        ical_heure_defaut: draft.ical_heure_defaut,
        ical_horizon_jours: Number(draft.ical_horizon_jours),
      };
      const res = await updateAirbnbConfig(config.id, payload);
      setConfig(res.data);
      setDraft(res.data);
      addToast('Paramètres Airbnb enregistrés avec succès.', 'success');
      if (canReadAudit) {
        const audRes = await getJournalAuditAirbnb().catch(() => null);
        if (audRes) setAuditLogs(extractResults<JournalAuditAirbnb>(audRes.data));
      }
    } catch (err) {
      addToast(extractApiError(err, "Erreur lors de l'enregistrement des paramètres."), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishGrille = async () => {
    if (!isAdmin || !draft) return;
    if (!versionLabel.trim() || !dateVigueur) {
      addToast('Le libellé de version et la date d’entrée en vigueur sont obligatoires.', 'warning');
      return;
    }
    setPublishing(true);
    try {
      await createGrilleTarifaireVersion({
        version_label: versionLabel.trim(),
        date_entree_vigueur: dateVigueur,
        tarifs_json: {
          studio: Number(draft.prix_studio),
          '1ch': Number(draft.prix_1ch),
          '2ch': Number(draft.prix_2ch),
          '3ch': Number(draft.prix_3ch),
          '4ch': Number(draft.prix_4ch),
          '5ch': Number(draft.prix_5ch),
          villa_riad: Number(draft.prix_villa_riad),
          repli_standard: Number(draft.tarif_repli_standard),
          zone_eloignee: Number(draft.supplement_zone_eloignee),
          reassort_essentiel: Number(draft.prix_reassort_essentiel),
          reassort_confort: Number(draft.prix_reassort_confort),
          video: Number(draft.prix_video),
          materiel: Number(draft.prix_materiel),
          remise_en_etat_heure: Number(draft.tarif_remise_en_etat_heure),
          set_linge: Number(draft.prix_set_linge_standard),
          piece_supp_linge: Number(draft.prix_piece_supp_linge),
          forfait_min_linge: Number(draft.forfait_min_linge),
        },
        intervenantes_json: draft.intervenantes_par_typologie || { villa_riad: 2 },
        config_snapshot: { ...draft },
      });
      addToast(`Nouvelle grille tarifaire "${versionLabel.trim()}" publiée.`, 'success');
      setPublishOpen(false);
      setVersionLabel('');
      await loadData();
    } catch (err) {
      addToast(extractApiError(err, 'Erreur lors de la publication de la grille versionnée.'), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleRunCron = async (job: CronJobId) => {
    setRunningCron(job);
    try {
      const res = await lancerCronAirbnb({ job, date: cronDate || undefined });
      setCronOutput({
        job,
        text: res.data?.output || JSON.stringify(res.data, null, 2),
      });
      addToast(`Tâche "${job}" exécutée.`, 'success');
    } catch (err) {
      addToast(extractApiError(err, `Erreur lors de l'exécution de ${job}.`), 'error');
    } finally {
      setRunningCron(null);
    }
  };

  const setCompositionEntries = useMemo(() => {
    const comp = draft?.set_composition_standard || {};
    return Object.entries(comp);
  }, [draft]);

  const authorizedCrons = useMemo(
    () => CRON_DEFINITIONS.filter((c) => isAdmin || c.allowedRoles.includes(role)),
    [isAdmin, role]
  );

  return (
    <div className="ab-page pa-page">
      <div className="ab-header">
        <div>
          <h1 className="ab-title">Paramètres & Grilles Tarifaires Airbnb</h1>
          <p className="ab-subtitle">
            Grilles tarifaires versionnées, règles linge & immuabilité des sets, cut-offs, cycles de facturation, crons et audit.
          </p>
        </div>
        <div className="pa-top-actions">
          {activeGrille && (
            <span className="pa-badge pa-badge--green">
              <Sparkles size={12} /> Grille active : {activeGrille.version_label} (vigueur {activeGrille.date_entree_vigueur})
            </span>
          )}
          {isAdmin && draft && (
            <>
              <button
                type="button"
                className="ab-btn ab-btn--ghost"
                onClick={() => {
                  setVersionLabel('');
                  setDateVigueur(todayIso);
                  setPublishOpen(true);
                }}
              >
                <Plus size={14} /> Publier nouvelle grille versionnée
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={saving}
                onClick={handleSaveConfig}
              >
                <Save size={14} /> {saving ? 'Enregistrement...' : 'Enregistrer paramètres'}
              </button>
            </>
          )}
          <button
            type="button"
            className="ab-btn ab-btn--ghost"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualiser
          </button>
        </div>
      </div>

      {!isAdmin && (
        <div className="pa-callout pa-callout--gold" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Lock size={16} />
          <div>
            <strong>Mode consultation uniquement ({role || 'utilisateur'}) :</strong> seuls les Administrateurs peuvent modifier la configuration ou publier une nouvelle version de grille tarifaire.
          </div>
        </div>
      )}

      {/* Subtabs */}
      <div className="ab-subtabs">
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'config' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('config')}
        >
          <Settings size={14} /> Configuration & Tarifs
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'grilles' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('grilles')}
        >
          <Layers size={14} /> Historique des Grilles ({grilles.length})
        </button>
        <button
          type="button"
          className={`ab-subtab ${activeTab === 'crons' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('crons')}
        >
          <Clock size={14} /> Crons & Automatisations ({authorizedCrons.length})
        </button>
        {canReadAudit && (
          <button
            type="button"
            className={`ab-subtab ${activeTab === 'audit' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('audit')}
          >
            <History size={14} /> Journal d'Audit ({auditLogs.length})
          </button>
        )}
      </div>

      {/* TAB 1: CONFIG & TARIFS */}
      {activeTab === 'config' && (
        <>
          {!draft ? (
            <div className="ab-card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
              {loading ? 'Chargement de la configuration...' : 'Configuration introuvable.'}
            </div>
          ) : (
            <div className="pa-grid">
              {/* Card 1: Tarifs ménage par typologie */}
              <div className="pa-card">
                <h3 className="pa-card-title">Tarifs Ménage par Typologie (DH)</h3>
                <div className="pa-form-grid">
                  <div className="ab-field">
                    <label className="ab-label">Studio (défaut 130)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_studio}
                      onChange={(e) => handleField('prix_studio', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">1 chambre (défaut 130)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_1ch}
                      onChange={(e) => handleField('prix_1ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">2 chambres (défaut 160)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_2ch}
                      onChange={(e) => handleField('prix_2ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">3 chambres (défaut 190)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_3ch}
                      onChange={(e) => handleField('prix_3ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">4 chambres (défaut 220)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_4ch}
                      onChange={(e) => handleField('prix_4ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">5 chambres (défaut 250)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_5ch}
                      onChange={(e) => handleField('prix_5ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Villa / Riad (défaut 300 — 2 interv.)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_villa_riad}
                      onChange={(e) => handleField('prix_villa_riad', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Intervenantes Villa / Riad</label>
                    <input
                      type="number"
                      min="1"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.intervenantes_par_typologie?.villa_riad ?? 2}
                      onChange={(e) =>
                        handleField('intervenantes_par_typologie', {
                          ...(draft.intervenantes_par_typologie || {}),
                          villa_riad: Number(e.target.value) || 2,
                        })
                      }
                    />
                  </div>
                </div>

                {/* Grille Hôte (1-2 biens, TTC — V6 RC4) */}
                <h4 style={{ marginTop: 16, marginBottom: 8, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  Grille Hôte Particulier (1–2 biens, TTC — alignée V6 RC4)
                </h4>
                <div className="pa-form-grid">
                  <div className="ab-field">
                    <label className="ab-label">Hôte Studio (180 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_studio ?? 180}
                      onChange={(e) => handleField('prix_hote_studio', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte 1 Chambre (180 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_1ch ?? 180}
                      onChange={(e) => handleField('prix_hote_1ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte 2 Chambres (210 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_2ch ?? 210}
                      onChange={(e) => handleField('prix_hote_2ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte 3 Chambres (240 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_3ch ?? 240}
                      onChange={(e) => handleField('prix_hote_3ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte 4 Chambres (270 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_4ch ?? 270}
                      onChange={(e) => handleField('prix_hote_4ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte 5 Chambres (300 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_5ch ?? 300}
                      onChange={(e) => handleField('prix_hote_5ch', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Hôte Villa / Riad (400 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_hote_villa_riad ?? 400}
                      onChange={(e) => handleField('prix_hote_villa_riad', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Supplément Marrakech / interv. (+50 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.surcharge_marrakech_par_intervenante ?? 50}
                      onChange={(e) => handleField('surcharge_marrakech_par_intervenante', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">TVA B2B Conciergerie</label>
                    <select
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.tva_active_conciergerie ? 'true' : 'false'}
                      onChange={(e) => handleField('tva_active_conciergerie', e.target.value === 'true')}
                    >
                      <option value="false">Affichage DH HT (TVA non ajoutée auto)</option>
                      <option value="true">Ajouter TVA ({draft.tva_taux ?? 20}%) sur factures B2B</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Card 2: Options, Zones, Seuil Conciergerie */}
              <div className="pa-card">
                <h3 className="pa-card-title">Options, Zones & Seuil Conciergerie</h3>
                <div className="pa-form-grid">
                  <div className="ab-field">
                    <label className="ab-label">Seuil biens conciergerie (3)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.seuil_biens_conciergerie}
                      onChange={(e) => handleField('seuil_biens_conciergerie', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Tarif repli si sous seuil (240 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.tarif_repli_standard}
                      onChange={(e) => handleField('tarif_repli_standard', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Supplément zone éloignée (50 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.supplement_zone_eloignee}
                      onChange={(e) => handleField('supplement_zone_eloignee', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Remise en état (60 DH/h)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.tarif_remise_en_etat_heure}
                      onChange={(e) => handleField('tarif_remise_en_etat_heure', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Réassort Essentiel (49 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_reassort_essentiel}
                      onChange={(e) => handleField('prix_reassort_essentiel', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Réassort Confort (79 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_reassort_confort}
                      onChange={(e) => handleField('prix_reassort_confort', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Option Vidéo (10 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_video}
                      onChange={(e) => handleField('prix_video', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Option Matériel (29 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_materiel}
                      onChange={(e) => handleField('prix_materiel', e.target.value)}
                    />
                  </div>
                </div>
                <div className="ab-field">
                  <label className="ab-label">Liste des zones éloignées (séparées par virgule)</label>
                  <input
                    type="text"
                    className="ab-input"
                    disabled={!isAdmin}
                    value={zonesText}
                    onChange={(e) => setZonesText(e.target.value)}
                  />
                </div>
              </div>

              {/* Card 3: Linge & Immuabilité Set Composition */}
              <div className="pa-card">
                <h3 className="pa-card-title">
                  <ShieldCheck size={16} /> Linge & Immuabilité du Set Standard
                </h3>
                <div className="pa-callout pa-callout--gold">
                  <strong>Immuabilité contractuelle (Brief §9 & §12.5) :</strong> la composition du set standard ci-dessous est affichée en lecture seule pour garantir l'intégrité historique des comptages et facturations passées.
                </div>

                <div className="pa-set-grid">
                  {setCompositionEntries.map(([art, qty]) => (
                    <div className="pa-set-pill" key={art}>
                      <span>{ARTICLE_LABELS[art] || art}</span>
                      <strong>× {qty}</strong>
                    </div>
                  ))}
                </div>

                {draft.articles_hors_set && draft.articles_hors_set.length > 0 && (
                  <div style={{ fontSize: 12, color: '#475569' }}>
                    <strong>Articles hors set (pièces supp.) :</strong>{' '}
                    {draft.articles_hors_set
                      .map((a) =>
                        typeof a === 'string'
                          ? ARTICLE_LABELS[a] || a
                          : a.label || ARTICLE_LABELS[a.code] || a.code
                      )
                      .join(', ')}
                  </div>
                )}

                <div className="pa-form-grid">
                  <div className="ab-field">
                    <label className="ab-label">Prix Set Linge Standard (50 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_set_linge_standard}
                      onChange={(e) => handleField('prix_set_linge_standard', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Prix Pièce Supp. (5 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.prix_piece_supp_linge}
                      onChange={(e) => handleField('prix_piece_supp_linge', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Forfait Minimum Linge (50 DH)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.forfait_min_linge}
                      onChange={(e) => handleField('forfait_min_linge', e.target.value)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Sets rechange requis (3)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.sets_rechange_requis}
                      onChange={(e) => handleField('sets_rechange_requis', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Délai lavage laverie (48h)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.delai_lavage_heures}
                      onChange={(e) => handleField('delai_lavage_heures', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Remplissage max filet (% — 60%)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.remplissage_max_filet_pct}
                      onChange={(e) => handleField('remplissage_max_filet_pct', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Écart toléré pièces (0)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.ecart_tolere_pieces}
                      onChange={(e) => handleField('ecart_tolere_pieces', Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Card 4: Cut-offs, Facturation & iCal */}
              <div className="pa-card">
                <h3 className="pa-card-title">Cut-offs, Cycles Facturation & iCal</h3>
                <div className="pa-form-grid">
                  <div className="ab-field">
                    <label className="ab-label">Cut-off Matin (&lt;12h — veille 21h)</label>
                    <input
                      type="time"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={(draft.cutoff_matin || '21:00').slice(0, 5)}
                      onChange={(e) => handleField('cutoff_matin', `${e.target.value}:00`)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Après-midi (&gt;=12h) toute la veille</label>
                    <select
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.cutoff_apres_midi_illimite ? 'true' : 'false'}
                      onChange={(e) =>
                        handleField('cutoff_apres_midi_illimite', e.target.value === 'true')
                      }
                    >
                      <option value="true">Oui — Toute la veille (jusqu'à 23h59)</option>
                      <option value="false">Non — Heure limite fixe</option>
                    </select>
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Jour émission mensuelle (26)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.jour_emission_mensuelle}
                      onChange={(e) => handleField('jour_emission_mensuelle', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Délai paiement échéance (4j)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.delai_paiement_jours}
                      onChange={(e) => handleField('delai_paiement_jours', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Durée probatoire (2 mois)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.duree_probatoire_mois}
                      onChange={(e) => handleField('duree_probatoire_mois', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Préavis reclassement (15j)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.preavis_reclassement_jours}
                      onChange={(e) =>
                        handleField('preavis_reclassement_jours', Number(e.target.value))
                      }
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Synchro iCal / jour (3)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.ical_frequence_jour}
                      onChange={(e) => handleField('ical_frequence_jour', Number(e.target.value))}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Heure défaut iCal (11h00)</label>
                    <input
                      type="time"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={(draft.ical_heure_defaut || '11:00').slice(0, 5)}
                      onChange={(e) => handleField('ical_heure_defaut', `${e.target.value}:00`)}
                    />
                  </div>
                  <div className="ab-field">
                    <label className="ab-label">Horizon lecture iCal (60j)</label>
                    <input
                      type="number"
                      className="ab-input"
                      disabled={!isAdmin}
                      value={draft.ical_horizon_jours}
                      onChange={(e) => handleField('ical_horizon_jours', Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: HISTORIQUE DES GRILLES VERSIONNEES */}
      {activeTab === 'grilles' && (
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Version</th>
                <th>Entrée en vigueur</th>
                <th>Statut</th>
                <th>Notification veille</th>
                <th>Tarifs snapshot</th>
                <th>Créée par</th>
                <th>Date création</th>
              </tr>
            </thead>
            <tbody>
              {grilles.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Aucune version de grille tarifaire enregistrée.
                  </td>
                </tr>
              ) : (
                grilles.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <strong>{g.version_label}</strong>
                    </td>
                    <td>{g.date_entree_vigueur}</td>
                    <td>
                      <span className={`pa-badge ${g.is_active ? 'pa-badge--green' : 'pa-badge--slate'}`}>
                        {g.is_active ? 'Active' : 'Archivée (immuable)'}
                      </span>
                    </td>
                    <td>{g.notified_veille ? 'Envoyée' : 'En attente / N/A'}</td>
                    <td style={{ fontSize: 11.5, color: '#334155', maxWidth: 320 }}>
                      Studio {g.tarifs_json?.studio ?? '—'} • 1ch {g.tarifs_json?.['1ch'] ?? '—'} • 2ch{' '}
                      {g.tarifs_json?.['2ch'] ?? '—'} • 3ch {g.tarifs_json?.['3ch'] ?? '—'} • Villa{' '}
                      {g.tarifs_json?.villa_riad ?? '—'} DH
                    </td>
                    <td>{g.created_by_name || 'Système'}</td>
                    <td>{formatDateTimeFr(g.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: CRONS & AUTOMATISATIONS */}
      {activeTab === 'crons' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="pa-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div>
              <strong>Déclenchement manuel des tâches automatisées Airbnb</strong>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Les tâches disponibles respectent strictement le cloisonnement de votre rôle ({role}).
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Date de référence :</label>
              <input
                type="date"
                className="ab-input"
                style={{ width: 165 }}
                value={cronDate}
                onChange={(e) => setCronDate(e.target.value)}
              />
            </div>
          </div>

          {authorizedCrons.length === 0 ? (
            <div className="ab-card" style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>
              Votre rôle ne dispose pas d'autorisation pour déclencher les tâches automatisées.
            </div>
          ) : (
            <div className="pa-cron-grid">
              {authorizedCrons.map((c) => (
                <div className="pa-cron-card" key={c.job}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>{c.label}</strong>
                    <span className="pa-badge pa-badge--teal">{c.schedule}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.45 }}>
                    {c.description}
                  </p>
                  <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                    <button
                      type="button"
                      className="ab-btn ab-btn--primary ab-btn--sm"
                      disabled={runningCron === c.job}
                      onClick={() => handleRunCron(c.job)}
                    >
                      <Play size={12} /> {runningCron === c.job ? 'Exécution...' : 'Exécuter maintenant'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {cronOutput && (
            <div className="pa-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Sortie d'exécution — {cronOutput.job}</strong>
                <button
                  type="button"
                  className="ab-btn ab-btn--ghost ab-btn--sm"
                  onClick={() => setCronOutput(null)}
                >
                  Fermer
                </button>
              </div>
              <pre className="pa-cron-output">{cronOutput.text}</pre>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: JOURNAL D'AUDIT AIRBNB */}
      {activeTab === 'audit' && canReadAudit && (
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Entité</th>
                <th>Action</th>
                <th>Utilisateur</th>
                <th>Motif</th>
                <th>Avant / Après</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Aucune entrée dans le journal d'audit.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTimeFr(log.timestamp)}</td>
                    <td>
                      {log.entite} #{log.entite_id}
                    </td>
                    <td>
                      <span className="pa-badge pa-badge--teal">{log.action}</span>
                    </td>
                    <td>{log.user_name || 'Système'}</td>
                    <td style={{ maxWidth: 240 }}>{log.motif || '—'}</td>
                    <td style={{ fontSize: 11.5, color: '#475569', maxWidth: 300 }}>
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

      {/* PUBLISH GRILLE VERSION MODAL (ADMIN ONLY) */}
      {publishOpen && (
        <div className="ab-modal-overlay" onClick={() => setPublishOpen(false)}>
          <div className="ab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ab-modal-head">
              <h3>Publier une nouvelle grille tarifaire versionnée</h3>
              <button type="button" className="ab-btn ab-btn--ghost ab-btn--sm" onClick={() => setPublishOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pa-callout pa-callout--teal">
                Crée un instantané immuable des tarifs actuellement saisis dans le formulaire. Les commandes passées conservent toujours leur grille d'origine.
              </div>
              <div className="ab-field">
                <label className="ab-label">Libellé de version *</label>
                <input
                  type="text"
                  className="ab-input"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  placeholder="Ex: Grille Tarifaire 2026-S2"
                />
              </div>
              <div className="ab-field">
                <label className="ab-label">Date d'entrée en vigueur *</label>
                <input
                  type="date"
                  className="ab-input"
                  value={dateVigueur}
                  onChange={(e) => setDateVigueur(e.target.value)}
                />
              </div>
            </div>
            <div className="ab-modal-foot">
              <button type="button" className="ab-btn ab-btn--ghost" onClick={() => setPublishOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="ab-btn ab-btn--primary"
                disabled={publishing || !versionLabel.trim() || !dateVigueur}
                onClick={handlePublishGrille}
              >
                {publishing ? 'Publication...' : 'Publier la version'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default ParametresAirbnbView;
