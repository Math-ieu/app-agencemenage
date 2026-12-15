import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  createAdSpend,
  deleteAdSpend,
  getAdSpend,
  getCrmRoasReport,
} from '@/api/client';
import { useToastStore } from '../../store/toast';

interface RoasBucket {
  ad_spend_mad: number;
  leads_generated: number;
  contacts_received: number;
  leads_qualified: number;
  leads_lost: number;
  quotes_sent: number;
  quotes_accepted: number;
  bookings_confirmed: number;
  bookings_cancelled: number;
  subscriptions_created: number;
  subscriptions_renewed: number;
  customers_acquired: number;
  sales_count: number;
  realized_revenue_mad: number;
  collected_revenue_mad: number;
  refunds_mad: number;
  net_realized_revenue_mad: number;
  net_collected_mad: number;
  margin_mad: number;
  cpl_mad: number | null;
  cac_mad: number | null;
  roas: number | null;
}

interface ChannelRow extends RoasBucket {
  channel: string;
}

interface CohortRow extends RoasBucket {
  month: string;
  channel: string;
  service: string;
  city: string;
}

interface AdSpendItem {
  id: number;
  month: string;
  channel: string;
  service: string;
  city: string;
  spend_mad: string | number;
  currency: string;
  notes: string;
}

interface RoasReportResponse {
  currency: string;
  environment: string;
  summary: RoasBucket;
  by_channel: ChannelRow[];
  cohorts: CohortRow[];
}

const fmtMad = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return 'N/A';
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)} MAD`;
};

const fmtRatio = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return 'N/A';
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}x`;
};

