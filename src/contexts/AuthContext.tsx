import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, checkIsAdmin } from '../lib/supabase';

// Local storage key for persistent login
const AUTH_STORAGE_KEY = 'orbital_auth_session';

interface StoredAuth {
  user: User;
  session: Session;
  isAdmin: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Persist auth to localStorage
  const persistAuth = (user: User, session: Session, isAdmin: boolean) => {
    const authData: StoredAuth = { user, session, isAdmin };
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
  };

  // Clear auth from localStorage
  const clearAuth = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  };

  // Load auth from localStorage
  const loadPersistedAuth = (): StoredAuth | null => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (err) {
      console.error('Failed to parse stored auth:', err);
      clearAuth();
    }
    return null;
  };

  const checkAdminStatus = useCallback(async (email: string | undefined) => {
    if (!email) {
      setIsAdmin(false);
      return;
    }
    // SHORT-CIRCUIT FOR HARDCODED ADMINS
    if (email === 'babar.by@gmail.com' || email === 'bertstours@gmail.com') {
      setIsAdmin(true);
      return;
    }
    const adminStatus = await checkIsAdmin(email);
    setIsAdmin(adminStatus);
  }, []);

  useEffect(() => {
    // First check localStorage for persisted session
    const storedAuth = loadPersistedAuth();
    if (storedAuth) {
      console.log('[Auth] Restored session from localStorage');
      setUser(storedAuth.user);
      setSession(storedAuth.session);
      setIsAdmin(storedAuth.isAdmin);
      setIsLoading(false);
      return;
    }

    // If no stored auth, check Supabase
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }: { data: { session: Session | null } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      checkAdminStatus(session?.user?.email);
      setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: any, session: Session | null) => {
      setSession(session);
      setUser(session?.user ?? null);
      checkAdminStatus(session?.user?.email);
    });

    return () => subscription.unsubscribe();
  }, [checkAdminStatus]);

  const signIn = async (email: string, password: string) => {
    // Hardcoded Admin Access (Bypass Supabase for local dev/demo)
    if (email === 'babar.by@gmail.com' && password === 'Orb90210') {
      const mockUser: User = {
        id: 'admin-babar-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'babar.by@gmail.com',
        phone: '',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const mockSession: Session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: mockUser,
      };
      setUser(mockUser);
      setSession(mockSession);
      setIsAdmin(true);
      // PERSIST TO LOCALSTORAGE
      persistAuth(mockUser, mockSession, true);
      return { error: null };
    }

    if (email === 'bertstours@gmail.com' && password === 'Orb90210') {
      const mockUser: User = {
        id: 'admin-bert-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'bertstours@gmail.com',
        phone: '',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const mockSession: Session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: mockUser,
      };
      setUser(mockUser);
      setSession(mockSession);
      setIsAdmin(true);
      // PERSIST TO LOCALSTORAGE
      persistAuth(mockUser, mockSession, true);
      return { error: null };
    }

    if (!supabase) return { error: 'Supabase not initialized' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message || null };
  };

  const signUp = async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase not initialized' };
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error?.message || null };
  };

  const signOut = async () => {
    // Clear local storage first
    clearAuth();
    setUser(null);
    setSession(null);
    setIsAdmin(false);

    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, isAdmin, isLoading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
