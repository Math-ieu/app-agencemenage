/**
 * CreateOffreSimpleModal.tsx
 * Modal réutilisable de création / édition d'un code promo simple ou campagne d'abonnement (ex. AM2027).
 */
import { useMemo, useState } from 'react';
import { X, Copy, RefreshCw, Save, Rocket, Sparkles } from 'lucide-react';
import {
  TYPES_REDUCTION, SEGMENTS_CLIENT,
  SERVICES_PARTICULIER, SERVICES_ENTREPRISE,
} from '@/lib/marketing-constants';
import { getAm2027PromoPreset } from '@/api/client';
import { useToastStore } from '@/store/toast';

export interface FixedPackageRule {
  code: string;
  label: string;
  cities: string[];
  frequency_per_week: number;
  people: number;
  hours: number;
  grand_enabled: boolean;
  grand_people: number;
  grand_hours: number;
  base_passages: number;
  fixed_price_4: number;
  extra_standard_passage_price: number;
  min_passages: number;
  max_passages: number;
  includes_city_base_transport: boolean;
}

export interface PromoPricingRules {
  strategy?: 'standard' | 'best_of_fixed_or_percent';
  rounding_step?: number;
  compare_with_standard_subscription?: boolean;
  no_cumulative_discount?: boolean;
  apply_on?: string;
  min_start_passages?: number;
  preserve_on_renewal?: boolean;
  fixed_packages?: FixedPackageRule[];
}

export interface PromoFormState {
  nom: string;
  statut: string;
  code_promo: string;
  promo_type?: 'simple' | 'bd';
  type_reduction: string;
  valeur_reduction: string;
  segment_client: string;
  statut_client: string;
  services: string[];
  canaux: string[];
  villes?: string[];
  modes_reservation?: string[];
  minimum_commande?: string;
  plafond_reduction?: string;
  cumulable?: boolean;
  preserve_on_renewal?: boolean;
  min_passages_per_month?: string;
  pricing_rules?: PromoPricingRules | null;
  message_promotionnel: string;
  date_debut: string;
  date_fin: string;
  date_indeterminee: boolean;
  limit_uses?: string;
  one_use_per_client: boolean;
}

interface Props {
  form: PromoFormState;
  setForm: React.Dispatch<React.SetStateAction<PromoFormState>>;
  onClose: () => void;
  onSubmit: (forcedStatus?: string) => void;
}

const VILLES_DISPONIBLES = ['Casablanca', 'Rabat', 'Marrakech'] as const;
const MODES_DISPONIBLES = [
  { value: 'abonnement', label: 'Abonnement' },
  { value: 'oneshot', label: 'Ponctuel' },
] as const;

