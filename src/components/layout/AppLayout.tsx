import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, Users, UserCheck, History, Calendar,
  DollarSign, Star, Megaphone, Settings, LogOut, ChevronLeft, ChevronRight, Menu, X, Globe, ChevronDown, Building2
} from 'lucide-react';
import { useAuthStore, useNotificationStore } from '../../store/auth';
import {
  hasPermission,
  normalizeRole,
  isAirbnbOnlyRole,
  AIRBNB_PERMISSIONS,
} from '../../utils/permissions';
import logoUrl from '../../assets/LOGO-AGENCE-MENAGE.png';
import { NotificationBell } from './NotificationBell';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Tableau de bord' },
  { to: '/demandes', icon: ClipboardList, label: 'Demandes en attente', badge: true },
  { to: '/profils', icon: UserCheck, label: 'Liste des femmes de ménage' },
  { to: '/clients', icon: Users, label: 'Listing clients' },
  { to: '/historique', icon: History, label: 'Historique' },
  { to: '/gestion-abonnement', icon: Calendar, label: 'Gestion Abonnement' },
  {
    id: 'airbnb',
    icon: Building2,
    label: 'Airbnb & Conciergerie',
    children: [
      { to: '/airbnb/clients-biens', label: 'Clients & Biens' },
      { to: '/airbnb/nouvelle-commande', label: 'Nouvelle Commande' },
      { to: '/airbnb/commandes', label: 'Dossier Commande' },
      { to: '/airbnb/runner-laverie', label: 'Runner & Laverie' },
      { to: '/airbnb/planning', label: 'Planning & Exécution' },
      { to: '/airbnb/facturation', label: 'Facturation Conciergerie' },
      { to: '/airbnb/espace-conciergerie', label: 'Espace Conciergerie' },
      { to: '/portail-conciergerie', label: 'Portail Conciergerie' },
      { to: '/airbnb/parametres', label: 'Paramètres' },
    ]
  },
  {
    id: 'finance',
    icon: DollarSign,
    label: 'Gestion Financière',
    children: [
      { to: '/finance/vue-globale', label: 'Vue Globale' },
      { to: '/finance/les-suivis', label: 'Les suivis' },
      { to: '/finance/la-caisse', label: 'Trésorerie et Caisse' }
    ]
  },
  { to: '/qualite', icon: Star, label: 'Qualité & Feedback' },
  { to: '/marketing', icon: Megaphone, label: 'Marketing' },
  { 
    id: 'seo',
    icon: Globe, 
    label: 'SEO',
    children: [
      { to: '/seo/blog', label: 'Blog' }
    ]
  },
  {
    id: 'parametres',
    icon: Settings,
    label: 'Paramètres',
    children: [
      { to: '/parametres/profil', label: 'Mon Profil' },
      { to: '/parametres/utilisateurs', label: 'Utilisateurs & Rôles' },
      { to: '/parametres/jours-feries', label: 'Jours fériés' },
      { to: '/parametres/site', label: 'Paramètres du site' }
    ]
  },
];

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { pendingCount } = useNotificationStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const role = normalizeRole(user);
    if (role === 'runner') {
      navigate('/runner', { replace: true });
    } else if (role === 'responsable_linge') {
      navigate('/laverie', { replace: true });
    } else if (role === 'client_conciergerie') {
      navigate('/portail-conciergerie', { replace: true });
    }
  }, [user, navigate]);

  const airbnbOnly = isAirbnbOnlyRole(user);
  const currentRole = normalizeRole(user);

  const filteredNavItems = navItems.map(item => {
    // Cloisonnement strict pour les rôles Airbnb-only (ex: responsable_facturation)
    if (airbnbOnly) {
      if (item.id === 'airbnb') {
        if (!AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user)) return null;
        const allowedAirbnbChildren = item.children!.filter(child => {
          if (child.to === '/airbnb/facturation') return AIRBNB_PERMISSIONS.canViewAirbnbFacturation(user);
          if (child.to === '/airbnb/clients-biens') return AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user);
          if (child.to === '/airbnb/commandes') return AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user);
          if (child.to === '/airbnb/runner-laverie') return AIRBNB_PERMISSIONS.canAccessRunnerLaverieSupervision(user);
          if (child.to === '/airbnb/parametres') return AIRBNB_PERMISSIONS.canReadAirbnbSettings(user);
          return false;
        });
        return allowedAirbnbChildren.length > 0 ? { ...item, children: allowedAirbnbChildren } : null;
      }
      if (item.to === '/clients' && currentRole === 'responsable_facturation') {
        return hasPermission(user, 'consulter_clients') ? item : null;
      }
      if (item.id === 'parametres') {
        return {
          ...item,
          children: item.children!.filter(child => child.to === '/parametres/profil'),
        };
      }
      return null;
    }

    // If item has children, filter children
    if ('children' in item && item.children) {
      if (item.id === 'airbnb') {
        if (!AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user)) return null;
        const filteredAirbnbChildren = item.children.filter(child => {
          if (child.to === '/airbnb/clients-biens') return AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user);
          if (child.to === '/airbnb/nouvelle-commande') return AIRBNB_PERMISSIONS.canAccessAirbnbNouvelleCommande(user);
          if (child.to === '/airbnb/commandes') return AIRBNB_PERMISSIONS.canAccessAirbnbBackoffice(user);
          if (child.to === '/airbnb/runner-laverie') return AIRBNB_PERMISSIONS.canAccessRunnerLaverieSupervision(user);
          if (child.to === '/airbnb/planning') return AIRBNB_PERMISSIONS.canAccessAirbnbPlanning(user);
          if (child.to === '/airbnb/facturation') return AIRBNB_PERMISSIONS.canViewAirbnbFacturation(user);
          if (child.to === '/airbnb/espace-conciergerie' || child.to === '/portail-conciergerie') {
            return AIRBNB_PERMISSIONS.canAccessConciergeriePortal(user);
          }
          if (child.to === '/airbnb/parametres') return AIRBNB_PERMISSIONS.canReadAirbnbSettings(user);
          return true;
        });
        if (filteredAirbnbChildren.length === 0) return null;
        return { ...item, children: filteredAirbnbChildren };
      }

      const filteredChildren = item.children.filter(child => {
        if (child.to === '/finance/vue-globale') {
          return hasPermission(user, 'voir_la_caisse');
        }
        if (child.to === '/finance/les-suivis') {
          return hasPermission(user, 'consulter_dus_agences_profils') || hasPermission(user, 'consulter_suivi_commerciaux');
        }
        if (child.to === '/finance/la-caisse') {
          return hasPermission(user, 'consulter_tresorerie') || hasPermission(user, 'mouvements_caisse') || hasPermission(user, 'sorties_caisse');
        }
        if (child.to === '/seo/blog') {
          return hasPermission(user, 'rediger_blog');
        }
        if (child.to === '/parametres/utilisateurs' || child.to === '/parametres/jours-feries' || child.to === '/parametres/site') {
          return hasPermission(user, 'parametres_globaux');
        }
        return true;
      });
      
      if (filteredChildren.length === 0) return null;
      return { ...item, children: filteredChildren };
    }
    
    // Top-level items
    if (item.to === '/') {
      return hasPermission(user, 'consulter_dashboard') ? item : null;
    }
    if (item.to === '/demandes') {
      return hasPermission(user, 'consulter_demandes') ? item : null;
    }
    if (item.to === '/profils') {
      return hasPermission(user, 'consulter_agents') ? item : null;
    }
    if (item.to === '/clients') {
      return hasPermission(user, 'consulter_clients') ? item : null;
    }
    if (item.to === '/historique') {
      return hasPermission(user, 'consulter_historique_global') ? item : null;
    }
    if (item.to === '/gestion-abonnement') {
      const canAccess = hasPermission(user, 'consulter_abonnements') || 
                        hasPermission(user, 'consulter_planning_abonnements') || 
                        hasPermission(user, 'consulter_facturation_abonnements');
      return canAccess ? item : null;
    }
    if (item.to === '/qualite') {
      return hasPermission(user, 'consulter_retours_qualite') ? item : null;
    }
    if (item.to === '/marketing') {
      return hasPermission(user, 'consulter_marketing') ? item : null;
    }
    
    return item;
  }).filter((item): item is typeof navItems[number] => item !== null);
  const [expandedItems, setExpandedItems] = useState<string[]>(['airbnb', 'seo', 'finance', 'parametres']);

  const toggleExpand = (id: string) => {
    setExpandedItems(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      {/* Mobile top navigation */}
      <div className="mobile-header">
        <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)}>
          <Menu size={24} />
        </button>
        <div className="mobile-header-logo">
          <img src={logoUrl} alt="Agence Ménage" style={{ maxHeight: '40px' }} />
        </div>
        <div className="mobile-header-actions" style={{ display: 'flex', alignItems: 'center' }}>
          <NotificationBell />
        </div>
      </div>

      {/* Overlay for mobile sidebar */}
      {mobileOpen && (
        <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'sidebar-mobile-open' : ''}`}>
        <div className="sidebar-header">
          {!collapsed && (
            <div className="logo" style={{ display: 'flex', alignItems: 'center' }}>
              <img src={logoUrl} alt="Agence Ménage" style={{ maxHeight: '80px', width: 'auto', marginLeft: '-15px' }} />
            </div>
          )}
          <button className="collapse-btn desktop-only" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
          <button className="collapse-btn mobile-only" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {filteredNavItems.map((item) => {
            const { icon: Icon, label, badge } = item;
            const hasChildren = 'children' in item;
            const isExpanded = hasChildren && expandedItems.includes(item.id!);
            const isChildActive = hasChildren && item.children!.some(child => location.pathname.startsWith(child.to!));
            
            if (hasChildren) {
              return (
                <div key={item.id} className={`nav-group ${isChildActive ? 'group-active' : ''}`}>
                  <button 
                    className={`nav-item nav-parent ${isExpanded ? 'nav-parent-expanded' : ''} ${isChildActive ? 'nav-parent-active' : ''}`}
                    onClick={() => {
                      if (item.id === 'airbnb') {
                        const targetAirbnb =
                          currentRole === 'responsable_facturation' ? '/airbnb/facturation' : '/airbnb';
                        if (!location.pathname.startsWith('/airbnb')) {
                          navigate(targetAirbnb);
                        }
                        if (!isExpanded) {
                          toggleExpand(item.id!);
                        } else if (location.pathname.startsWith('/airbnb')) {
                          toggleExpand(item.id!);
                        }
                        return;
                      }
                      toggleExpand(item.id!);
                    }}
                  >
                    <span className="nav-icon">
                      <Icon size={20} />
                    </span>
                    {!collapsed && <span className="nav-label">{label}</span>}
                    {!collapsed && (
                      <ChevronDown size={14} className={`nav-chevron ${isExpanded ? 'rotated' : ''}`} />
                    )}
                    {collapsed && isChildActive && (
                      <span className="nav-badge-dot" style={{ backgroundColor: 'var(--accent)' }} />
                    )}
                  </button>
                  {isExpanded && !collapsed && (
                    <div className="nav-children">
                      {item.children!.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to!}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) => `nav-child-item ${isActive ? 'nav-child-active' : ''}`}
                        >
                          <span className="nav-child-label">{child.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to!}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
                title={collapsed ? label : undefined}
              >
                <span className="nav-icon">
                  <Icon size={20} />
                </span>
                {!collapsed && <span className="nav-label">{label}</span>}
                {!collapsed && badge && pendingCount > 0 && (
                  <span className="nav-badge">{pendingCount}</span>
                )}
                {collapsed && badge && pendingCount > 0 && (
                  <span className="nav-badge-dot" />
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {user && (
            <div 
              className={`user-info ${collapsed ? 'user-info-collapsed' : ''}`}
              onClick={() => navigate('/parametres/profil')}
              title={collapsed ? user.full_name : "Voir mon profil"}
            >
              <div className="avatar-wrapper">
                <div className="user-avatar">
                  {user.first_name?.[0]}{user.last_name?.[0]}
                </div>
                <span className="status-dot"></span>
              </div>
              {!collapsed && (
                <div className="user-details">
                  <p className="user-name">{user.full_name}</p>
                  <span className={`user-role-badge ${user.role?.toLowerCase() || ''}`}>
                    {(() => {
                      const r = normalizeRole(user);
                      if (r === 'responsable_commercial') return 'responsable commercial';
                      if (r === 'responsable_operations') return 'responsable opération';
                      if (r === 'charge_operations') return 'chargée des opérations';
                      if (r === 'responsable_facturation') return 'responsable facturation';
                      if (r === 'operationnel') return 'opérationnel';
                      return user.role?.replace(/_/g, ' ') || '';
                    })()}
                  </span>
                </div>
              )}
            </div>
          )}
          <button className="logout-btn" onClick={handleLogout} title="Déconnexion">
            <LogOut size={18} />
            {!collapsed && <span>Déconnexion</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        <header className="main-header">
          <NotificationBell />
        </header>
        <Outlet />
      </main>
    </div>
  );
}
