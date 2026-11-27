import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth';
import { getMe, getRolesPermissions } from './api/client';
import {
  hasPermission,
  normalizeRole,
  isAirbnbOnlyRole,
  AIRBNB_PERMISSIONS,
} from './utils/permissions';
import type { User } from './types';

// Layout & Auth
import AppLayout from './components/layout/AppLayout';
import Login from './pages/Login';
import { ToastContainer } from './components/common/Toast';

// Pages
import Dashboard from './pages/Dashboard';
import DemandesEnAttente from './pages/DemandesEnAttente';
import LeadsContacts from './pages/LeadsContacts';
import Clients from './pages/Clients';
import Profils from './pages/Profils';
import Historique from './pages/Historique';
import GestionAbonnements from './pages/GestionAbonnements';
import VueGlobale from './pages/finance/VueGlobale';
import LesSuivis from './pages/finance/LesSuivis';
import LaCaisse from './pages/finance/LaCaisse';
import Qualite from './pages/Qualite';
import Marketing from './pages/Marketing';
import ParametresProfil from './pages/parametres/Profil';
import ParametresUtilisateurs from './pages/parametres/Utilisateurs';
import ParametresJoursFeries from './pages/parametres/JoursFeries';
import ParametresSite from './pages/parametres/ParametresSite';
import ClientDetails from './pages/ClientDetails.tsx';
import ProfilDetails from './pages/ProfilDetails.tsx';
import Blog from './pages/seo/Blog';
import ArticleForm from './components/blog/ArticleForm';
import MoteurDevis from './pages/MoteurDevis';
import DevisList from './pages/devis/DevisList';
import DevisNouveau from './pages/devis/DevisNouveau';

// Airbnb Module
import AirbnbLayout from './pages/airbnb/AirbnbLayout';
import ClientsBiensView from './pages/airbnb/ClientsBiensView';
import NouvelleCommandeView from './pages/airbnb/NouvelleCommandeView';
import DossierCommandeView from './pages/airbnb/DossierCommandeView';
import RunnerLaverieView from './pages/airbnb/RunnerLaverieView';
import PlanningExecutionView from './pages/airbnb/PlanningExecutionView';
import FacturationAirbnbView from './pages/airbnb/FacturationAirbnbView';
import EspaceConciergerieView from './pages/airbnb/EspaceConciergerieView';
import ParametresAirbnbView from './pages/airbnb/ParametresAirbnbView';
import RunnerApp from './pages/runner/RunnerApp';
import EspaceLingeApp from './pages/laverie/EspaceLingeApp';


const getHomeRouteForUser = (user: User | null): string => {
  const role = normalizeRole(user);
  if (role === 'runner') return '/runner';
  if (role === 'responsable_linge') return '/laverie';
  if (role === 'client_conciergerie') return '/portail-conciergerie';
  if (role === 'responsable_facturation') return '/airbnb/facturation';
  return '/';
};

// Navigation guard function
const ProtectedRoute = ({ children }: { children: JSX.Element }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
};

const RoleGuardRoute = ({
  allow,
  children,
}: {
  allow: (user: User | null) => boolean;
  children: JSX.Element;
}) => {
  const { user } = useAuthStore();
  if (!allow(user)) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }
  return children;
};

const BackofficeGuard = ({ children }: { children: JSX.Element }) => {
  const { user } = useAuthStore();
  const role = normalizeRole(user);
  if (role === 'runner' || role === 'responsable_linge' || role === 'client_conciergerie') {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }
  return children;
};

// Route permission guard
const PermissionRoute = ({ permission, children }: { permission: string; children: JSX.Element }) => {
  const { user } = useAuthStore();
  const permissions = permission.split('|');
  const allowed = permissions.some(perm => hasPermission(user, perm.trim()));
  if (!allowed) {
    const fallback = getHomeRouteForUser(user);
    const safeFallback =
      fallback === '/' && !hasPermission(user, 'consulter_dashboard')
        ? '/parametres/profil'
        : fallback;
    return <Navigate to={safeFallback} replace />;
  }
  return children;
};

const ClassicBackofficeOnly = ({ children }: { children: JSX.Element }) => {
  const { user } = useAuthStore();
  if (isAirbnbOnlyRole(user)) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }
  return children;
};

const HomeIndexRoute = () => {
  const { user } = useAuthStore();
  if (normalizeRole(user) === 'responsable_facturation') {
    return <Navigate to="/airbnb/facturation" replace />;
  }
  return (
    <PermissionRoute permission="consulter_dashboard">
      <Dashboard />
    </PermissionRoute>
  );
};

