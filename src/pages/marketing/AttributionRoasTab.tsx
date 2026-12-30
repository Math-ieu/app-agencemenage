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
    <div className="roas-container">
      <div className="roas-filters-card">
        <div className="mk-filters-row">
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
          <button
            type="button"
            className="btn btn-secondary roas-refresh-btn"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={15} /> {loading ? 'Chargement...' : 'Actualiser'}
          </button>
        </div>
      </div>

      {s && (
        <section className="roas-kpi-grid" aria-label="Indicateurs clés Attribution et ROAS">
          <article className="roas-kpi-card accent-slate">
            <p className="roas-kpi-label">Dépenses pub</p>
            <h3 className="roas-kpi-value">{fmtMad(s.ad_spend_mad)}</h3>
            <p className="roas-kpi-sub">Budget saisi sur la période</p>
          </article>
          <article className="roas-kpi-card accent-blue">
            <p className="roas-kpi-label">Leads / Qualifiés</p>
            <h3 className="roas-kpi-value">
              {s.leads_generated} / {s.leads_qualified}
            </h3>
            <p className="roas-kpi-sub">Confirmés : {s.bookings_confirmed}</p>
          </article>
          <article className="roas-kpi-card accent-amber">
            <p className="roas-kpi-label">CPL (Coût / Lead)</p>
            <h3 className="roas-kpi-value">{fmtMad(s.cpl_mad)}</h3>
            <p className="roas-kpi-sub">Coût moyen par lead</p>
          </article>
          <article className="roas-kpi-card accent-indigo">
            <p className="roas-kpi-label">Nouveaux clients</p>
            <h3 className="roas-kpi-value">{s.customers_acquired}</h3>
            <p className="roas-kpi-sub">CAC : {fmtMad(s.cac_mad)}</p>
          </article>
          <article className="roas-kpi-card accent-emerald">
            <p className="roas-kpi-label">CA réalisé net</p>
            <h3 className="roas-kpi-value">{fmtMad(s.net_realized_revenue_mad)}</h3>
            <p className="roas-kpi-sub">Ventes : {s.sales_count}</p>
          </article>
          <article className="roas-kpi-card accent-cyan">
            <p className="roas-kpi-label">Encaissé net</p>
            <h3 className="roas-kpi-value">{fmtMad(s.net_collected_mad)}</h3>
            <p className="roas-kpi-sub">Remb. : {fmtMad(s.refunds_mad)}</p>
          </article>
          <article className="roas-kpi-card">
            <p className="roas-kpi-label">ROAS</p>
            <h3 className="roas-kpi-value">{fmtRatio(s.roas)}</h3>
            <p className="roas-kpi-sub">Marge nette : {fmtMad(s.margin_mad)}</p>
          </article>
        </section>
      )}

      <section className="roas-card">
        <div className="roas-card-header">
          <h3 className="roas-card-title">
            <BarChart3 size={17} /> Synthèse par canal
          </h3>
          <span className="roas-card-badge">Vérité CRM uniquement — MAD</span>
        </div>
        <div className="roas-table-scroll">
          <table className="data-table roas-table">
            <thead>
              <tr>
                <th>Canal</th>
                <th className="num">Dépense</th>
                <th className="num">Leads</th>
                <th className="num">Qualifiés</th>
                <th className="num">Confirmés</th>
                <th className="num">Nv. Clients</th>
                <th className="num">CA net</th>
                <th className="num">Encaissé</th>
                <th className="num">Remb.</th>
                <th className="num">CPL</th>
                <th className="num">CAC</th>
                <th className="num">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {(report?.by_channel || []).map((row) => (
                <tr key={row.channel}>
                  <td>
                    <span className="roas-channel-pill">{row.channel}</span>
                  </td>
                  <td className="num">{fmtMad(row.ad_spend_mad)}</td>
                  <td className="num">{row.leads_generated}</td>
                  <td className="num">{row.leads_qualified}</td>
                  <td className="num">{row.bookings_confirmed}</td>
                  <td className="num">{row.customers_acquired}</td>
                  <td className="num"><strong>{fmtMad(row.net_realized_revenue_mad)}</strong></td>
                  <td className="num">{fmtMad(row.collected_revenue_mad)}</td>
                  <td className="num">{fmtMad(row.refunds_mad)}</td>
                  <td className="num">{fmtMad(row.cpl_mad)}</td>
                  <td className="num">{fmtMad(row.cac_mad)}</td>
                  <td className="num"><strong>{fmtRatio(row.roas)}</strong></td>
                </tr>
              ))}
              {(!report || report.by_channel.length === 0) && (
                <tr>
                  <td colSpan={12} className="roas-empty">
                    Aucune donnée d&apos;attribution sur cette période
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="roas-card">
        <div className="roas-card-header">
          <h3 className="roas-card-title">Cohortes (Mois × Canal × Service × Ville)</h3>
          <span className="roas-card-badge">
            {(report?.cohorts || []).length} ligne{(report?.cohorts || []).length > 1 ? 's' : ''}
          </span>
        </div>
        <div className="roas-table-scroll">
          <table className="data-table roas-table">
            <thead>
              <tr>
                <th>Mois</th>
                <th>Canal</th>
                <th>Service</th>
                <th>Ville</th>
                <th className="num">Dépense</th>
                <th className="num">Leads</th>
                <th className="num">Abos (Cr./Ren.)</th>
                <th className="num">CA réalisé net</th>
                <th className="num">CPL</th>
                <th className="num">CAC</th>
                <th className="num">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {(report?.cohorts || []).map((c, idx) => (
                <tr key={`${c.month}-${c.channel}-${c.service}-${c.city}-${idx}`}>
                  <td><strong>{c.month || 'N/A'}</strong></td>
                  <td>
                    <span className="roas-channel-pill">{c.channel}</span>
                  </td>
                  <td>{c.service}</td>
                  <td style={{ textTransform: 'capitalize' }}>{c.city}</td>
                  <td className="num">{fmtMad(c.ad_spend_mad)}</td>
                  <td className="num">{c.leads_generated}</td>
                  <td className="num">{c.subscriptions_created} / {c.subscriptions_renewed}</td>
                  <td className="num"><strong>{fmtMad(c.net_realized_revenue_mad)}</strong></td>
                  <td className="num">{fmtMad(c.cpl_mad)}</td>
                  <td className="num">{fmtMad(c.cac_mad)}</td>
                  <td className="num"><strong>{fmtRatio(c.roas)}</strong></td>
                </tr>
              ))}
              {(!report || report.cohorts.length === 0) && (
                <tr>
                  <td colSpan={11} className="roas-empty">
                    Aucune cohorte disponible
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="roas-card">
        <div className="roas-card-header">
          <h3 className="roas-card-title">Saisie des dépenses publicitaires mensuelles (MAD)</h3>
          <span className="roas-card-badge">
            {adSpends.length} dépense{adSpends.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="roas-spend-form-wrap">
          <form onSubmit={handleCreateSpend} className="roas-spend-form">
            <label>
              Mois (YYYY-MM)
              <input
                type="month"
                value={spendForm.month}
                onChange={(e) => setSpendForm((f) => ({ ...f, month: e.target.value }))}
                required
              />
            </label>
            <label>
              Canal
              <input
                type="text"
                value={spendForm.channel}
                onChange={(e) => setSpendForm((f) => ({ ...f, channel: e.target.value }))}
                placeholder="Google Ads / Meta Ads"
                required
              />
            </label>
            <label>
              Service (optionnel)
              <input
                type="text"
                value={spendForm.service}
                onChange={(e) => setSpendForm((f) => ({ ...f, service: e.target.value }))}
                placeholder="menage_standard"
              />
            </label>
            <label>
              Ville (optionnel)
              <input
                type="text"
                value={spendForm.city}
                onChange={(e) => setSpendForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="Casablanca"
              />
            </label>
            <label>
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
            <label>
              Notes (optionnel)
              <input
                type="text"
                value={spendForm.notes}
                onChange={(e) => setSpendForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Campagne AM2027..."
              />
            </label>
            <button type="submit" className="btn btn-primary roas-spend-submit" disabled={savingSpend}>
              <Plus size={15} /> {savingSpend ? 'Ajout...' : 'Ajouter dépense'}
            </button>
          </form>
        </div>

        <div className="roas-table-scroll">
          <table className="data-table roas-table">
            <thead>
              <tr>
                <th>Mois</th>
                <th>Canal</th>
                <th>Service</th>
                <th>Ville</th>
                <th className="num">Montant</th>
                <th>Notes</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {adSpends.map((sp) => (
                <tr key={sp.id}>
                  <td><strong>{sp.month}</strong></td>
                  <td>
                    <span className="roas-channel-pill">{sp.channel}</span>
                  </td>
                  <td>{sp.service || 'Tous'}</td>
                  <td style={{ textTransform: 'capitalize' }}>{sp.city || 'Toutes'}</td>
                  <td className="num"><strong>{fmtMad(Number(sp.spend_mad))}</strong></td>
                  <td>{sp.notes || '—'}</td>
                  <td className="num">
                    <button
                      type="button"
                      className="roas-delete-btn"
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
                  <td colSpan={7} className="roas-empty">
                    Aucune dépense publicitaire saisie
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
