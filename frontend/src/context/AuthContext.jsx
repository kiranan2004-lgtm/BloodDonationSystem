import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('lifelink_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [publicMeta, setPublicMeta] = useState({
    stats: {},
    city_activity: [],
    featured_blood_banks: [],
    blood_groups: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    locations: {},
    medical_disclaimer:
      'LifeLink is a voluntary donor discovery platform and is NOT an emergency medical service.',
  });
  const [toastMessage, setToastMessage] = useState(null);
  const wsRef = useRef(null);

  const showToast = useCallback((text, type = 'info') => {
    setToastMessage({ id: Date.now(), text, type });
  }, []);

  const clearToast = useCallback(() => setToastMessage(null), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const fetchPublicMeta = useCallback(async () => {
    try {
      const res = await api.get('/auth/public-meta/');
      setPublicMeta(res.data);
    } catch {
      // Keep defaults if offline
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    const token = localStorage.getItem('lifelink_access_token');
    if (!token) return;
    try {
      const [notifRes, convRes] = await Promise.all([
        api.get('/notifications/'),
        api.get('/communications/conversations/').catch(() => ({ data: { total_unread: 0 } })),
      ]);
      setNotifications(notifRes.data.results || notifRes.data || []);
      setUnreadMessagesCount(convRes.data?.total_unread || 0);
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem('lifelink_access_token');
    localStorage.removeItem('lifelink_refresh_token');
    localStorage.removeItem('lifelink_user');
    setUser(null);
    setNotifications([]);
    setUnreadMessagesCount(0);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    fetchPublicMeta();
    const initAuth = async () => {
      const token = localStorage.getItem('lifelink_access_token');
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me/');
        setUser(res.data);
        localStorage.setItem('lifelink_user', JSON.stringify(res.data));
        await fetchNotifications();
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, [clearSession, fetchNotifications, fetchPublicMeta]);

  useEffect(() => {
    const onExpired = () => {
      clearSession();
      showToast('Your session expired. Please sign in again.', 'error');
    };
    window.addEventListener('lifelink:session-expired', onExpired);
    return () => window.removeEventListener('lifelink:session-expired', onExpired);
  }, [clearSession, showToast]);

  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('lifelink_access_token');
    if (!token) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/notifications/?token=${encodeURIComponent(token)}`;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          setNotifications((prev) => {
            if (prev.some((n) => n.id === payload.id)) return prev;
            return [payload, ...prev];
          });
          if (payload.notification_type === 'NEW_MESSAGE') {
            setUnreadMessagesCount((c) => c + 1);
          }
          showToast(payload.title || 'New notification received', 'info');
        } catch {
          // Ignore malformed ws frames
        }
      };
    } catch {
      // Fallback to polling only
    }

    const pollInterval = setInterval(fetchNotifications, 15000);
    return () => {
      clearInterval(pollInterval);
      if (socket && socket.readyState <= 1) {
        socket.close();
      }
    };
  }, [user, fetchNotifications, showToast]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login/', { email, password });
    localStorage.setItem('lifelink_access_token', res.data.access);
    localStorage.setItem('lifelink_refresh_token', res.data.refresh);
    localStorage.setItem('lifelink_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    await fetchNotifications();
    showToast(`Welcome back, ${res.data.user.full_name}`, 'success');
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register/', payload);
    localStorage.setItem('lifelink_access_token', res.data.access);
    localStorage.setItem('lifelink_refresh_token', res.data.refresh);
    localStorage.setItem('lifelink_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    await fetchNotifications();
    showToast('Account created successfully.', 'success');
    return res.data.user;
  };

  const logout = async () => {
    const refresh = localStorage.getItem('lifelink_refresh_token');
    try {
      if (refresh) {
        await api.post('/auth/logout/', { refresh });
      }
    } catch {
      // Ignore error on logout
    } finally {
      clearSession();
      showToast('Signed out cleanly.', 'info');
    }
  };

  const markNotificationRead = async (id) => {
    await api.patch(`/notifications/${id}/read/`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    await api.post('/notifications/read-all/');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        notifications,
        unreadCount,
        unreadMessagesCount,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        publicMeta,
        fetchPublicMeta,
        toastMessage,
        showToast,
        clearToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
