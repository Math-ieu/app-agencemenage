import React, { useState, useEffect } from "react";
import { getSiteConfig, updateSiteConfig } from "../../api/site";
import type {
  SiteConfig,
  KeyFigureItem,
  MarrakechServicesConfig,
  MarrakechStatus,
  PromoBannerAudience,
} from "../../types/site";
import { useToastStore } from "../../store/toast";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import {
  Globe,
  Phone,
  Mail,
  MapPin,
  Share2,
  Bell,
  Save,
  Loader2,
  Info,
  Plus,
  Trash2,
  Building2,
  Tag,
  Compass,
  Calendar,
} from "lucide-react";
import "./ParametresSite.css";

const FORBIDDEN_DEMO_CODES = ["DEMO-BF26", "DEMO-NY27"];

const PROMO_BANNER_CITIES = ["Casablanca", "Rabat", "Marrakech"] as const;

type EditableMarrakechServiceKey = Exclude<keyof MarrakechServicesConfig, "airbnb_linge">;

const MARRAKECH_SERVICE_OPTIONS: Array<{
  key: EditableMarrakechServiceKey;
  label: string;
  description: string;
}> = [
  {
    key: "menage_standard",
    label: "Ménage standard",
    description: "Ponctuel et abonnement (+50 DH/intervenante sur zones tarifées)",
  },
  {
    key: "grand_menage",
    label: "Grand ménage",
    description: "Nettoyage en profondeur (zones hors grille ex. Agafay à confirmer hors total)",
  },
  {
    key: "menage_airbnb",
    label: "Ménage Airbnb (grille A13)",
    description: "50 DH/intervenante/passage inclus (villa/riad +100 DH inclus) — sans linge ni réassort",
  },
  {
    key: "entreprises",
    label: "Entreprises (B2B)",
    description: "Ménage bureaux HT local ; Gestion RH, 360° et fin de chantier B2B sur étude",
  },
  {
    key: "fin_chantier",
    label: "Fin de chantier (sur étude)",
    description: "Demandes particuliers sur devis et validation disponibilité",
  },
  {
    key: "post_sinistre",
    label: "Post-sinistre (sur étude)",
    description: "Après validation matériel, équipes et sécurité",
  },
];

const DEFAULT_MARRAKECH_SERVICES: MarrakechServicesConfig = {
  menage_standard: true,
  grand_menage: true,
  menage_airbnb: true,
  fin_chantier: false,
  post_sinistre: false,
  entreprises: true,
  airbnb_linge: false,
};

function isoToCasablancaInput(iso?: string | null): string {
  if (!iso) return "";
  const trimmed = iso.trim();
  const directMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?$/);
  if (directMatch) {
    return directMatch[1];
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(parsed);
  return parts.replace(" ", "T");
}

function nowInCasablancaInput(): string {
  return isoToCasablancaInput(new Date().toISOString());
}