export function CreateOffreSimpleModal({ form, setForm, onClose, onSubmit }: Props) {
  const [loadingPreset, setLoadingPreset] = useState(false);

  /** Services filtrés selon le segment sélectionné */
  const servicesDisponibles = useMemo(() => {
    if (form.segment_client === 'entreprise') return [...SERVICES_ENTREPRISE];
    return [...SERVICES_PARTICULIER];
  }, [form.segment_client]);

  const { addToast } = useToastStore();

  const handleSegmentChange = (v: string) => {
    setForm((prev) => ({ ...prev, segment_client: v, services: [] }));
  };

  const toggleService = (s: string) => {
    setForm((prev) => ({
      ...prev,
      services: prev.services.includes(s)
        ? prev.services.filter((x) => x !== s)
        : [...prev.services, s],
    }));
  };

  const toggleVille = (ville: string) => {
    setForm((prev) => {
      const current = prev.villes || [];
      return {
        ...prev,
        villes: current.includes(ville)
          ? current.filter((x) => x !== ville)
          : [...current, ville],
      };
    });
  };

  const toggleMode = (modeVal: string) => {
    setForm((prev) => {
      const current = prev.modes_reservation || [];
      return {
        ...prev,
        modes_reservation: current.includes(modeVal)
          ? current.filter((x) => x !== modeVal)
          : [...current, modeVal],
      };
    });
  };

  const handleLoadAm2027Preset = async () => {
    setLoadingPreset(true);
    try {
      const res = await getAm2027PromoPreset();
      const preset = res.data;
      setForm((prev) => ({
        ...prev,
        nom: prev.nom || preset.name || 'Campagne Nouvel An 2027 — Abonnement Ménage Standard',
        code_promo: prev.code_promo || preset.code || 'AM2027',
        type_reduction: preset.reduction_type || 'pourcentage',
        valeur_reduction: String(preset.reduction ?? 23),
        segment_client: preset.segment || 'particulier',
        statut_client: 'tous',
        services: Array.isArray(preset.services) ? preset.services : ['Ménage Standard'],
        villes: Array.isArray(preset.villes) ? preset.villes : ['Casablanca', 'Rabat', 'Marrakech'],
        modes_reservation: Array.isArray(preset.modes_reservation) ? preset.modes_reservation : ['abonnement'],
        date_debut: preset.valid_from || '2026-12-25',
        date_fin: preset.valid_until || '2027-01-31',
        date_indeterminee: false,
        cumulable: false,
        preserve_on_renewal: Boolean(preset.preserve_on_renewal ?? true),
        min_passages_per_month: String(preset.min_passages_per_month ?? 2),
        pricing_rules: preset.pricing_rules || null,
      }));
      addToast('Modèle AM2027 prérempli (enregistrable en brouillon ou actif).', 'success');
    } catch {
      addToast('Impossible de charger le modèle AM2027 depuis le serveur.', 'error');
    } finally {
      setLoadingPreset(false);
    }
  };

  const updateFixedPackageField = (
    idx: number,
    field: 'fixed_price_4' | 'extra_standard_passage_price',
    rawVal: string
  ) => {
    const num = Number(rawVal || 0);
    setForm((prev) => {
      const rules = prev.pricing_rules || {};
      const pkgs = Array.isArray(rules.fixed_packages) ? [...rules.fixed_packages] : [];
      if (!pkgs[idx]) return prev;
      pkgs[idx] = { ...pkgs[idx], [field]: Number.isFinite(num) ? num : 0 };
      return {
        ...prev,
        pricing_rules: { ...rules, fixed_packages: pkgs },
      };
    });
  };

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const values = crypto.getRandomValues(new Uint32Array(8));
    let result = '';
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(values[i] % chars.length);
    }
    setForm((prev) => ({ ...prev, code_promo: result }));
  };

  const copyCodeToClipboard = async () => {
    if (!form.code_promo) return;
    try {
      await navigator.clipboard.writeText(form.code_promo);
      addToast(`Code "${form.code_promo}" copié !`, 'success');
    } catch {
      addToast("Erreur lors de la copie", 'error');
    }
  };

  const isValid = useMemo(() => {
    if (!form.nom || !form.code_promo || !form.valeur_reduction) return false;
    if (form.services.length === 0) return false;
    if (!form.date_debut) return false;
    if (!form.date_indeterminee && !form.date_fin) return false;
    if (!form.date_indeterminee && form.date_fin && form.date_fin < form.date_debut) return false;
    return true;
  }, [form]);

  const fixedPackages = form.pricing_rules?.fixed_packages || [];
  const hasAdvancedRules = form.pricing_rules?.strategy === 'best_of_fixed_or_percent';

  return (
    <div className="mk-modal-overlay" onClick={onClose}>
      <section className="mk-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
        <header className="mk-modal-header">
          <h3>Configurer un code promotionnel</h3>
          <button type="button" className="mk-modal-close" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="mk-modal-body">
          {/* Bouton modèle réutilisable AM2027 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.85rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.8rem', color: '#166534' }}>
              <strong>Campagne Abonnement avec forfaits fixes ?</strong> Préremplissez la structure réutilisable (ex. AM2027).
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loadingPreset}
              onClick={handleLoadAm2027Preset}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', padding: '0.4rem 0.75rem' }}
            >
              <Sparkles size={14} /> {loadingPreset ? 'Chargement…' : 'Charger modèle AM2027'}
            </button>
          </div>

          {/* Nom de l'offre */}
          <div className="mk-field">
            <span>Nom de l'offre *</span>
            <input
              placeholder="ex: Campagne Nouvel An 2027"
              value={form.nom}
              maxLength={120}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.15rem' }}>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{form.nom.length} / 120</span>
            </div>
          </div>

          {/* Code promo */}
          <div className="mk-field">
            <span>Code promo *</span>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                placeholder="ex: AM2027"
                value={form.code_promo}
                onChange={(e) => setForm({ ...form, code_promo: e.target.value.toUpperCase() })}
                style={{ fontFamily: 'monospace', flex: 1 }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={copyCodeToClipboard}
                title="Copier le code"
                style={{ padding: '0.5rem', borderRadius: '8px', minWidth: '40px', display: 'flex', justifyContent: 'center' }}
              >
                <Copy size={16} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={generateRandomCode}
                title="Générer un code aléatoire"
                style={{ padding: '0.5rem', borderRadius: '8px', minWidth: '40px', display: 'flex', justifyContent: 'center' }}
              >
                <RefreshCw size={16} />
              </button>
            </div>
          </div>

          {/* Type + Valeur */}
          <div className="mk-form-row-2">
            <label className="mk-field">
              <span>Type de réduction *</span>
              <select value={form.type_reduction} onChange={(e) => setForm({ ...form, type_reduction: e.target.value })}>
                {TYPES_REDUCTION.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="mk-field">
              <span>Valeur *</span>
              <input type="number" placeholder={form.type_reduction === 'pourcentage' ? 'ex: 23' : 'ex: 50'} value={form.valeur_reduction} onChange={(e) => setForm({ ...form, valeur_reduction: e.target.value })} />
            </label>
          </div>

          {/* Segment */}
          <label className="mk-field">
            <span>Segment *</span>
            <select value={form.segment_client} onChange={(e) => handleSegmentChange(e.target.value)}>
              {SEGMENTS_CLIENT.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>

          {/* Services concernés */}
          <div className="mk-field">
            <span>Services concernés *</span>
            <div className="mk-form-services-grid" style={{ marginTop: '0.35rem' }}>
              {servicesDisponibles.map((s) => (
                <label key={s} className="mk-form-checkbox">
                  <input type="checkbox" checked={form.services.includes(s)} onChange={() => toggleService(s)} />
                  {s}
                </label>
              ))}
            </div>
            {form.services.length === 0 && (
              <p className="mk-field-error">Sélectionnez au moins un service</p>
            )}
          </div>

          {/* Villes & Modes de réservation éligibles */}
          <div className="mk-form-row-2">
            <div className="mk-field">
              <span>Villes éligibles <small style={{ color: '#64748b' }}>(vide = toutes)</small></span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.35rem' }}>
                {VILLES_DISPONIBLES.map((v) => (
                  <label key={v} className="mk-form-checkbox">
                    <input type="checkbox" checked={(form.villes || []).includes(v)} onChange={() => toggleVille(v)} />
                    {v}
                  </label>
                ))}
              </div>
            </div>
            <div className="mk-field">
              <span>Modes éligibles <small style={{ color: '#64748b' }}>(vide = tous)</small></span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.35rem' }}>
                {MODES_DISPONIBLES.map((m) => (
                  <label key={m.value} className="mk-form-checkbox">
                    <input
                      type="checkbox"
                      checked={(form.modes_reservation || []).includes(m.value)}
                      onChange={() => toggleMode(m.value)}
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Dates */}
          <div className="mk-field">
            <span>Promotion valable (heure Africa/Casablanca)</span>
            <div className="mk-form-row-2" style={{ marginTop: '0.35rem' }}>
              <label className="mk-field">
                <small>Date début *</small>
                <input type="date" value={form.date_debut} onChange={(e) => setForm({ ...form, date_debut: e.target.value })} />
              </label>
              <label className="mk-field">
                <small>Date fin {form.date_indeterminee ? '' : '*'}</small>
                <input type="date" value={form.date_fin} onChange={(e) => setForm({ ...form, date_fin: e.target.value })} disabled={form.date_indeterminee} min={form.date_debut} style={form.date_indeterminee ? { opacity: 0.5 } : undefined} />
              </label>
            </div>
            <label className="mk-form-checkbox" style={{ marginTop: '0.4rem' }}>
              <input type="checkbox" checked={form.date_indeterminee} onChange={(e) => setForm({ ...form, date_indeterminee: e.target.checked, date_fin: '' })} />
              Date indéterminée
            </label>
            {!form.date_indeterminee && form.date_fin && form.date_fin < form.date_debut && (
              <p className="mk-field-error">La date de fin doit être ≥ à la date de début</p>
            )}
          </div>

          {/* Conditions d'abonnement & limites */}
          <div className="mk-form-row-2">
            <label className="mk-field">
              <span>Passages min. au démarrage</span>
              <input
                type="number"
                min={1}
                placeholder="ex: 2"
                value={form.min_passages_per_month || ''}
                onChange={(e) => setForm({ ...form, min_passages_per_month: e.target.value })}
              />
            </label>
            <label className="mk-field">
              <span>Plafond réduction (MAD)</span>
              <input
                type="number"
                min={0}
                placeholder="Optionnel"
                value={form.plafond_reduction || ''}
                onChange={(e) => setForm({ ...form, plafond_reduction: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.4rem' }}>
            <label className="mk-form-checkbox">
              <input
                type="checkbox"
                checked={Boolean(form.preserve_on_renewal)}
                onChange={(e) => setForm({ ...form, preserve_on_renewal: e.target.checked })}
              />
              Maintenir l'avantage au renouvellement (tant que l'abonnement reste actif sans interruption)
            </label>
            <label className="mk-form-checkbox">
              <input
                type="checkbox"
                checked={Boolean(form.one_use_per_client)}
                onChange={(e) => setForm({ ...form, one_use_per_client: e.target.checked })}
              />
              Limité à une seule utilisation par client
            </label>
          </div>

          {/* Règles tarifaires avancées (Forfaits fermes & arrondi 5 DH) */}
          {hasAdvancedRules && (
            <div style={{ marginTop: '0.9rem', padding: '0.8rem', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>
                  Règles tarifaires avancées actives (Forfaits fixes + meilleur taux arrondi à {form.pricing_rules?.rounding_step || 5} DH)
                </strong>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, pricing_rules: {} })}
                  style={{ fontSize: '0.75rem', color: '#b91c1c', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Revenir en remise simple
                </button>
              </div>
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {fixedPackages.map((pkg, idx) => (
                  <div key={pkg.code} style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1fr', gap: '0.5rem', alignItems: 'center', fontSize: '0.78rem', background: '#fff', padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong>{pkg.label}</strong>
                      <div style={{ color: '#64748b', fontSize: '0.72rem' }}>
                        {pkg.includes_city_base_transport ? 'Transport ville inclus' : 'Suppléments zone en sus'} · Prorata Option A (2–5 pass.)
                      </div>
                    </div>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                      <span style={{ color: '#475569' }}>Forfait 4 pass. (DH)</span>
                      <input
                        type="number"
                        value={pkg.fixed_price_4}
                        onChange={(e) => updateFixedPackageField(idx, 'fixed_price_4', e.target.value)}
                        style={{ padding: '0.3rem 0.45rem', fontSize: '0.8rem' }}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                      <span style={{ color: '#475569' }}>Passage suppl. (DH)</span>
                      <input
                        type="number"
                        value={pkg.extra_standard_passage_price}
                        onChange={(e) => updateFixedPackageField(idx, 'extra_standard_passage_price', e.target.value)}
                        style={{ padding: '0.3rem 0.45rem', fontSize: '0.8rem' }}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mk-form-actions mk-form-actions-modal" style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSubmit('brouillon')}
            disabled={!isValid}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.2rem' }}
          >
            <Save size={16} /> Enregistrer en brouillon
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!isValid}
            onClick={() => onSubmit('active')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#10b981',
              borderColor: '#10b981',
              padding: '0.6rem 1.2rem',
              color: '#fff'
            }}
          >
            <Rocket size={16} /> Publier et activer
          </button>
        </div>
      </section>
    </div>
  );
}
