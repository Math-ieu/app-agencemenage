import React from 'react';
import type { MarketingAttribution } from '../../types';

interface MarketingAttributionCardProps {
  attribution?: MarketingAttribution | null;
  fallback?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    gclid?: string;
    gbraid?: string;
    wbraid?: string;
    fbclid?: string;
    landing_url?: string;
    referrer?: string;
  };
  compact?: boolean;
}

const SOURCE_BADGE_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  'Google Ads': { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  'Meta Ads': { bg: '#fdf2f8', color: '#be185d', border: '#fbcfe8' },
  'Google naturel': { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  Direct: { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' },
  Autre: { bg: '#fefce8', color: '#a16207', border: '#fde68a' },
  Inconnue: { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' },
};

export const MarketingAttributionCard: React.FC<MarketingAttributionCardProps> = ({
  attribution,
  fallback,
  compact = false,
}) => {
  const attr = attribution || {};
  const sourceLabel = attr.source_label || 'Inconnue';
  const campaign = attr.campaign || attr.utm_campaign || fallback?.utm_campaign || '';
  const medium = attr.medium || attr.utm_medium || fallback?.utm_medium || '';
  const firstSource = attr.first_source_label || attr.first_touch?.source_label || '';
  const lastSource = attr.last_source_label || attr.last_touch?.source_label || sourceLabel;
  const landingUrl = attr.landing_url || fallback?.landing_url || '';
  const referrer = attr.referrer || fallback?.referrer || '';

  const tech = attr.technical_ids || {};
  const gclid = tech.gclid || fallback?.gclid || '';
  const gbraid = tech.gbraid || fallback?.gbraid || '';
  const wbraid = tech.wbraid || fallback?.wbraid || '';
  const fbclid = tech.fbclid || fallback?.fbclid || '';
  const hasTechIds = Boolean(gclid || gbraid || wbraid || fbclid);

  const badgeStyle = SOURCE_BADGE_STYLES[sourceLabel] || SOURCE_BADGE_STYLES.Inconnue;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '6px' : '8px', fontSize: '12px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <span style={{ color: '#64748b', fontWeight: 600 }}>Source :</span>
        <span
          style={{
            background: badgeStyle.bg,
            color: badgeStyle.color,
            border: `1px solid ${badgeStyle.border}`,
            borderRadius: '999px',
            padding: '2px 9px',
            fontWeight: 700,
            fontSize: '11px',
          }}
        >
          {sourceLabel}
        </span>
        {attr.consent_granted === false && (
          <span style={{ color: '#94a3b8', fontSize: '11px', fontStyle: 'italic' }}>
            (Consentement non accordé)
          </span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 12px' }}>
        <div>
          <span style={{ color: '#64748b' }}>Campagne : </span>
          <strong style={{ color: '#0f172a' }}>{campaign || '—'}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Support : </span>
          <strong style={{ color: '#0f172a' }}>{medium || '—'}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Première source : </span>
          <span style={{ color: '#0f172a', fontWeight: 600 }}>{firstSource || '—'}</span>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Dernière source : </span>
          <span style={{ color: '#0f172a', fontWeight: 600 }}>{lastSource || '—'}</span>
        </div>
      </div>

      {(landingUrl || referrer) && (
        <div style={{ color: '#475569', fontSize: '11px', wordBreak: 'break-all' }}>
          {landingUrl && (
            <div>
              <span style={{ color: '#64748b' }}>Page d&apos;arrivée : </span>
              <code>{landingUrl}</code>
            </div>
          )}
          {referrer && (
            <div>
              <span style={{ color: '#64748b' }}>Site référent : </span>
              <code>{referrer}</code>
            </div>
          )}
        </div>
      )}

      {hasTechIds && (
        <details style={{ marginTop: '2px', fontSize: '11px', color: '#475569' }}>
          <summary style={{ cursor: 'pointer', color: '#0f766e', fontWeight: 600 }}>
            Identifiants publicitaires (usage interne uniquement)
          </summary>
          <div style={{ marginTop: '4px', padding: '6px 8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', wordBreak: 'break-all' }}>
            {gclid && <div><strong>gclid :</strong> <code>{gclid}</code></div>}
            {gbraid && <div><strong>gbraid :</strong> <code>{gbraid}</code></div>}
            {wbraid && <div><strong>wbraid :</strong> <code>{wbraid}</code></div>}
            {fbclid && <div><strong>fbclid :</strong> <code>{fbclid}</code></div>}
          </div>
        </details>
      )}
    </div>
  );
};