function normalizeDateForApi(val?: string | null): string | null {
  if (!val || !val.trim()) return null;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

function extractApiErrorMessage(err: any): string {
  return getFriendlyErrorMessage(
    err,
    "Les paramètres n'ont pas pu être enregistrés. Merci de vérifier vos informations et de réessayer."
  );
}

const DEFAULT_KEY_FIGURES: KeyFigureItem[] = [
  { key: "clients_abonnes", value: "100", label: "clients abonnés" },
  { key: "prestations_semaine", value: "150", label: "prestations / semaine" },
  { key: "conciergeries_partenaires", value: "25", label: "conciergeries partenaires" },
  { key: "logements_airbnb", value: "75", label: "logements Airbnb entretenus" },
  { key: "demandes_particuliers_mois", value: "450", label: "demandes de particuliers / mois" },
];

function normalizeLoadedConfig(data: SiteConfig): SiteConfig {
  return {
    ...data,
    marrakech_status: data.marrakech_status || "active",
    key_figures:
      Array.isArray(data.key_figures) && data.key_figures.length > 0
        ? data.key_figures
        : DEFAULT_KEY_FIGURES.map((item) => ({ ...item })),
    key_figures_period: data.key_figures_period || "Novembre 2026",
    marrakech_services: {
      ...DEFAULT_MARRAKECH_SERVICES,
      ...(data.marrakech_services || {}),
      airbnb_linge: false,
    },
    promo_banner_enabled: Boolean(data.promo_banner_enabled),
    promo_banner_campaign_id: data.promo_banner_campaign_id || "",
    promo_banner_label: data.promo_banner_label || "",
    promo_banner_text: data.promo_banner_text ?? "Votre code promotionnel :",
    promo_banner_code: data.promo_banner_code || "",
    promo_banner_cta_label: data.promo_banner_cta_label ?? "En profiter",
    promo_banner_target_url:
      data.promo_banner_target_url ?? "/services/particulier/menage-standard",
    promo_banner_start_at: isoToCasablancaInput(data.promo_banner_start_at),
    promo_banner_end_at: isoToCasablancaInput(data.promo_banner_end_at),
    promo_banner_audience: data.promo_banner_audience || "all",
    promo_banner_cities: Array.isArray(data.promo_banner_cities)
      ? data.promo_banner_cities
      : [],
    promo_banner_services: Array.isArray(data.promo_banner_services)
      ? data.promo_banner_services
      : [],
  };
}

export default function ParametresSite() {
  const [config, setConfig] = useState<SiteConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newWaNumber, setNewWaNumber] = useState("");
  const { addToast } = useToastStore();

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const { data } = await getSiteConfig();
      setConfig(normalizeLoadedConfig(data));
    } catch (err: any) {
      console.error("Erreur de chargement des paramètres du site:", err);
      addToast("Impossible de récupérer les paramètres du site.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = <K extends keyof SiteConfig>(field: K, value: SiteConfig[K]) => {
    if (!config) return;
    setConfig({
      ...config,
      [field]: value,
    });
  };

  const togglePromoCity = (city: string) => {
    if (!config) return;
    const current = config.promo_banner_cities || [];
    const next = current.includes(city)
      ? current.filter((c) => c !== city)
      : [...current, city];
    handleChange("promo_banner_cities", next);
  };

  const togglePromoService = (serviceKey: string) => {
    if (!config) return;
    const current = config.promo_banner_services || [];
    const next = current.includes(serviceKey)
      ? current.filter((s) => s !== serviceKey)
      : [...current, serviceKey];
    handleChange("promo_banner_services", next);
  };

  const toggleMarrakechService = (serviceKey: EditableMarrakechServiceKey) => {
    if (!config) return;
    const current = {
      ...DEFAULT_MARRAKECH_SERVICES,
      ...(config.marrakech_services || {}),
      airbnb_linge: false,
    };
    handleChange("marrakech_services", {
      ...current,
      [serviceKey]: !current[serviceKey],
      airbnb_linge: false,
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!config) return;

    const codeUpper = (config.promo_banner_code || "").trim().toUpperCase();
    if (FORBIDDEN_DEMO_CODES.includes(codeUpper)) {
      addToast(
        "Ce code promotionnel n'est pas autorisé. Veuillez saisir un autre code.",
        "error"
      );
      return;
    }

    const startInput = config.promo_banner_start_at || "";
    const endInput = config.promo_banner_end_at || "";
    if (startInput && endInput && endInput <= startInput) {
      addToast(
        "La date de fin du bandeau doit être strictement postérieure à la date de début.",
        "error"
      );
      return;
    }

    try {
      setSaving(true);
      const { active_promo_banner: _ignoredBanner, updated_at: _ignoredUpdated, ...rest } = config;
      const payload: Partial<SiteConfig> = {
        ...rest,
        promo_banner_start_at: normalizeDateForApi(config.promo_banner_start_at),
        promo_banner_end_at: normalizeDateForApi(config.promo_banner_end_at),
        marrakech_services: {
          ...DEFAULT_MARRAKECH_SERVICES,
          ...(config.marrakech_services || {}),
          airbnb_linge: false,
        },
      };

      const { data } = await updateSiteConfig(config.id, payload);
      setConfig(normalizeLoadedConfig(data));
      addToast("Les paramètres du site web ont été enregistrés avec succès.", "success");
    } catch (err: any) {
      console.error("Erreur d'enregistrement:", err);
      addToast(extractApiErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const addWaNotificationNumber = () => {
    if (!newWaNumber.trim() || !config) return;
    const formatted = newWaNumber.trim();
    const currentList = config.whatsapp_notification_numbers || [];
    if (!currentList.includes(formatted)) {
      handleChange("whatsapp_notification_numbers", [...currentList, formatted]);
    }
    setNewWaNumber("");
  };

  const removeWaNotificationNumber = (index: number) => {
    if (!config) return;
    const currentList = config.whatsapp_notification_numbers || [];
    const updated = currentList.filter((_, idx) => idx !== index);
    handleChange("whatsapp_notification_numbers", updated);
  };

  if (loading) {
    return (
      <div className="ps-loading">
        <div className="ps-spinner" />
        <span style={{ fontSize: "14px", color: "#64748b", fontWeight: 500 }}>
          Chargement des paramètres du site...
        </span>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="ps-loading">
        <p style={{ color: "#ef4444", fontWeight: 600, marginBottom: "16px" }}>
          Impossible de charger la configuration du site.
        </p>
        <button type="button" onClick={loadConfig} className="ps-btn-primary">
          Réessayer
        </button>
      </div>
    );
  }

  const promoCodeTrimmed = (config.promo_banner_code || "").trim();
  const isDemoPromoCode = FORBIDDEN_DEMO_CODES.includes(promoCodeTrimmed.toUpperCase());
  const nowCasa = nowInCasablancaInput();
  const startCasa = config.promo_banner_start_at || "";
  const endCasa = config.promo_banner_end_at || "";

  const bannerStatus: {
    label: string;
    variant: "live" | "scheduled" | "warning" | "danger" | "muted";
  } = (() => {
    if (isDemoPromoCode) {
      return { label: "Code non autorisé", variant: "danger" };
    }
    if (!config.promo_banner_enabled) {
      return { label: "Inactif", variant: "muted" };
    }
    if (!promoCodeTrimmed) {
      return { label: "Inactif (code requis)", variant: "warning" };
    }
    if (startCasa && nowCasa < startCasa) {
      return { label: "Planifié", variant: "scheduled" };
    }
    if (endCasa && nowCasa > endCasa) {
      return { label: "Expiré", variant: "muted" };
    }
    return { label: "En ligne", variant: "live" };
  })();

  const marrakechStatus = (config.marrakech_status || "coming_soon") as MarrakechStatus;
  const marrakechBadge: {
    label: string;
    variant: "live" | "warning" | "muted";
  } =
    marrakechStatus === "active"
      ? { label: "Service ouvert", variant: "live" }
      : marrakechStatus === "hidden"
        ? { label: "Masqué", variant: "muted" }
        : { label: "Ouverture en préparation", variant: "warning" };

  const marrakechServices = {
    ...DEFAULT_MARRAKECH_SERVICES,
    ...(config.marrakech_services || {}),
    airbnb_linge: false,
  };

  return (
    <div className="ps-wrapper">
      <div className="ps-container">
        {/* En-tête */}
        <div className="ps-header">
          <div className="ps-header-left">
            <div className="ps-header-icon">
              <Globe size={24} />
            </div>
            <div>
              <h1 className="ps-title">Paramètres du site</h1>
              <p className="ps-subtitle">
                Gérez les coordonnées, le bandeau promotionnel, le déploiement Marrakech et les informations affichées en direct sur le site web.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSave()}
            disabled={saving}
            className="ps-btn-primary"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Enregistrement..." : "Enregistrer les modifications"}
          </button>
        </div>

        {/* Bannière d'information */}
        <div className="ps-notice">
          <Info size={20} className="ps-notice-icon" />
          <div>
            <strong>Adaptabilité automatique :</strong> Si vous laissez un champ vide (ex: téléphone fixe, un bureau, ou un réseau social), l'icône, le bloc ou le lien correspondant sera <strong>automatiquement masqué</strong> sur le site web agencemenage.
          </div>
        </div>

        <form onSubmit={handleSave}>
          {/* Section V3.2 A : Bandeau Promotionnel (Site Web) */}
          <div className="ps-card">
            <div className="ps-card-header ps-card-header--between">
              <div className="ps-card-header-left">
                <div className="ps-card-header-icon">
                  <Tag size={20} />
                </div>
                <div>
                  <h2 className="ps-card-title">Bandeau Promotionnel (Site Web)</h2>
                  <p className="ps-card-subtitle">
                    Configurez et programmez le bandeau de code promo affiché au-dessus de la navigation
                  </p>
                </div>
              </div>
              <span className={`ps-status-pill ps-status-pill--${bannerStatus.variant}`}>
                <span className="ps-status-dot" />
                {bannerStatus.label}
              </span>
            </div>

            <div className="ps-card-body">
              <div className="ps-live-bar">
                <span>
                  <strong>État publié sur le site :</strong>{" "}
                  {config.active_promo_banner ? (
                    <>
                      En ligne actuellement avec le code{" "}
                      <code className="font-mono" style={{ fontWeight: 700, color: "#0f172a" }}>
                        {config.active_promo_banner.code}
                      </code>
                    </>
                  ) : (
                    "Aucun bandeau promotionnel diffusé actuellement."
                  )}
                </span>
                <span>Heure locale du Maroc</span>
              </div>

              <div
                className={`ps-toggle-row ${config.promo_banner_enabled ? "ps-toggle-row--active" : ""}`}
              >
                <div>
                  <div className="ps-toggle-title">Activer le bandeau promotionnel</div>
                  <div className="ps-toggle-desc">
                    Le bandeau n'est visible que s'il est activé, qu'un code valide est renseigné et que la date courante est dans la plage programmée.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(config.promo_banner_enabled)}
                  aria-label="Activer le bandeau promotionnel"
                  className="ps-switch"
                  onClick={() =>
                    handleChange("promo_banner_enabled", !config.promo_banner_enabled)
                  }
                >
                  <span className="ps-switch-thumb" />
                </button>
              </div>

              <div className="ps-grid-2">
                <div className="ps-form-group">
                  <label className="ps-label">Libellé de campagne</label>
                  <input
                    type="text"
                    value={config.promo_banner_label || ""}
                    onChange={(e) => handleChange("promo_banner_label", e.target.value)}
                    placeholder="ex. BLACK FRIDAY / NOUVEL AN"
                    className="ps-input"
                    maxLength={80}
                  />
                </div>
                <div className="ps-form-group">
                  <label className="ps-label">Nom interne de la campagne</label>
                  <input
                    type="text"
                    value={config.promo_banner_campaign_id || ""}
                    onChange={(e) => handleChange("promo_banner_campaign_id", e.target.value)}
                    placeholder="ex. black-friday-2026"
                    className="ps-input font-mono"
                    maxLength={100}
                  />
                </div>
              </div>

              <div className="ps-grid-2">
                <div className="ps-form-group">
                  <label className="ps-label">Texte d'accroche</label>
                  <input
                    type="text"
                    value={config.promo_banner_text || ""}
                    onChange={(e) => handleChange("promo_banner_text", e.target.value)}
                    placeholder="Votre code promotionnel :"
                    className="ps-input"
                    maxLength={200}
                  />
                </div>
                <div className="ps-form-group">
                  <label className="ps-label">Code promotionnel affiché</label>
                  <input
                    type="text"
                    value={config.promo_banner_code || ""}
                    onChange={(e) => handleChange("promo_banner_code", e.target.value)}
                    placeholder="ex. BIENVENUE10"
                    className={`ps-input font-mono ${isDemoPromoCode ? "ps-input--error" : ""}`}
                    maxLength={50}
                  />
                  {isDemoPromoCode ? (
                    <p className="ps-error-text">
                      Ce code n'est pas autorisé. Veuillez saisir un code promotionnel actif.
                    </p>
                  ) : (
                    <p className="ps-hint">
                      Saisissez un code promotionnel actif. La remise est appliquée automatiquement lors de la réservation.
                    </p>
                  )}
                </div>
              </div>

              <div className="ps-grid-2">
                <div className="ps-form-group">
                  <label className="ps-label">Libellé du bouton</label>
                  <input
                    type="text"
                    value={config.promo_banner_cta_label || ""}
                    onChange={(e) => handleChange("promo_banner_cta_label", e.target.value)}
                    placeholder="En profiter"
                    className="ps-input"
                    maxLength={60}
                  />
                </div>
                <div className="ps-form-group">
                  <label className="ps-label">Page de destination du bouton</label>
                  <input
                    type="text"
                    value={config.promo_banner_target_url || ""}
                    onChange={(e) => handleChange("promo_banner_target_url", e.target.value)}
                    placeholder="/services/particulier/menage-standard"
                    className="ps-input font-mono"
                    maxLength={255}
                  />
                </div>
              </div>

              {/* Programmation */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <Calendar size={15} className="ps-subbox-header-icon" />
                  <span>Programmation des dates (heure du Maroc)</span>
                </div>
                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Date et heure de début</label>
                    <input
                      type="datetime-local"
                      value={config.promo_banner_start_at || ""}
                      onChange={(e) => handleChange("promo_banner_start_at", e.target.value)}
                      className="ps-input"
                    />
                  </div>
                  <div className="ps-form-group">
                    <label className="ps-label">Date et heure de fin</label>
                    <input
                      type="datetime-local"
                      value={config.promo_banner_end_at || ""}
                      onChange={(e) => handleChange("promo_banner_end_at", e.target.value)}
                      className="ps-input"
                    />
                  </div>
                </div>
                <p className="ps-hint" style={{ marginTop: 0 }}>
                  Les dates et heures correspondent à l'heure du Maroc. Laissez vide pour activer immédiatement ou sans date de fin.
                </p>
              </div>

              {/* Ciblage Audience & Villes */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <MapPin size={15} className="ps-subbox-header-icon" />
                  <span>Ciblage du bandeau (Public, Villes & Services)</span>
                </div>

                <div className="ps-form-group" style={{ maxWidth: "420px" }}>
                  <label className="ps-label">Public ciblé</label>
                  <select
                    value={config.promo_banner_audience || "all"}
                    onChange={(e) =>
                      handleChange(
                        "promo_banner_audience",
                        e.target.value as PromoBannerAudience
                      )
                    }
                    className="ps-input"
                  >
                    <option value="all">Tous (Particuliers & Entreprises)</option>
                    <option value="particulier">Particuliers uniquement</option>
                    <option value="entreprise">Entreprises uniquement</option>
                  </select>
                </div>

                <div className="ps-form-group">
                  <label className="ps-label">Villes ciblées</label>
                  <div className="ps-check-grid ps-check-grid--cities">
                    {PROMO_BANNER_CITIES.map((city) => {
                      const checked = (config.promo_banner_cities || []).includes(city);
                      return (
                        <label
                          key={city}
                          className={`ps-check-item ${checked ? "ps-check-item--checked" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePromoCity(city)}
                          />
                          <div>
                            <div className="ps-check-label">{city}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <p className="ps-hint">
                    Laissez toutes les cases décochées pour diffuser le bandeau sur l'ensemble des villes desservies.
                  </p>
                </div>

                <div className="ps-form-group">
                  <label className="ps-label">Services ciblés</label>
                  <div className="ps-check-grid">
                    {MARRAKECH_SERVICE_OPTIONS.map((srv) => {
                      const checked = (config.promo_banner_services || []).includes(srv.key);
                      return (
                        <label
                          key={srv.key}
                          className={`ps-check-item ${checked ? "ps-check-item--checked" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePromoService(srv.key)}
                          />
                          <div>
                            <div className="ps-check-label">{srv.label}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <p className="ps-hint">
                    Laissez toutes les cases décochées pour diffuser le bandeau sur l'ensemble des services.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Section V3.2 B : Déploiement Marrakech (3e ville) */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header ps-card-header--between">
              <div className="ps-card-header-left">
                <div className="ps-card-header-icon">
                  <Compass size={20} />
                </div>
                <div>
                  <h2 className="ps-card-title">Déploiement Marrakech (3ᵉ ville)</h2>
                  <p className="ps-card-subtitle">
                    Contrôlez l'état d'ouverture de Marrakech et les services activés sur le site web
                  </p>
                </div>
              </div>
              <span className={`ps-status-pill ps-status-pill--${marrakechBadge.variant}`}>
                <span className="ps-status-dot" />
                {marrakechBadge.label}
              </span>
            </div>

            <div className="ps-card-body">
              <div className="ps-form-group" style={{ maxWidth: "420px" }}>
                <label className="ps-label">Statut d'ouverture de Marrakech</label>
                <select
                  value={marrakechStatus}
                  onChange={(e) =>
                    handleChange("marrakech_status", e.target.value as MarrakechStatus)
                  }
                  className="ps-input"
                >
                  <option value="coming_soon">Ouverture en préparation</option>
                  <option value="active">Service ouvert</option>
                  <option value="hidden">Masqué</option>
                </select>
                <p className="ps-hint">
                  Choisissez comment Marrakech est affiché sur le site web.
                </p>
              </div>

              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <Compass size={15} className="ps-subbox-header-icon" />
                  <span>Services ouverts à Marrakech (pilotage affichage site public &amp; tarifs A13)</span>
                </div>
                <p className="ps-hint" style={{ marginTop: "-4px", marginBottom: "10px" }}>
                  Les cases cochées reflètent les prestations réellement ouvertes à Marrakech sur le site web (hors prestations sur étude). La grille Airbnb Marrakech inclut +50 DH/intervenante/passage (sans linge ni réassort).
                </p>

                <div className="ps-check-grid">
                  {MARRAKECH_SERVICE_OPTIONS.map((srv) => {
                    const checked = Boolean(marrakechServices[srv.key]);
                    return (
                      <label
                        key={srv.key}
                        className={`ps-check-item ${checked ? "ps-check-item--checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMarrakechService(srv.key)}
                        />
                        <div>
                          <div className="ps-check-label">{srv.label}</div>
                          <div className="ps-check-sub">{srv.description}</div>
                        </div>
                      </label>
                    );
                  })}

                  <label className="ps-check-item ps-check-item--disabled">
                    <input type="checkbox" checked={false} disabled readOnly />
                    <div>
                      <div className="ps-check-label">Service linge Airbnb</div>
                      <div className="ps-check-sub">
                        Disponible uniquement à Casablanca
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Téléphones & WhatsApp */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header">
              <div className="ps-card-header-icon">
                <Phone size={20} />
              </div>
              <div>
                <h2 className="ps-card-title">Numéros de téléphone & WhatsApp</h2>
                <p className="ps-card-subtitle">Affichés dans l'en-tête, le pied de page et les pages de contact</p>
              </div>
            </div>

            <div className="ps-card-body">
              {/* Mobile 1 */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <Phone size={15} className="ps-subbox-header-icon" />
                  <span>Premier numéro mobile</span>
                </div>
                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Téléphone Mobile 1 (Texte affiché)</label>
                    <input
                      type="text"
                      value={config.phone_mobile_1}
                      onChange={(e) => handleChange("phone_mobile_1", e.target.value)}
                      placeholder="06 64 22 67 90"
                      className="ps-input"
                    />
                  </div>
                  <div className="ps-form-group">
                    <label className="ps-label">Mobile 1 — Format international (appel direct)</label>
                    <input
                      type="text"
                      value={config.phone_mobile_1_intl}
                      onChange={(e) => handleChange("phone_mobile_1_intl", e.target.value)}
                      placeholder="+212664226790"
                      className="ps-input font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Mobile 2 */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <Phone size={15} className="ps-subbox-header-icon" />
                  <span>Deuxième numéro mobile</span>
                </div>
                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Téléphone Mobile 2 (Texte affiché)</label>
                    <input
                      type="text"
                      value={config.phone_mobile_2}
                      onChange={(e) => handleChange("phone_mobile_2", e.target.value)}
                      placeholder="06 64 33 14 63"
                      className="ps-input"
                    />
                  </div>
                  <div className="ps-form-group">
                    <label className="ps-label">Mobile 2 — Format international (appel direct)</label>
                    <input
                      type="text"
                      value={config.phone_mobile_2_intl}
                      onChange={(e) => handleChange("phone_mobile_2_intl", e.target.value)}
                      placeholder="+212664331463"
                      className="ps-input font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Fixe */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <Phone size={15} className="ps-subbox-header-icon" />
                  <span>Téléphone Fixe de l'agence</span>
                </div>
                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Téléphone Fixe (Texte affiché)</label>
                    <input
                      type="text"
                      value={config.phone_fixe}
                      onChange={(e) => handleChange("phone_fixe", e.target.value)}
                      placeholder="05 22 20 02 39"
                      className="ps-input"
                    />
                  </div>
                  <div className="ps-form-group">
                    <label className="ps-label">Téléphone Fixe — Format international (appel direct)</label>
                    <input
                      type="text"
                      value={config.phone_fixe_intl}
                      onChange={(e) => handleChange("phone_fixe_intl", e.target.value)}
                      placeholder="+212522200177"
                      className="ps-input font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* WhatsApp Principal */}
              <div className="ps-form-group" style={{ maxWidth: "480px" }}>
                <label className="ps-label">Numéro WhatsApp Principal</label>
                <input
                  type="text"
                  value={config.whatsapp_number}
                  onChange={(e) => handleChange("whatsapp_number", e.target.value)}
                  placeholder="+212664331463"
                  className="ps-input font-mono"
                />
                <p className="ps-hint">
                  Utilisé pour les boutons d'accès direct WhatsApp sur le site.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Adresse E-mail */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header">
              <div className="ps-card-header-icon">
                <Mail size={20} />
              </div>
              <div>
                <h2 className="ps-card-title">Adresse E-mail</h2>
                <p className="ps-card-subtitle">Email de contact public affiché sur le site</p>
              </div>
            </div>

            <div className="ps-card-body">
              <div className="ps-form-group" style={{ maxWidth: "480px" }}>
                <label className="ps-label">Email de Contact Public (Affiché sur le site)</label>
                <input
                  type="email"
                  value={config.email_contact}
                  onChange={(e) => handleChange("email_contact", e.target.value)}
                  placeholder="contact@agencemenage.ma"
                  className="ps-input"
                />
                <p className="ps-hint">Visible dans le header, le footer et la page de contact.</p>
              </div>
            </div>
          </div>

          {/* Section 3: Bureaux physiques & Google Maps */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header">
              <div className="ps-card-header-icon">
                <Building2 size={20} />
              </div>
              <div>
                <h2 className="ps-card-title">Bureaux & Adresses physiques</h2>
                <p className="ps-card-subtitle">Adresses postales et cartes Google Maps affichées sur le site</p>
              </div>
            </div>

            <div className="ps-card-body">
              {/* Casablanca */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <MapPin size={15} className="ps-subbox-header-icon" />
                  <span>Premier Bureau (Casablanca)</span>
                </div>

                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Libellé du Bureau</label>
                    <input
                      type="text"
                      value={config.bureau_casa_label}
                      onChange={(e) => handleChange("bureau_casa_label", e.target.value)}
                      placeholder="Bureau Casablanca"
                      className="ps-input"
                    />
                  </div>

                  <div className="ps-form-group">
                    <label className="ps-label">Adresse Postale Complète</label>
                    <input
                      type="text"
                      value={config.bureau_casa_address}
                      onChange={(e) => handleChange("bureau_casa_address", e.target.value)}
                      placeholder="36 boulevard d’anfa, résidence Anafe A, etage 7"
                      className="ps-input"
                    />
                  </div>
                </div>

                <div className="ps-form-group">
                  <label className="ps-label">Lien de la carte Google Maps (Casablanca)</label>
                  <textarea
                    rows={2}
                    value={config.bureau_casa_maps_url}
                    onChange={(e) => handleChange("bureau_casa_maps_url", e.target.value)}
                    placeholder="https://www.google.com/maps/embed?pb=..."
                    className="ps-textarea"
                  />
                  <p className="ps-hint">Lien de partage de la carte affiché pour le bureau de Casablanca.</p>
                </div>
              </div>

              {/* Rabat */}
              <div className="ps-subbox">
                <div className="ps-subbox-header">
                  <MapPin size={15} className="ps-subbox-header-icon" />
                  <span>Deuxième Bureau (Rabat)</span>
                </div>

                <div className="ps-grid-2">
                  <div className="ps-form-group">
                    <label className="ps-label">Libellé du Bureau</label>
                    <input
                      type="text"
                      value={config.bureau_rabat_label}
                      onChange={(e) => handleChange("bureau_rabat_label", e.target.value)}
                      placeholder="Bureau Rabat"
                      className="ps-input"
                    />
                  </div>

                  <div className="ps-form-group">
                    <label className="ps-label">Adresse Postale Complète</label>
                    <input
                      type="text"
                      value={config.bureau_rabat_address}
                      onChange={(e) => handleChange("bureau_rabat_address", e.target.value)}
                      placeholder="Avenue Hassan II, centre commercial Reda, porte G, appt. 49"
                      className="ps-input"
                    />
                  </div>
                </div>

                <div className="ps-form-group">
                  <label className="ps-label">Lien de la carte Google Maps (Rabat)</label>
                  <textarea
                    rows={2}
                    value={config.bureau_rabat_maps_url}
                    onChange={(e) => handleChange("bureau_rabat_maps_url", e.target.value)}
                    placeholder="https://maps.google.com/maps?q=...&output=embed"
                    className="ps-textarea"
                  />
                  <p className="ps-hint">Lien de partage de la carte affiché pour le bureau de Rabat.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Réseaux Sociaux */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header">
              <div className="ps-card-header-icon">
                <Share2 size={20} />
              </div>
              <div>
                <h2 className="ps-card-title">Réseaux Sociaux</h2>
                <p className="ps-card-subtitle">Liens affichés dans le pied de page du site</p>
              </div>
            </div>

            <div className="ps-card-body">
              <div className="ps-form-group">
                <label className="ps-label">Page Facebook</label>
                <input
                  type="url"
                  value={config.facebook_url}
                  onChange={(e) => handleChange("facebook_url", e.target.value)}
                  placeholder="https://www.facebook.com/..."
                  className="ps-input"
                />
              </div>

              <div className="ps-form-group">
                <label className="ps-label">Compte Instagram</label>
                <input
                  type="url"
                  value={config.instagram_url}
                  onChange={(e) => handleChange("instagram_url", e.target.value)}
                  placeholder="https://www.instagram.com/..."
                  className="ps-input"
                />
              </div>

              <div className="ps-form-group">
                <label className="ps-label">Compte TikTok</label>
                <input
                  type="text"
                  value={config.tiktok_url}
                  onChange={(e) => handleChange("tiktok_url", e.target.value)}
                  placeholder="https://www.tiktok.com/@..."
                  className="ps-input"
                />
                <p className="ps-hint">Si laissé vide, l'icône TikTok sera automatiquement masquée dans le pied de page.</p>
              </div>
            </div>
          </div>

          {/* Section 5: Numéros WhatsApp internes */}
          <div className="ps-card" style={{ marginTop: "24px" }}>
            <div className="ps-card-header">
              <div className="ps-card-header-icon">
                <Bell size={20} />
              </div>
              <div>
                <h2 className="ps-card-title">Numéros WhatsApp de notification interne</h2>
                <p className="ps-card-subtitle">
                  Destinataires administratifs qui reçoivent les alertes lors d'une nouvelle réservation
                </p>
              </div>
            </div>

            <div className="ps-card-body">
              <div className="ps-tag-input-row" style={{ maxWidth: "480px" }}>
                <input
                  type="text"
                  value={newWaNumber}
                  onChange={(e) => setNewWaNumber(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addWaNotificationNumber();
                    }
                  }}
                  placeholder="+2126XXXXXXXX"
                  className="ps-input font-mono"
                />
                <button
                  type="button"
                  onClick={addWaNotificationNumber}
                  className="ps-btn-secondary"
                >
                  <Plus size={15} />
                  Ajouter
                </button>
              </div>

              <div className="ps-tags-container">
                {(config.whatsapp_notification_numbers || []).map((num, idx) => (
                  <div key={idx} className="ps-tag">
                    <span>{num}</span>
                    <button
                      type="button"
                      onClick={() => removeWaNotificationNumber(idx)}
                      className="ps-tag-btn-remove"
                      title="Supprimer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {(!config.whatsapp_notification_numbers || config.whatsapp_notification_numbers.length === 0) && (
                  <p className="ps-hint" style={{ fontStyle: "italic" }}>
                    Aucun numéro enregistré pour les alertes WhatsApp.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Chiffres clés du site (R-02 / Arbitrage A09) */}
          <div className="ps-card">
            <div className="ps-card-header">
              <div className="ps-card-icon ps-icon-teal">
                <Tag size={18} />
              </div>
              <div>
                <h2 className="ps-card-title">Chiffres clés affichés sur le site (A09)</h2>
                <p className="ps-card-subtitle">
                  Modifiables sans intervention technique (page d&apos;accueil et page À propos).
                </p>
              </div>
            </div>
            <div className="ps-card-body">
              <div className="ps-field" style={{ maxWidth: "320px", marginBottom: "14px" }}>
                <label className="ps-label">Période de référence</label>
                <input
                  type="text"
                  value={config.key_figures_period || "Novembre 2026"}
                  onChange={(e) => handleChange("key_figures_period", e.target.value)}
                  placeholder="Novembre 2026"
                  className="ps-input"
                />
              </div>
              <div style={{ display: "grid", gap: "10px" }}>
                {(config.key_figures || DEFAULT_KEY_FIGURES).map((item, idx) => (
                  <div
                    key={item.key || idx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "140px minmax(0, 1fr)",
                      gap: "10px",
                      alignItems: "center",
                    }}
                  >
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) => {
                        const list = [...(config.key_figures || DEFAULT_KEY_FIGURES)];
                        list[idx] = { ...list[idx], value: e.target.value };
                        handleChange("key_figures", list);
                      }}
                      placeholder="Valeur"
                      className="ps-input font-mono"
                    />
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const list = [...(config.key_figures || DEFAULT_KEY_FIGURES)];
                        list[idx] = { ...list[idx], label: e.target.value };
                        handleChange("key_figures", list);
                      }}
                      placeholder="Intitulé"
                      className="ps-input"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Action inférieure */}
          <div className="ps-footer">
            <button
              type="submit"
              disabled={saving}
              className="ps-btn-primary"
              style={{ padding: "13px 28px", fontSize: "15px" }}
            >
              {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
              {saving ? "Enregistrement en cours..." : "Enregistrer les modifications"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
