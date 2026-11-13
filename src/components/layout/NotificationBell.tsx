import { useEffect, useState, useCallback } from 'react';
import { Bell } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { getNotificationsUrgentes, getAppNotifications, markNotificationRead } from '../../api/client';
import { useNavigate } from 'react-router-dom';
import { AppNotification } from '../../types';
import { useAuthStore } from '../../store/auth';
import { isAirbnbOnlyRole, normalizeRole } from '../../utils/permissions';

interface UrgentDemand {
  id: number;
  client: string;
  service: string;
  hours_pending: number;
  created_at: string;
}

const getAirbnbBadgeInfo = (type?: string): { label: string; bg: string; color: string } | null => {
  if (!type || !type.startsWith('airbnb_')) return null;
  if (type.includes('ecart_linge')) {
    return { label: 'Écart linge', bg: '#fef2f2', color: '#dc2626' };
  }
  if (type.includes('sans_demarrage') || type.includes('retard') || type.includes('urgence')) {
    return { label: 'Alerte terrain', bg: '#fff7ed', color: '#ea580c' };
  }
  if (type.includes('objet_trouve')) {
    return { label: 'Objet trouvé', bg: '#fefce8', color: '#ca8a04' };
  }
  if (type.includes('probatoire') || type.includes('bascule') || type.includes('seuil') || type.includes('impaye') || type.includes('factur')) {
    return { label: 'Facturation & Suivi', bg: '#eff6ff', color: '#2563eb' };
  }
  if (type.includes('18h') || type.includes('remontee')) {
    return { label: 'Remontée 18h', bg: '#ecfdf5', color: '#059669' };
  }
  return { label: 'Airbnb', bg: '#f0fdf4', color: '#037265' };
};

