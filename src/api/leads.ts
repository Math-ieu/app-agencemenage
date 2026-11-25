import { apiClient } from './client';
import type { ContactLead, ContactLeadConvertResponse } from '../types/lead';

export const getContactLeads = (params?: Record<string, string>) =>
  apiClient.get<{ results?: ContactLead[]; count?: number } | ContactLead[]>(
    '/api/leads/',
    { params }
  );

export const updateContactLead = (
  id: number,
  data: Partial<
    Pick<
      ContactLead,
      'statut' | 'commercial_notes' | 'assigned_to' | 'service' | 'city'
    >
  >
) => apiClient.patch<ContactLead>(`/api/leads/${id}/`, data);

export const convertContactLead = (id: number, data?: { service?: string }) =>
  apiClient.post<ContactLeadConvertResponse>(
    `/api/leads/${id}/convert/`,
    data || {}
  );

export const deleteContactLead = (id: number) =>
  apiClient.delete(`/api/leads/${id}/`);
