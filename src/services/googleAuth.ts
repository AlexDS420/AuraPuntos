import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';

export interface GoogleSignInResult {
  ok: boolean;
  accessToken?: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  uid?: string;
  error?: string;
  cancelled?: boolean;
}

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  oAuthClientId?: string;
}

const configModules = import.meta.glob<{ default?: FirebaseAppletConfig }>(
  '/firebase-applet-config.json',
  { eager: true },
);

function getFirebaseConfig(): FirebaseAppletConfig | null {
  const mod = configModules['/firebase-applet-config.json'];
  const raw = (mod?.default ?? mod) as FirebaseAppletConfig | undefined;
  if (!raw || !raw.apiKey || !raw.authDomain || !raw.projectId) {
    return null;
  }
  return raw;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
// Access token is kept strictly in JS memory — never stored in localStorage/sessionStorage.
let cachedAccessToken: string | null = null;

async function ensureFirebaseAuth(): Promise<{
  auth: Auth;
  authModule: typeof import('firebase/auth');
} | null> {
  const config = getFirebaseConfig();
  if (!config) return null;
  const [appModule, authModule] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  if (!cachedApp) {
    cachedApp =
      appModule.getApps().length > 0
        ? appModule.getApps()[0]
        : appModule.initializeApp(config);
  }
  if (!cachedAuth) {
    cachedAuth = authModule.getAuth(cachedApp);
  }
  return { auth: cachedAuth, authModule };
}

export function getCachedGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signInWithGoogleAccount(): Promise<GoogleSignInResult> {
  const firebase = await ensureFirebaseAuth();
  if (!firebase) {
    return {
      ok: false,
      error:
        'El acceso con Gmail aún no está activado en este entorno. Completa la configuración de Google o usa tu correo y contraseña.',
    };
  }

  const { auth, authModule } = firebase;
  const provider = new authModule.GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/userinfo.email');
  provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await authModule.signInWithPopup(auth, provider);
    const credential = authModule.GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? undefined;
    if (!accessToken) {
      return {
        ok: false,
        error: 'No se pudo obtener la autorización de Google. Intenta nuevamente.',
      };
    }
    cachedAccessToken = accessToken;
    const email = result.user.email?.trim().toLowerCase() ?? '';
    if (!email) {
      return {
        ok: false,
        error: 'Tu cuenta de Google no devolvió un correo válido.',
      };
    }
    return {
      ok: true,
      accessToken,
      email,
      displayName: result.user.displayName?.trim() || email.split('@')[0] || 'Usuario',
      photoURL:
        result.user.photoURL && result.user.photoURL.startsWith('https://')
          ? result.user.photoURL
          : undefined,
      uid: result.user.uid,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return { ok: false, cancelled: true };
    }
    if (code === 'auth/popup-blocked') {
      return {
        ok: false,
        error: 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.',
      };
    }
    return {
      ok: false,
      error: 'No se pudo iniciar sesión con Gmail. Intenta nuevamente.',
    };
  }
}

export async function signOutGoogleAccount(): Promise<void> {
  cachedAccessToken = null;
  if (!cachedAuth) return;
  try {
    const authModule = await import('firebase/auth');
    await authModule.signOut(cachedAuth);
  } catch {
    // Ignore sign-out errors on client cleanup
  }
}