export function NotificationBell() {
  const { user } = useAuthStore();
  const airbnbOnly = isAirbnbOnlyRole(user);
  const [urgentNotifs, setUrgentNotifs] = useState<UrgentDemand[]>([]);
  const [planningNotifs, setPlanningNotifs] = useState<AppNotification[]>([]);
  const [activeTab, setActiveTab] = useState<'urgent' | 'planning'>(airbnbOnly ? 'planning' : 'urgent');
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (airbnbOnly && activeTab === 'urgent') {
      setActiveTab('planning');
    }
  }, [airbnbOnly, activeTab]);

  const fetchNotifications = useCallback(async () => {
    try {
      if (airbnbOnly) {
        setUrgentNotifs([]);
        const planningRes = await getAppNotifications();
        const pData = planningRes.data;
        const notificationsArray = Array.isArray(pData) ? pData : (pData?.results || []);
        setPlanningNotifs(notificationsArray);
        return;
      }

      const [urgentSettled, planningSettled] = await Promise.allSettled([
        getNotificationsUrgentes(),
        getAppNotifications(),
      ]);

      if (urgentSettled.status === 'fulfilled') {
        setUrgentNotifs(urgentSettled.value.data || []);
      }
      if (planningSettled.status === 'fulfilled') {
        const pData = planningSettled.value.data;
        const notificationsArray = Array.isArray(pData) ? pData : (pData?.results || []);
        setPlanningNotifs(notificationsArray);
      }
    } catch (e) {
      console.error('Failed to fetch notifications', e);
    }
  }, [airbnbOnly]);

  useEffect(() => {
    fetchNotifications();
    // Poll every 30 seconds for responsive push-style alerts
    const interval = setInterval(fetchNotifications, 30 * 1000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const resolveNotificationTarget = (notif: AppNotification): string | null => {
    const role = normalizeRole(user);
    if (role === 'runner') return '/runner';
    if (role === 'responsable_linge') return '/laverie';
    if (role === 'client_conciergerie') return '/portail-conciergerie';

    const rawUrl = notif.lien_url || (notif.commande_airbnb ? `/airbnb/commandes/${notif.commande_airbnb}` : '');
    if (!rawUrl) return null;
    if (role === 'responsable_facturation' && (rawUrl === '/' || rawUrl === '/dashboard')) {
      return '/airbnb/facturation';
    }
    return rawUrl;
  };

  const handlePlanningNotifClick = async (notif: AppNotification) => {
    if (!notif.is_read) {
      setPlanningNotifs((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      try {
        await markNotificationRead(notif.id);
      } catch (err) {
        console.error('Failed to mark read', err);
      }
    }
    const target = resolveNotificationTarget(notif);
    if (target) {
      setOpen(false);
      navigate(target);
    }
  };

  const unreadPlanningCount = planningNotifs.filter(n => !n.is_read).length;
  const totalCount = (airbnbOnly ? 0 : urgentNotifs.length) + unreadPlanningCount;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', padding: '8px' }}>
          <Bell size={20} color="var(--primary, #037265)" />
          {totalCount > 0 && (
            <span style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              backgroundColor: '#ef4444',
              color: 'white',
              borderRadius: '50%',
              width: '18px',
              height: '18px',
              fontSize: '11px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              border: '2px solid white'
            }}>
              {totalCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" style={{ width: '360px', padding: 0, backgroundColor: '#ffffff', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', zIndex: 100 }}>
        {/* Header Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
          {!airbnbOnly && (
            <button
              onClick={() => setActiveTab('urgent')}
              style={{
                flex: 1,
                padding: '12px 0',
                border: 'none',
                borderBottom: activeTab === 'urgent' ? '3px solid #ef4444' : 'none',
                background: 'none',
                fontWeight: 700,
                color: activeTab === 'urgent' ? '#ef4444' : '#64748b',
                cursor: 'pointer',
                fontSize: '13px',
                transition: 'all 0.2s'
              }}
            >
              Urgents ({urgentNotifs.length})
            </button>
          )}
          <button
            onClick={() => setActiveTab('planning')}
            style={{
              flex: 1,
              padding: '12px 0',
              border: 'none',
              borderBottom: activeTab === 'planning' ? '3px solid #037265' : 'none',
              background: 'none',
              fontWeight: 700,
              color: activeTab === 'planning' ? '#037265' : '#64748b',
              cursor: 'pointer',
              fontSize: '13px',
              transition: 'all 0.2s'
            }}
          >
            Alertes & Planning ({unreadPlanningCount})
          </button>
        </div>

        {/* Content list */}
        <div style={{ maxHeight: '400px', overflowY: 'auto', backgroundColor: '#ffffff' }}>
          {!airbnbOnly && activeTab === 'urgent' ? (
            urgentNotifs.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                Aucune demande urgente en attente.
              </div>
            ) : (
              urgentNotifs.map((notif) => (
                <div 
                  key={notif.id} 
                  onClick={() => {
                    setOpen(false);
                    navigate(`/demandes`);
                  }}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    cursor: 'pointer',
                    backgroundColor: '#ffffff',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600, fontSize: '13px', color: '#0f172a' }}>{notif.client}</span>
                    <span style={{ fontSize: '12px', color: '#ef4444', fontWeight: 500 }}>
                      {notif.hours_pending}h d'attente
                    </span>
                  </div>
                  <div style={{ fontSize: '13px', color: '#475569' }}>
                    Demande de {notif.service} en attente depuis bientôt 24h !
                  </div>
                </div>
              ))
            )
          ) : (
            planningNotifs.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                Aucune alerte ou rappel d'intervention.
              </div>
            ) : (
              planningNotifs.map((notif) => {
                const airbnbBadge = getAirbnbBadgeInfo(notif.type);
                const targetPath = resolveNotificationTarget(notif);
                return (
                  <div 
                    key={notif.id}
                    onClick={() => handlePlanningNotifClick(notif)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: notif.is_read ? '#ffffff' : '#f0fdf4',
                      transition: 'background-color 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      cursor: targetPath || !notif.is_read ? 'pointer' : 'default',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = notif.is_read ? '#f8fafc' : '#dcfce7'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = notif.is_read ? '#ffffff' : '#f0fdf4'}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                        {airbnbBadge && (
                          <span
                            style={{
                              display: 'inline-block',
                              width: 'fit-content',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              backgroundColor: airbnbBadge.bg,
                              color: airbnbBadge.color,
                              letterSpacing: '0.02em',
                            }}
                          >
                            {airbnbBadge.label}
                          </span>
                        )}
                        <span style={{ fontWeight: 600, fontSize: '13px', color: '#0f172a', paddingRight: '4px' }}>
                          {notif.title}
                        </span>
                      </div>
                      {!notif.is_read && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await markNotificationRead(notif.id);
                              fetchNotifications();
                            } catch (err) {
                              console.error('Failed to mark read', err);
                            }
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#037265',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: '#e6f4f2',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#d0ebd8'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#e6f4f2'}
                        >
                          Marquer lu
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: '1.4' }}>
                      {notif.message}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px' }}>
                      <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                        {new Date(notif.created_at).toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      {targetPath && (
                        <span style={{ fontSize: '11px', fontWeight: 600, color: '#037265' }}>
                          Ouvrir →
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
