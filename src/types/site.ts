export type MarrakechStatus = "coming_soon" | "active" | "hidden";

export interface MarrakechServicesConfig {
  menage_standard: boolean;
  grand_menage: boolean;
  menage_airbnb: boolean;
  fin_chantier: boolean;
  garde_malade: boolean;
  post_sinistre: boolean;
  entreprises: boolean;
  airbnb_linge: boolean;
}

export type PromoBannerAudience = "all" | "particulier" | "entreprise";

export interface ActivePromoBanner {
  campaign_id: string;
  label: string;
  text: string;
  code: string;
  cta_label: string;
  target_url: string;
  audience: PromoBannerAudience;
  cities: string[];
  services: string[];
}

export interface KeyFigureItem {
  key: string;
  value: string;
  label: string;
}

export interface SiteConfig {
  id: string;
  phone_mobile_1: string;
  phone_mobile_1_intl: string;
  phone_mobile_2: string;
  phone_mobile_2_intl: string;
  phone_fixe: string;
  phone_fixe_intl: string;
  whatsapp_number: string;
  email_contact: string;
  email_notifications: string;
  bureau_casa_label: string;
  bureau_casa_address: string;
  bureau_casa_maps_url: string;
  bureau_rabat_label: string;
  bureau_rabat_address: string;
  bureau_rabat_maps_url: string;
  facebook_url: string;
  instagram_url: string;
  tiktok_url: string;
  whatsapp_notification_numbers?: string[];
  // Déploiement Marrakech (V3.2)
  marrakech_status?: MarrakechStatus;
  marrakech_services?: Partial<MarrakechServicesConfig>;
  // Chiffres clés administrables (A09 / R-02)
  key_figures?: KeyFigureItem[];
  key_figures_period?: string;
  // Bandeau promotionnel CMS (V3.2)
  promo_banner_enabled?: boolean;
  promo_banner_campaign_id?: string;
  promo_banner_label?: string;
  promo_banner_text?: string;
  promo_banner_code?: string;
  promo_banner_cta_label?: string;
  promo_banner_target_url?: string;
  promo_banner_start_at?: string | null;
  promo_banner_end_at?: string | null;
  promo_banner_audience?: PromoBannerAudience;
  promo_banner_cities?: string[];
  promo_banner_services?: string[];
  active_promo_banner?: ActivePromoBanner | null;
  updated_at?: string;
}