export function AttributionRoasTab() {
  const { addToast } = useToastStore();
  const [month, setMonth] = useState('');
  const [channel, setChannel] = useState('');
  const [service, setService] = useState('');
  const [city, setCity] = useState('');
  const [environment, setEnvironment] = useState<'all' | 'production' | 'test'>('all');

  const [report, setReport] = useState<RoasReportResponse | null>(null);
  const [adSpends, setAdSpends] = useState<AdSpendItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [spendForm, setSpendForm] = useState({
    month: new Date().toISOString().slice(0, 7),
    channel: 'Google Ads',
    service: '',
    city: '',
    spend_mad: '',
    notes: '',
  });
  const [savingSpend, setSavingSpend] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, spendRes] = await Promise.all([
        getCrmRoasReport({
          month: month || undefined,
          channel: channel || undefined,
          service: service || undefined,
          city: city || undefined,
          environment,
        }),
        getAdSpend(),
      ]);
      setReport(repRes.data);
      setAdSpends(Array.isArray(spendRes.data) ? spendRes.data : spendRes.data?.results || []);
    } catch (err) {
      console.error(err);
      addToast("Impossible de charger le rapport Attribution & ROAS.", 'error');
    } finally {
      setLoading(false);
    }
  }, [month, channel, service, city, environment, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spendForm.month || !spendForm.channel || !spendForm.spend_mad) {
      addToast('Mois, canal et montant (MAD) sont requis.', 'error');
      return;
    }
    setSavingSpend(true);
    try {
      await createAdSpend({
        month: spendForm.month.trim(),
        channel: spendForm.channel.trim(),
        service: spendForm.service.trim(),
        city: spendForm.city.trim(),
        spend_mad: Number(spendForm.spend_mad),
        notes: spendForm.notes.trim(),
      });
      setSpendForm((prev) => ({ ...prev, spend_mad: '', notes: '' }));
      addToast('Dépense publicitaire enregistrée (MAD).', 'success');
      await loadData();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || "Erreur lors de l'enregistrement de la dépense.";
      addToast(msg, 'error');
    } finally {
      setSavingSpend(false);
    }
  };

  const handleDeleteSpend = async (id: number) => {
    if (!window.confirm('Supprimer cette ligne de dépense publicitaire ?')) return;
    try {
      await deleteAdSpend(id);
      addToast('Dépense supprimée.', 'success');
      await loadData();
    } catch {
      addToast('Suppression impossible.', 'error');
    }
  };

  const s = report?.summary;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="mk-filters-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label>
          Mois (YYYY-MM)
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <label>
          Canal
          <input
            type="text"
            placeholder="Google Ads, Meta Ads..."
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
          />
        </label>
        <label>
          Service
          <input
            type="text"
            placeholder="menage_standard..."
            value={service}
            onChange={(e) => setService(e.target.value)}
          />
        </label>
        <label>
          Ville
          <input
            type="text"
            placeholder="Casablanca, Rabat..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label>
          Environnement
          <select
            value={environment}
            onChange={(e) => setEnvironment(e.target.value as 'all' | 'production' | 'test')}
          >
            <option value="all">Tous</option>
            <option value="production">Production</option>
            <option value="test">Test / Staging</option>
          </select>
        </label>
        <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
          <RefreshCw size={15} /> {loading ? 'Chargement...' : 'Actualiser'}
        </button>
      </div>

      {s && (
        <section className="mk-stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
          <article className="mk-stat-card">
            <div>
              <p>Dépenses pub</p>
              <h3>{fmtMad(s.ad_spend_mad)}</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>Leads / Qualifiés</p>
              <h3>{s.leads_generated} / {s.leads_qualified}</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>CPL (Coût / Lead)</p>
              <h3>{fmtMad(s.cpl_mad)}</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>Nouveaux clients / CAC</p>
              <h3>{s.customers_acquired} · {fmtMad(s.cac_mad)}</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>CA réalisé net</p>
              <h3>{fmtMad(s.net_realized_revenue_mad)}</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>Encaissé net / Remb.</p>
              <h3>{fmtMad(s.net_collected_mad)} ({fmtMad(s.refunds_mad)})</h3>
            </div>
          </article>
          <article className="mk-stat-card">
            <div>
              <p>ROAS / Marge nette</p>
              <h3>{fmtRatio(s.roas)} · {fmtMad(s.margin_mad)}</h3>
            </div>
          </article>
        </section>
      )}

      <div className="mk-table-wrap">
        <h3 style={{ padding: '0.75rem 1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart3 size={16} /> Synthèse par canal (Vérité CRM uniquement — MAD)
        </h3>
        <table className="mk-table">
          <thead>
            <tr>
              <th>Canal</th>
              <th>Dépense</th>
              <th>Leads</th>
              <th>Qualifiés</th>
              <th>Confirmés</th>
              <th>Nv. Clients</th>
              <th>CA net</th>
              <th>Encaissé</th>
              <th>Remb.</th>
              <th>CPL</th>
              <th>CAC</th>
              <th>ROAS</th>
            </tr>
          </thead>
          <tbody>
            {(report?.by_channel || []).map((row) => (
              <tr key={row.channel}>
                <td><strong>{row.channel}</strong></td>
                <td>{fmtMad(row.ad_spend_mad)}</td>
                <td>{row.leads_generated}</td>
                <td>{row.leads_qualified}</td>
                <td>{row.bookings_confirmed}</td>
                <td>{row.customers_acquired}</td>
                <td>{fmtMad(row.net_realized_revenue_mad)}</td>
                <td>{fmtMad(row.collected_revenue_mad)}</td>
                <td>{fmtMad(row.refunds_mad)}</td>
                <td>{fmtMad(row.cpl_mad)}</td>
                <td>{fmtMad(row.cac_mad)}</td>
                <td>{fmtRatio(row.roas)}</td>
              </tr>
            ))}
            {(!report || report.by_channel.length === 0) && (
              <tr>
                <td colSpan={12} className="empty-row">Aucune donnée d&apos;attribution sur cette période</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mk-table-wrap">
        <h3 style={{ padding: '0.75rem 1rem', margin: 0 }}>Cohortes (Mois × Canal × Service × Ville)</h3>
        <table className="mk-table">
          <thead>
            <tr>
              <th>Mois</th>
              <th>Canal</th>
              <th>Service</th>
              <th>Ville</th>
              <th>Dépense</th>
              <th>Leads</th>
              <th>Abos (Cr./Ren.)</th>
              <th>CA réalisé net</th>
              <th>CPL</th>
              <th>CAC</th>
              <th>ROAS</th>
            </tr>
          </thead>
          <tbody>
            {(report?.cohorts || []).map((c, idx) => (
              <tr key={`${c.month}-${c.channel}-${c.service}-${c.city}-${idx}`}>
                <td>{c.month || 'N/A'}</td>
                <td>{c.channel}</td>
                <td>{c.service}</td>
                <td>{c.city}</td>
                <td>{fmtMad(c.ad_spend_mad)}</td>
                <td>{c.leads_generated}</td>
                <td>{c.subscriptions_created} / {c.subscriptions_renewed}</td>
                <td>{fmtMad(c.net_realized_revenue_mad)}</td>
                <td>{fmtMad(c.cpl_mad)}</td>
                <td>{fmtMad(c.cac_mad)}</td>
                <td>{fmtRatio(c.roas)}</td>
              </tr>
            ))}
            {(!report || report.cohorts.length === 0) && (
              <tr>
                <td colSpan={11} className="empty-row">Aucune cohorte disponible</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mk-table-wrap" style={{ padding: '1rem' }}>
        <h3 style={{ marginTop: 0 }}>Saisie des dépenses publicitaires mensuelles (MAD)</h3>
        <form
          onSubmit={handleCreateSpend}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1rem', alignItems: 'end' }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem' }}>
            Mois (YYYY-MM)
            <input
              type="month"
              value={spendForm.month}
              onChange={(e) => setSpendForm((f) => ({ ...f, month: e.target.value }))}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem' }}>
            Canal
            <input
              type="text"
              value={spendForm.channel}
              onChange={(e) => setSpendForm((f) => ({ ...f, channel: e.target.value }))}
              placeholder="Google Ads / Meta Ads"
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem' }}>
            Service (optionnel)
            <input
              type="text"
              value={spendForm.service}
              onChange={(e) => setSpendForm((f) => ({ ...f, service: e.target.value }))}
              placeholder="menage_standard"
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem' }}>
            Ville (optionnel)
            <input
              type="text"
              value={spendForm.city}
              onChange={(e) => setSpendForm((f) => ({ ...f, city: e.target.value }))}
              placeholder="Casablanca"
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85rem' }}>
            Dépense (MAD)
            <input
              type="number"
              min="0"
              step="0.01"
              value={spendForm.spend_mad}
              onChange={(e) => setSpendForm((f) => ({ ...f, spend_mad: e.target.value }))}
              placeholder="1500"
              required
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={savingSpend}>
            <Plus size={15} /> {savingSpend ? 'Ajout...' : 'Ajouter dépense'}
          </button>
        </form>

        <table className="mk-table">
          <thead>
            <tr>
              <th>Mois</th>
              <th>Canal</th>
              <th>Service</th>
              <th>Ville</th>
              <th>Montant</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {adSpends.map((sp) => (
              <tr key={sp.id}>
                <td>{sp.month}</td>
                <td>{sp.channel}</td>
                <td>{sp.service || 'Tous'}</td>
                <td>{sp.city || 'Toutes'}</td>
                <td>{fmtMad(Number(sp.spend_mad))}</td>
                <td>{sp.notes || '—'}</td>
                <td>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Supprimer"
                    onClick={() => handleDeleteSpend(sp.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {adSpends.length === 0 && (
              <tr>
                <td colSpan={7} className="empty-row">Aucune dépense publicitaire saisie</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
