import type { MarketingAttribution } from './index';

export type ContactLeadStatus =
  | 'nouveau'
  | 'contacte'
  | 'qualifie'
  | 'converti'
  | 'archive';

export interface ContactLead {
  id: number;
  segment: 'entreprise' | 'particulier' | 'sav' | 'candidat';
  channel: 'b2b_quote_modal' | 'contact_form' | 'sav_form' | 'recruitment_form' | 'airbnb_form' | 'other';
  channel_display?: string;
  is_commercial_lead?: boolean;
  entity_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  service: string;
  secteur_activite?: string;
  mode_contact_prefere?: string;
  booking_reference?: string;
  notes: string;
  statut: ContactLeadStatus;
  statut_display?: string;
  commercial_notes: string;
  source_page: string;
  landing_url: string;
  referrer?: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  gclid: string;
  gbraid?: string;
  wbraid?: string;
  fbclid?: string;
  marketing_attribution?: MarketingAttribution | null;
  assigned_to: number | null;
  assigned_to_name?: string | null;
  converted_demande: number | null;
  converted_demande_statut?: string | null;
  converted_at: string | null;
  converted_by: number | null;
  converted_by_name?: string | null;
  // CNDP-05 / CNDP-06 / CNDP-07 : preuve consentement RH & conservation
  consent_application?: boolean;
  consent_future_missions?: boolean;
  consent_language?: string;
  consent_policy_version?: string;
  consent_captured_at?: string | null;
  consent_withdrawn_at?: string | null;
  closed_at?: string | null;
  retention_delete_after?: string | null;
  private_attachments?: PrivateAttachmentItem[];
  created_at: string;
  updated_at: string;
}

export interface PrivateAttachmentItem {
  id: string;
  form_type: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  scan_status: string;
  expires_at: string;
  created_at: string;
  download_path: string;
}

export interface ContactLeadConvertResponse {
  lead: ContactLead;
  demande_id: number;
}
