import { completeAuthCallback } from "@/lib/auth/callback";
/**
 * Mobile Authentication Context
 *
 * Provides authentication state and methods for the mobile app.
 * Mirrors the web app's auth-context with mobile-specific adaptations.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { User, Session, AuthError } from "@supabase/supabase-js";
import { listenForSession } from "@/lib/auth/session-listener";
import { withDeadline } from "@/lib/data/request";
import { supabase } from "@/lib/supabase";
import { Database } from "@packages/types";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { Alert, Platform } from "react-native";
import { router } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";

// Types
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type UserRole = Database["public"]["Enums"]["user_role"];

interface AuthContextType {
  // State
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isSessionLoading: boolean;
  isProfileLoading: boolean;
  sessionError: string | null;
  profileError: string | null;
  retrySession: () => Promise<void>;

  // Auth methods
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;

  // Profile methods
  refreshProfile: () => Promise<void>;

  // Role helpers
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  isAdmin: () => boolean;
  isPresenter: () => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Enable Web Browser result handling
WebBrowser.maybeCompleteAuthSession();

/**
 * Authentication Provider Component
 *
 * Wrap your app with this provider to enable authentication throughout.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [storedProfile, setProfile] = useState<Profile | null>(null);
  const [isSessionLoading, setSessionLoading] = useState(true);
  const [isProfileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const mounted = useRef(true);
  const currentUserId = useRef<string | null>(null);
  const sessionRevision = useRef(0);
  const profileEpoch = useRef(0);
  const profileRequest = useRef<AbortController | null>(null);
  const profile = storedProfile?.id === user?.id ? storedProfile : null;
  const isLoading = isSessionLoading || isProfileLoading || authBusy;

  const applySession = useCallback((next: Session | null) => {
    if (!mounted.current) return;
    const nextId = next?.user.id ?? null;
    if (currentUserId.current !== nextId) {
      profileEpoch.current++;
      profileRequest.current?.abort();
      setProfile(null);
      setProfileError(null);
      setProfileLoading(!!nextId);
    }
    currentUserId.current = nextId;
    setSession(next);
    setUser(next?.user ?? null);
    setSessionError(null);
    setSessionLoading(false);
  }, []);

  const fetchProfile = useCallback(async (userId: string) => {
    const epoch = ++profileEpoch.current;
    profileRequest.current?.abort();
    const controller = new AbortController();
    profileRequest.current = controller;
    const current = () =>
      mounted.current &&
      epoch === profileEpoch.current &&
      currentUserId.current === userId;
    setProfileLoading(true);
    setProfileError(null);
    try {
      const result = await withDeadline(
        "profile",
        (signal) =>
          supabase
            .from("profiles")
            .select("*")
            .eq("id", userId)
            .abortSignal(signal)
            .single(),
        { signal: controller.signal, stage: "profile" },
      );
      if (result.error) throw result.error;
      if (current()) setProfile(result.data);
    } catch (error) {
      if (current() && (error as Error)?.name !== "AbortError") {
        setProfileError("Unable to load your profile. Please try again.");
      }
    } finally {
      if (current()) setProfileLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (currentUserId.current) await fetchProfile(currentUserId.current);
  }, [fetchProfile]);

  const retrySession = useCallback(async () => {
    const revision = sessionRevision.current;
    setSessionLoading(true);
    try {
      const result = await withDeadline(
        "restore",
        () => supabase.auth.getSession(),
        { stage: "session" },
      );
      if (result.error) throw result.error;
      if (mounted.current && revision === sessionRevision.current)
        applySession(result.data.session);
    } catch {
      if (mounted.current && revision === sessionRevision.current) {
        setSessionError(
          "Unable to restore your account. Check your connection and try again.",
        );
      }
    } finally {
      if (mounted.current && revision === sessionRevision.current)
        setSessionLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = listenForSession(supabase.auth, (next, event) => {
      sessionRevision.current++;
      applySession(next);
      if (event === "USER_UPDATED") setProfileRevision((value) => value + 1);
      if (event === "PASSWORD_RECOVERY") router.replace("/auth/reset-password");
    });
    void retrySession();
    const handleDeepLink = async (url: string) => {
      if (!mounted.current) return;
      try {
        const destination = await completeAuthCallback(url);
        if (destination && mounted.current) router.replace(destination);
      } catch {
        if (mounted.current)
          Alert.alert(
            "Link Expired",
            "This authentication link is invalid or has expired. Please try again.",
          );
      }
    };
    const linkSubscription = Linking.addEventListener("url", ({ url }) => {
      void handleDeepLink(url);
    });
    void Linking.getInitialURL()
      .then((url) => {
        if (url) void handleDeepLink(url);
      })
      .catch(() => undefined);
    return () => {
      mounted.current = false;
      sessionRevision.current++;
      profileEpoch.current++;
      profileRequest.current?.abort();
      unsubscribe();
      linkSubscription.remove();
    };
  }, [applySession, retrySession]);

  // Profile IO runs after the auth notification/lock has completed. A token
  // refresh for the same user does not fetch the profile again.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    void fetchProfile(userId);
    return () => {
      profileEpoch.current++;
      profileRequest.current?.abort();
    };
  }, [userId, profileRevision, fetchProfile]);

    // =========================================================================
    // Authentication Methods
    // =========================================================================

    /**
     * Sign in with email and password
     */
    const signInWithEmail = async (email: string, password: string) => {
        setAuthBusy(true);

        try {
            const { error } = await supabase.auth.signInWithPassword({
                email: email.trim().toLowerCase(),
                password,
            });

            if (error) throw error;
        } catch (error) {
            const authError = error as AuthError;
            Alert.alert('Login Failed', authError.message);
            throw error;
        } finally {
            setAuthBusy(false);
        }
    };

    /**
     * Sign up with email and password
     */
    const signUpWithEmail = async (email: string, password: string, fullName?: string) => {
        setAuthBusy(true);

        try {
            const { error } = await supabase.auth.signUp({
                email: email.trim().toLowerCase(),
                password,
                options: {
                    data: {
                        full_name: fullName,
                    },
                },
            });

            if (error) throw error;

            // Show success message
            Alert.alert(
                'Check Your Email',
                'We sent you a confirmation link. Please check your email to complete registration.',
                [{ text: 'OK' }]
            );
        } catch (error) {
            const authError = error as AuthError;
            Alert.alert('Sign Up Failed', authError.message);
            throw error;
        } finally {
            setAuthBusy(false);
        }
    };

    /**
     * Sign in with Google OAuth
     */
    const signInWithGoogle = async () => {
        try {
            // Get the redirect URL for deep linking
            const redirectUrl = Linking.createURL('auth/callback', { queryParams: { flow: 'login' } });

            const { data, error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: redirectUrl,
                    skipBrowserRedirect: true,
                },
            });

            if (error) throw error;

            if (data?.url) {
                // Open the OAuth URL in a web browser
                const result = await WebBrowser.openAuthSessionAsync(
                    data.url,
                    redirectUrl
                );

                if (result.type === 'success' && result.url) {
                    const destination = await completeAuthCallback(result.url);
                    if (destination) router.replace(destination);
                }
            }
        } catch (error) {
            console.error('Google sign in error:', error);
            Alert.alert('Login Failed', 'Unable to sign in with Google. Please try again.');
            throw error;
        }
    };

    /**
     * Sign in with Apple natively
     */
    const signInWithApple = async () => {
        try {
            if (Platform.OS !== 'ios') {
                throw new Error('Apple Sign In is only available on iOS');
            }

            const isAvailable = await AppleAuthentication.isAvailableAsync();
            if (!isAvailable) {
                throw new Error('Apple Sign In is not available on this device');
            }

            const credential = await AppleAuthentication.signInAsync({
                requestedScopes: [
                    AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                    AppleAuthentication.AppleAuthenticationScope.EMAIL,
                ],
            });

            // Sign in via Supabase native Apple flow
            if (credential.identityToken) {
                const { error } = await supabase.auth.signInWithIdToken({
                    provider: 'apple',
                    token: credential.identityToken,
                });

                if (error) {
                    throw error;
                }
            } else {
                throw new Error('No identityToken returned from Apple.');
            }
        } catch (error: any) {
            // User cancellation (ERR_REQUEST_CANCELED) should not show an error alert
            if (error.code === 'ERR_REQUEST_CANCELED') {
                return;
            }

            console.error('Apple sign in error:', error);
            Alert.alert('Login Failed', 'Unable to sign in with Apple. Please try again.');
            throw error;
        }
    };

    /**
     * Sign out
     */
    const signOut = async () => {
        try {
            const { error } = await supabase.auth.signOut();

            if (error) throw error;

            applySession(null);
        } catch (error) {
            console.error('Sign out error:', error);
            Alert.alert('Error', 'Unable to sign out. Please try again.');
            throw error;
        }
    };

    /**
     * Send password reset email
     */
    const resetPasswordForEmail = async (email: string) => {
        setAuthBusy(true);
        try {
            // Create a deep link for the auth callback
            const redirectUrl = Linking.createURL('auth/callback', { queryParams: { flow: 'recovery' } });

            const { error } = await supabase.auth.resetPasswordForEmail(
                email.trim().toLowerCase(),
                { redirectTo: redirectUrl }
            );

            if (error) throw error;

            Alert.alert(
                'Check Your Email',
                'We sent you a link to reset your password. Please check your email.',
                [{ text: 'OK' }]
            );
        } catch (error) {
            const authError = error as AuthError;
            Alert.alert('Reset Failed', authError.message);
            throw error;
        } finally {
            setAuthBusy(false);
        }
    };

    /**
     * Update user password
     */
    const updatePassword = async (password: string) => {
        setAuthBusy(true);
        try {
            const { error } = await supabase.auth.updateUser({ password });
            if (error) throw error;

            Alert.alert('Success', 'Your password has been updated.');
        } catch (error) {
            const authError = error as AuthError;
            Alert.alert('Update Failed', authError.message);
            throw error;
        } finally {
            setAuthBusy(false);
        }
    };

    // =========================================================================
    // Role Helper Methods
    // =========================================================================

    const hasRole = useCallback((role: UserRole): boolean => {
        return profile?.role === role;
    }, [profile]);

    const hasAnyRole = useCallback((roles: UserRole[]): boolean => {
        return profile?.role !== null && roles.includes(profile?.role as UserRole);
    }, [profile]);

    const isAdmin = useCallback((): boolean => {
        return hasRole('admin');
    }, [hasRole]);

    const isPresenter = useCallback((): boolean => {
        return hasRole('presenter') || hasRole('admin');
    }, [hasRole]);

    // =========================================================================
    // Context Value
    // =========================================================================

    const value: AuthContextType = {
        user,
        session,
        profile,
        isLoading,
        isAuthenticated: !!user,
        isSessionLoading,
        isProfileLoading,
        sessionError,
        profileError,
        retrySession,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signInWithApple,
        signOut,
        resetPasswordForEmail,
        updatePassword,
        refreshProfile,
        hasRole,
        hasAnyRole,
        isAdmin,
        isPresenter,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

/**
 * Hook to access authentication context
 *
 * @throws Error if used outside of AuthProvider
 */
export function useAuth(): AuthContextType {
    const context = useContext(AuthContext);

    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }

    return context;
}

/**
 * Hook for role-based access control
 *
 * @param requiredRole - Required role(s) for access
 * @returns Object with access status and role info
 */
export function useRoleAccess(requiredRole: UserRole | UserRole[]) {
    const { profile, isLoading, isAuthenticated } = useAuth();

    const roles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    const hasAccess = profile?.role !== null && roles.includes(profile?.role as UserRole);

    return {
        hasAccess,
        isLoading,
        isAuthenticated,
        currentRole: profile?.role,
        requiredRoles: roles,
    };
}
