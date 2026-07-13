import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from "react";
import * as api from "@/lib/api";

interface User {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  organization: string;
  isAdmin?: boolean;
  isViewer?: boolean;
  entityName?: string;
  contact?: string;
  location?: string;
  representative?: string;
  address?: string;
  project?: string;
}

// MFA challenge state (returned when MFA is required during login)
interface MfaChallenge {
  challengeId: string;
  setupRequired: boolean;
}

// Login result with MFA and password change info
interface LoginResult {
  success: boolean;
  mfaRequired?: MfaChallenge;
  mustChangePassword?: boolean;
  isAdmin?: boolean;
  project?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isViewer: boolean;
  isLoading: boolean;
  mustChangePassword: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  loginAsAdmin: (email: string, password: string) => Promise<LoginResult>;
  verifyMfa: (challengeId: string, code: string) => Promise<LoginResult>;
  logout: () => void;
  setUser: (user: User | null) => void;
  setToken: (token: string) => void;
  clearMustChangePassword: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes

// Map API response to User object
function mapApiUserToUser(apiUser: api.UserWithProfile): User {
  return {
    id: apiUser.id,
    username: apiUser.username,
    email: apiUser.email,
    firstName: apiUser.first_name || '',
    lastName: apiUser.last_name || '',
    organization: apiUser.entity_name || '',
    isAdmin: apiUser.is_admin || false,
    isViewer: apiUser.is_viewer || false,
    entityName: apiUser.entity_name,
    contact: apiUser.contact,
    location: apiUser.location,
    representative: apiUser.representative,
    address: apiUser.address,
    project: apiUser.project,
  };
}

function parseStoredUser(storedUser: string): User | null {
  try {
    const data = JSON.parse(storedUser);
    if (!data || typeof data !== 'object') return null;

    // Already in app/User shape (camelCase)
    if ('firstName' in data || 'lastName' in data || 'organization' in data) {
      return data as User;
    }

    // Likely API shape (snake_case)
    if ('first_name' in data || 'last_name' in data || 'entity_name' in data) {
      return mapApiUserToUser(data as any);
    }

    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const inactivityTimerRef = useRef<number | null>(null);

  const clearInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current !== null) {
      window.clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  // React to explicit auth invalidation (401/403) and cross-tab token changes.
  useEffect(() => {
    const handleAuthInvalid = () => {
      api.clearToken();
      localStorage.removeItem('chirongo_user');
      setUser(null);
    };

    const handleStorage = (e: StorageEvent) => {
      // If another tab logs out (or the API client clears the token), sync this tab.
      if (e.key === 'hydrocloud_token' && !e.newValue) {
        handleAuthInvalid();
      }
    };

    window.addEventListener(api.AUTH_INVALID_EVENT, handleAuthInvalid as EventListener);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(api.AUTH_INVALID_EVENT, handleAuthInvalid as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Check for existing session on mount
  useEffect(() => {
    const initAuth = async () => {
      try {
        // Check if there's a stored token
        const token = api.getToken();
        const storedUser = localStorage.getItem("chirongo_user");

        if (token) {
          // Hydrate from storage immediately to avoid redirect loops while validating.
          if (storedUser) {
            const hydrated = parseStoredUser(storedUser);
            if (hydrated) {
              setUser(hydrated);
            }
          }

          // Validate token by fetching user info.
          try {
            const userData = await api.getMe();
            const mappedUser = mapApiUserToUser(userData as any);
            setUser(mappedUser);
            localStorage.setItem("chirongo_user", JSON.stringify(mappedUser));
          } catch (error: any) {
            const status = error?.status;
            // Only clear the session on auth errors; keep hydrated session on transient network errors.
            if (status === 401 || status === 403) {
              console.log("Token validation failed (unauthorized), clearing session");
              api.clearToken();
              localStorage.removeItem("chirongo_user");
              setUser(null);
            } else {
              console.warn("Auth validation failed (network/unknown), keeping existing session", error);
            }
          }
        } else {
          // No token - ensure user is cleared
          api.clearToken();
          localStorage.removeItem("chirongo_user");
          setUser(null);
        }
      } catch (error) {
        console.error("Auth initialization error:", error);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string): Promise<LoginResult> => {
    const response = await api.loginWithEmail(email, password);
    console.log("AuthContext login - API response:", response);
    console.log("AuthContext login - response.user:", response.user);
    console.log("AuthContext login - response.user.is_admin:", response.user?.is_admin);

    // Check if MFA is required
    if (response.mfa_required && response.mfa_challenge_id) {
      return {
        success: false,
        mfaRequired: {
          challengeId: response.mfa_challenge_id,
          setupRequired: response.mfa_setup_required || false,
        },
      };
    }

    // Login complete - set user
    const mappedUser = mapApiUserToUser(response.user);
    console.log("AuthContext login - mapped user:", mappedUser);
    console.log("AuthContext login - isAdmin:", mappedUser.isAdmin);
    setUser(mappedUser);
    localStorage.setItem("chirongo_user", JSON.stringify(mappedUser));

    // Check if password change is required
    if (response.must_change_password) {
      setMustChangePassword(true);
      return { success: true, mustChangePassword: true, isAdmin: mappedUser.isAdmin, project: mappedUser.project };
    }

    console.log("AuthContext login - returning result with isAdmin:", mappedUser.isAdmin);
    return { success: true, isAdmin: mappedUser.isAdmin, project: mappedUser.project };
  };

  const loginAsAdmin = async (email: string, password: string): Promise<LoginResult> => {
    // Same as regular login, admin status comes from backend
    return login(email, password);
  };

  const verifyMfa = async (challengeId: string, code: string): Promise<LoginResult> => {
    const response = await api.mfaVerify({ challenge_id: challengeId, code });

    // MFA verified - set user
    const mappedUser = mapApiUserToUser(response.user);
    console.log("AuthContext login - mapped user:", mappedUser);
    console.log("AuthContext login - isAdmin:", mappedUser.isAdmin);
    setUser(mappedUser);
    localStorage.setItem("chirongo_user", JSON.stringify(mappedUser));

    // Check if password change is required
    if (response.must_change_password) {
      setMustChangePassword(true);
      return { success: true, mustChangePassword: true, isAdmin: mappedUser.isAdmin, project: mappedUser.project };
    }

    console.log("AuthContext login - returning result with isAdmin:", mappedUser.isAdmin);
    return { success: true, isAdmin: mappedUser.isAdmin, project: mappedUser.project };
  };

  const logout = useCallback(() => {
    clearInactivityTimer();

    // Clear all authentication data
    api.logout();
    setUser(null);

    // Clear all localStorage items related to the app
    localStorage.removeItem("chirongo_user");
    localStorage.removeItem("hydrocloud_token");
    localStorage.removeItem("hydrocloud_sensor_settings");
    localStorage.removeItem("hydrocloud_gateway_names");
    localStorage.removeItem("hydrocloud_sensor_names");

    // Clear sessionStorage
    sessionStorage.clear();

    // Clear all cookies (for security)
    document.cookie.split(";").forEach((c) => {
      document.cookie = c
        .replace(/^ +/, "")
        .replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
    });

    // Redirect to login page with cache-busting
    window.location.href = "/?logout=" + Date.now();
  }, [clearInactivityTimer]);

  const scheduleInactivityTimeout = useCallback(() => {
    clearInactivityTimer();
    inactivityTimerRef.current = window.setTimeout(() => {
      logout();
    }, INACTIVITY_TIMEOUT_MS);
  }, [clearInactivityTimer, logout]);

  const handleUserActivity = useCallback(() => {
    if (!user) return;
    scheduleInactivityTimeout();
  }, [scheduleInactivityTimeout, user]);

  useEffect(() => {
    if (!user) {
      clearInactivityTimer();
      return;
    }

    scheduleInactivityTimeout();
    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];

    activityEvents.forEach((event) => window.addEventListener(event, handleUserActivity));
    return () => {
      activityEvents.forEach((event) => window.removeEventListener(event, handleUserActivity));
      clearInactivityTimer();
    };
  }, [user, scheduleInactivityTimeout, handleUserActivity, clearInactivityTimer]);

  const setToken = (token: string) => {
    api.setToken(token);
  };

  const clearMustChangePassword = () => {
    setMustChangePassword(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAdmin: user?.isAdmin || false,
        isViewer: user?.isViewer || false,
        isLoading,
        mustChangePassword,
        login,
        loginAsAdmin,
        verifyMfa,
        logout,
        setUser,
        setToken,
        clearMustChangePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
