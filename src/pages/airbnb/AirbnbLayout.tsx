import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  PlusCircle,
  FileText,
  Shirt,
  Calendar,
  Receipt,
  Globe,
  Settings,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { useAuthStore } from '../../store/auth';
import { getCommandeStats, getFacturationResume } from '../../api/airbnb';
import type { CommandeStats, FacturationResume } from '../../types/airbnb';
import './AirbnbCore.css';
import './AirbnbLayout.css';

interface AirbnbTabConfig {
  key: string;
  to: string;
  label: string;
  icon: typeof Building2;
  badge?: number;
  badgeTone?: 'warn' | 'danger' | 'info';
  badgeTitle?: string;
  readOnly?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  moderateur: 'Modérateur',
  responsable_commercial: 'Resp. Commercial',
  commercial: 'Commercial',
  responsable_facturation: 'Resp. Facturation',
  responsable_operations: 'Resp. Opérations',
  charge_operations: 'Chargé Opérations',
  operationnel: 'Opérations',
  runner: 'Runner',
  responsable_linge: 'Resp. Linge',
  client_conciergerie: 'Conciergerie',
};

export default function AirbnbLayout() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const role = (user?.role || '').toLowerCase();

  const [cmdStats, setCmdStats] = useState<CommandeStats | null>(null);
  const [factStats, setFactStats] = useState<FacturationResume | null>(null);

  const canReadCommandeStats = useMemo(
    () =>
      [
        'admin',
        'moderateur',
        'responsable_commercial',
        'commercial',
        'responsable_facturation',
        'responsable_operations',
        'charge_operations',
        'operationnel',
      ].includes(role),
    [role]
  );

  const canReadFacturationStats = useMemo(
    () =>
      [
        'admin',
        'moderateur',
        'responsable_commercial',
        'commercial',
        'responsable_facturation',
      ].includes(role),
    [role]
  );

  const canCreateCommande = useMemo(
    () => ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role),
    [role]
  );

  useEffect(() => {
    let cancelled = false;

    const loadCounters = async () => {
      const promises: Promise<void>[] = [];

      if (canReadCommandeStats) {
        promises.push(
          getCommandeStats()
            .then((res) => {
              if (!cancelled) setCmdStats(res.data);
            })
            .catch(() => {
              /* silence non-blocking header stats */
            })
        );
      } else {
        setCmdStats(null);
      }

      if (canReadFacturationStats) {
        promises.push(
          getFacturationResume()
            .then((res) => {
              if (!cancelled) setFactStats(res.data);
            })
            .catch(() => {
              /* silence non-blocking header stats */
            })
        );
      } else {
        setFactStats(null);
      }

      await Promise.all(promises);
    };

    loadCounters();
    return () => {
      cancelled = true;
    };
  }, [canReadCommandeStats, canReadFacturationStats, location.pathname]);

  const tabs = useMemo<AirbnbTabConfig[]>(() => {
    const aAssigner = cmdStats?.a_assigner_demain_18h ?? 0;
    const ecartsLinge = cmdStats?.ecarts_linge_en_cours ?? 0;
    const propositionsIcal = cmdStats?.propositions_ical ?? 0;
    const facturesRetard = factStats?.factures_en_retard ?? 0;

    const allTabs: AirbnbTabConfig[] = [
      {
        key: 'clients-biens',
        to: '/airbnb/clients-biens',
        label: 'Clients & Biens',
        icon: Building2,
        readOnly: ['responsable_facturation', 'responsable_operations', 'charge_operations', 'operationnel'].includes(role),
      },
      {
        key: 'nouvelle-commande',
        to: '/airbnb/nouvelle-commande',
        label: 'Nouvelle Commande',
        icon: PlusCircle,
      },
      {
        key: 'planning',
        to: '/airbnb/planning',
        label: 'Planning & Exécution',
        icon: Calendar,
        badge: aAssigner > 0 ? aAssigner : undefined,
        badgeTone: 'warn',
        badgeTitle: `${aAssigner} commande(s) à assigner demain (18h)`,
        readOnly: role === 'responsable_facturation',
      },
      {
        key: 'commandes',
        to: '/airbnb/commandes',
        label: 'Dossier Commande',
        icon: FileText,
        badge: propositionsIcal > 0 ? propositionsIcal : undefined,
        badgeTone: 'info',
        badgeTitle: `${propositionsIcal} proposition(s) iCal en attente`,
        readOnly: role === 'responsable_facturation',
      },
      {
        key: 'runner-laverie',
        to: '/airbnb/runner-laverie',
        label: 'Runner & Laverie',
        icon: Shirt,
        badge: ecartsLinge > 0 ? ecartsLinge : undefined,
        badgeTone: 'danger',
        badgeTitle: `${ecartsLinge} écart(s) linge en cours`,
      },
      {
        key: 'facturation',
        to: '/airbnb/facturation',
        label: 'Facturation',
        icon: Receipt,
        badge: facturesRetard > 0 ? facturesRetard : undefined,
        badgeTone: 'danger',
        badgeTitle: `${facturesRetard} facture(s) en retard`,
        readOnly: ['commercial', 'responsable_commercial'].includes(role),
      },
      {
        key: 'espace-conciergerie',
        to: '/airbnb/espace-conciergerie',
        label: 'Portail Client',
        icon: Globe,
      },
      {
        key: 'parametres',
        to: '/airbnb/parametres',
        label: 'Paramètres',
        icon: Settings,
        readOnly: role !== 'admin',
      },
    ];

    const visibilityByRole: Record<string, string[]> = {
      admin: [
        'clients-biens',
        'nouvelle-commande',
        'planning',
        'commandes',
        'runner-laverie',
        'facturation',
        'espace-conciergerie',
        'parametres',
      ],
      moderateur: [
        'clients-biens',
        'nouvelle-commande',
        'planning',
        'commandes',
        'runner-laverie',
        'facturation',
        'espace-conciergerie',
        'parametres',
      ],
      responsable_commercial: [
        'clients-biens',
        'nouvelle-commande',
        'planning',
        'commandes',
        'runner-laverie',
        'facturation',
        'espace-conciergerie',
        'parametres',
      ],
      commercial: [
        'clients-biens',
        'nouvelle-commande',
        'planning',
        'commandes',
        'runner-laverie',
        'facturation',
        'espace-conciergerie',
        'parametres',
      ],
      responsable_facturation: [
        'clients-biens',
        'planning',
        'commandes',
        'facturation',
      ],
      responsable_operations: [
        'clients-biens',
        'planning',
        'commandes',
        'runner-laverie',
      ],
      charge_operations: [
        'clients-biens',
        'planning',
        'commandes',
        'runner-laverie',
      ],
      operationnel: [
        'clients-biens',
        'planning',
        'commandes',
        'runner-laverie',
      ],
      runner: ['runner-laverie'],
      responsable_linge: ['runner-laverie'],
      client_conciergerie: ['espace-conciergerie'],
    };

    const allowedKeys = visibilityByRole[role] || [];
    return allTabs.filter((tab) => allowedKeys.includes(tab.key));
  }, [role, cmdStats, factStats]);

  const showLiveStrip =
    ((cmdStats?.a_assigner_demain_18h ?? 0) > 0 && tabs.some((t) => t.key === 'planning')) ||
    ((cmdStats?.propositions_ical ?? 0) > 0 && tabs.some((t) => t.key === 'commandes')) ||
    ((cmdStats?.ecarts_linge_en_cours ?? 0) > 0 && tabs.some((t) => t.key === 'runner-laverie')) ||
    ((factStats?.factures_en_retard ?? 0) > 0 && tabs.some((t) => t.key === 'facturation'));

  return (
    <div className="abl-root">
      <header className="abl-header">
        <div className="abl-header-left">
          <span className="abl-badge-tag">
            <Sparkles size={12} /> Conciergerie &amp; Turnovers
          </span>
          <h1 className="abl-title">Module Airbnb</h1>
        </div>
        <div className="abl-header-actions">
          {role && (
            <span className="abl-role-pill" title={`Profil connecté : ${role}`}>
              <ShieldCheck size={14} />
              {ROLE_LABELS[role] || role}
            </span>
          )}
          {canCreateCommande && (
            <NavLink
              to="/airbnb/nouvelle-commande"
              className="abl-btn-cta"
            >
              <PlusCircle size={17} />
              Nouvelle Commande
            </NavLink>
          )}
        </div>
      </header>

      <nav className="abl-tabs-bar" aria-label="Navigation Module Airbnb">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            location.pathname === tab.to ||
            (tab.to === '/airbnb/commandes' && location.pathname.startsWith('/airbnb/commandes'));
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={`abl-tab-link ${isActive ? 'active' : ''}`}
              title={tab.badgeTitle || tab.label}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
              {tab.readOnly && <span className="abl-readonly-tag">Lecture</span>}
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className={`abl-tab-badge ${tab.badgeTone || 'warn'}`}>
                  {tab.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {showLiveStrip && (
        <div className="abl-live-strip" aria-label="Alertes temps réel">
          {(cmdStats?.a_assigner_demain_18h ?? 0) > 0 && tabs.some((t) => t.key === 'planning') && (
            <NavLink to="/airbnb/planning" className="abl-live-chip warn">
              <Clock size={13} />
              {cmdStats?.a_assigner_demain_18h} intervention(s) demain à assigner (18h)
            </NavLink>
          )}
          {(cmdStats?.propositions_ical ?? 0) > 0 && tabs.some((t) => t.key === 'commandes') && (
            <NavLink to="/airbnb/commandes?statut=proposition" className="abl-live-chip">
              <Calendar size={13} />
              {cmdStats?.propositions_ical} proposition(s) iCal à confirmer
            </NavLink>
          )}
          {(cmdStats?.ecarts_linge_en_cours ?? 0) > 0 && tabs.some((t) => t.key === 'runner-laverie') && (
            <NavLink to="/airbnb/runner-laverie" className="abl-live-chip danger">
              <AlertTriangle size={13} />
              {cmdStats?.ecarts_linge_en_cours} écart(s) linge à arbitrer
            </NavLink>
          )}
          {(factStats?.factures_en_retard ?? 0) > 0 && tabs.some((t) => t.key === 'facturation') && (
            <NavLink to="/airbnb/facturation" className="abl-live-chip danger">
              <Receipt size={13} />
              {factStats?.factures_en_retard} facture(s) en retard
            </NavLink>
          )}
        </div>
      )}

      <main className="abl-content">
        <Outlet />
      </main>
    </div>
  );
}