const AirbnbIndexRedirect = () => {
  const { user } = useAuthStore();
  const role = normalizeRole(user);
  if (role === 'responsable_facturation') return <Navigate to="/airbnb/facturation" replace />;
  if (role === 'operationnel') return <Navigate to="/airbnb/planning" replace />;
  return <Navigate to="/airbnb/clients-biens" replace />;
};

const LingeAliasRoute = () => {
  const { user } = useAuthStore();
  const role = normalizeRole(user);
  if (role === 'runner') return <Navigate to="/runner" replace />;
  if (role === 'responsable_linge') return <Navigate to="/laverie" replace />;
  if (role === 'client_conciergerie') return <Navigate to="/portail-conciergerie" replace />;
  if (AIRBNB_PERMISSIONS.canAccessRunnerLaverieSupervision(user)) {
    return <Navigate to="/airbnb/runner-laverie" replace />;
  }
  return <Navigate to={getHomeRouteForUser(user)} replace />;
};

const FinanceIndexRedirect = () => {
  const { user } = useAuthStore();
  if (normalizeRole(user) === 'responsable_facturation') {
    return <Navigate to="/airbnb/facturation" replace />;
  }
  return <Navigate to="/finance/vue-globale" replace />;
};

export default function App() {
  const { isAuthenticated, setAuth } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || window.location.pathname === '/login') {
      return;
    }
    let active = true;
    getMe()
      .then((meRes) => {
        if (!active) return;
        if (meRes.data) {
          setAuth(meRes.data);
        }
        return getRolesPermissions();
      })
      .then((res) => {
        if (!active || !res) return;
        if (res.data) {
          localStorage.setItem('roles_permissions', JSON.stringify(res.data));
        }
      })
      .catch((err) => {
        const statusCode = err?.response?.status;
        if (statusCode === 401 || statusCode === 403) {
          useAuthStore.getState().logout();
          return;
        }
        console.error('Failed to revalidate session or roles permissions from API:', err);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, setAuth]);

  return (
    <BrowserRouter>
      <ToastContainer />
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Dedicated Standalone Applications (No Backoffice Sidebar) */}
        <Route
          path="/runner"
          element={
            <ProtectedRoute>
              <RoleGuardRoute
                allow={(u) => ['runner', 'admin', 'moderateur', 'responsable_operations', 'charge_operations'].includes(normalizeRole(u))}
              >
                <RunnerApp />
              </RoleGuardRoute>
            </ProtectedRoute>
          }
        />
        <Route
          path="/laverie"
          element={
            <ProtectedRoute>
              <RoleGuardRoute
                allow={(u) => ['responsable_linge', 'admin', 'moderateur', 'responsable_operations', 'charge_operations'].includes(normalizeRole(u))}
              >
                <EspaceLingeApp />
              </RoleGuardRoute>
            </ProtectedRoute>
          }
        />
        <Route
          path="/portail-conciergerie"
          element={
            <ProtectedRoute>
              <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessConciergeriePortal}>
                <EspaceConciergerieView />
              </RoleGuardRoute>
            </ProtectedRoute>
          }
        />
        <Route
          path="/airbnb/portail"
          element={
            <ProtectedRoute>
              <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessConciergeriePortal}>
                <EspaceConciergerieView />
              </RoleGuardRoute>
            </ProtectedRoute>
          }
        />
        <Route
          path="/airbnb/linge"
          element={
            <ProtectedRoute>
              <LingeAliasRoute />
            </ProtectedRoute>
          }
        />

        {/* Protected Routes directly inside Layout */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <BackofficeGuard>
                <AppLayout />
              </BackofficeGuard>
            </ProtectedRoute>
          }
        >
          <Route index element={<HomeIndexRoute />} />
          <Route path="dashboard" element={<HomeIndexRoute />} />
          <Route path="demandes" element={<PermissionRoute permission="consulter_demandes"><DemandesEnAttente /></PermissionRoute>} />
          <Route path="leads" element={<PermissionRoute permission="consulter_demandes"><LeadsContacts /></PermissionRoute>} />
          <Route path="clients/:id" element={<PermissionRoute permission="consulter_clients"><ClientDetails /></PermissionRoute>} />
          <Route path="clients" element={<PermissionRoute permission="consulter_clients"><Clients /></PermissionRoute>} />
          <Route path="profils/:id" element={<PermissionRoute permission="consulter_agents"><ProfilDetails /></PermissionRoute>} />
          <Route path="profils" element={<PermissionRoute permission="consulter_agents"><Profils /></PermissionRoute>} />
          <Route path="historique" element={<PermissionRoute permission="consulter_historique_global"><Historique /></PermissionRoute>} />
          <Route path="gestion-abonnement" element={<PermissionRoute permission="consulter_abonnements|consulter_planning_abonnements|consulter_facturation_abonnements"><GestionAbonnements /></PermissionRoute>} />
          
          {/* Airbnb & Conciergerie Routes */}
          <Route
            path="airbnb"
            element={
              <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice}>
                <AirbnbLayout />
              </RoleGuardRoute>
            }
          >
            <Route index element={<AirbnbIndexRedirect />} />
            <Route path="clients-biens" element={<ClientsBiensView />} />
            <Route path="biens" element={<ClientsBiensView />} />
            <Route
              path="nouvelle-commande"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessAirbnbNouvelleCommande}>
                  <NouvelleCommandeView />
                </RoleGuardRoute>
              }
            />
            <Route path="commandes" element={<DossierCommandeView />} />
            <Route path="commandes/:id" element={<DossierCommandeView />} />
            <Route
              path="runner-laverie"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessRunnerLaverieSupervision}>
                  <RunnerLaverieView />
                </RoleGuardRoute>
              }
            />
            <Route
              path="planning"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessAirbnbPlanning}>
                  <PlanningExecutionView />
                </RoleGuardRoute>
              }
            />
            <Route
              path="objets-trouves"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessAirbnbPlanning}>
                  <PlanningExecutionView />
                </RoleGuardRoute>
              }
            />
            <Route
              path="facturation"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canViewAirbnbFacturation}>
                  <FacturationAirbnbView />
                </RoleGuardRoute>
              }
            />
            <Route
              path="espace-conciergerie"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canAccessConciergeriePortal}>
                  <EspaceConciergerieView />
                </RoleGuardRoute>
              }
            />
            <Route
              path="parametres"
              element={
                <RoleGuardRoute allow={AIRBNB_PERMISSIONS.canReadAirbnbSettings}>
                  <ParametresAirbnbView />
                </RoleGuardRoute>
              }
            />
          </Route>

          <Route path="finance">
            <Route index element={<FinanceIndexRedirect />} />
            <Route path="vue-globale" element={<PermissionRoute permission="voir_la_caisse"><VueGlobale /></PermissionRoute>} />
            <Route path="les-suivis" element={<PermissionRoute permission="consulter_dus_agences_profils|consulter_suivi_commerciaux"><LesSuivis /></PermissionRoute>} />
            <Route path="la-caisse" element={<PermissionRoute permission="consulter_tresorerie|mouvements_caisse|sorties_caisse"><LaCaisse /></PermissionRoute>} />
          </Route>
          <Route path="qualite" element={<PermissionRoute permission="consulter_retours_qualite"><Qualite /></PermissionRoute>} />
          <Route path="marketing" element={<PermissionRoute permission="consulter_marketing"><Marketing /></PermissionRoute>} />
          <Route path="devis" element={<ClassicBackofficeOnly><DevisList /></ClassicBackofficeOnly>} />
          <Route path="devis/nouveau" element={<ClassicBackofficeOnly><DevisNouveau /></ClassicBackofficeOnly>} />
          <Route path="devis/calculateur" element={<ClassicBackofficeOnly><MoteurDevis /></ClassicBackofficeOnly>} />
          <Route path="parametres">
            <Route path="profil" element={<ParametresProfil />} />
            <Route path="utilisateurs" element={<PermissionRoute permission="parametres_globaux"><ParametresUtilisateurs /></PermissionRoute>} />
            <Route path="jours-feries" element={<PermissionRoute permission="parametres_globaux"><ParametresJoursFeries /></PermissionRoute>} />
            <Route path="site" element={<PermissionRoute permission="parametres_globaux"><ParametresSite /></PermissionRoute>} />
          </Route>

          {/* SEO / Blog Routes */}
          <Route path="seo">
            <Route path="blog" element={<PermissionRoute permission="rediger_blog"><Blog /></PermissionRoute>} />
            <Route path="blog/new" element={<PermissionRoute permission="rediger_blog"><ArticleForm /></PermissionRoute>} />
            <Route path="blog/edit/:id" element={<PermissionRoute permission="rediger_blog"><ArticleForm /></PermissionRoute>} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
