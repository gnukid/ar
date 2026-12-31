import {
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { auth } from './firebase';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
];

let isSigningIn = false;
// In-memory access token cache only (never persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

type AuthListener = {
  onSuccess?: (user: User, token: string) => void;
  onFailure?: () => void;
};

const listeners = new Set<AuthListener>();

function notifyListeners() {
  const currentUser = auth.currentUser;
  listeners.forEach((l) => {
    if (currentUser && cachedAccessToken) {
      l.onSuccess?.(currentUser, cachedAccessToken);
    } else if (!isSigningIn) {
      l.onFailure?.();
    }
  });
}

function buildGoogleProvider(loginHint?: string | null): GoogleAuthProvider {
  const p = new GoogleAuthProvider();
  SCOPES.forEach((scope) => p.addScope(scope));
  if (loginHint) {
    p.setCustomParameters({ login_hint: loginHint });
  } else {
    p.setCustomParameters({ prompt: 'select_account' });
  }
  return p;
}

export type SignInResult =
  | { status: 'success'; user: User; accessToken: string }
  | { status: 'cancelled' }
  | { status: 'error'; code?: string; message: string };

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  const entry: AuthListener = { onSuccess: onAuthSuccess, onFailure: onAuthFailure };
  listeners.add(entry);

  const unsubscribeAuth = onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });

  // Immediately emit current state if already signed in with a cached token
  if (auth.currentUser && cachedAccessToken) {
    onAuthSuccess?.(auth.currentUser, cachedAccessToken);
  }

  return () => {
    listeners.delete(entry);
    unsubscribeAuth();
  };
};

export const googleSignIn = async (loginHint?: string | null): Promise<SignInResult> => {
  if (isSigningIn) {
    return { status: 'cancelled' };
  }
  try {
    isSigningIn = true;
    const provider = buildGoogleProvider(loginHint ?? auth.currentUser?.email);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      return {
        status: 'error',
        message: 'Could not obtain a Google Workspace access token. Please try again.',
      };
    }

    cachedAccessToken = credential.accessToken;
    isSigningIn = false;
    notifyListeners();
    return { status: 'success', user: result.user, accessToken: cachedAccessToken };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { status: 'cancelled' };
    }

    if (code === 'auth/popup-blocked') {
      return {
        status: 'error',
        code,
        message: 'The sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
      };
    }

    if (code === 'auth/unauthorized-domain') {
      return {
        status: 'error',
        code,
        message: 'This preview domain is not yet authorized for Firebase Auth. Open the app directly or add this domain in Firebase Authentication settings.',
      };
    }

    const message =
      error instanceof Error
        ? error.message
        : 'Sign-in failed. Please try again.';
    return { status: 'error', code, message };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
  notifyListeners();
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
  notifyListeners();
};
