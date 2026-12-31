import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface GoogleSignInResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  accessToken?: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  uid?: string;
}

interface PublicAuthConfig { url: string; publishableKey: string }

let cachedAccessToken: string | null = null;
let authClient: SupabaseClient | null = null;
let authConfigPromise: Promise<PublicAuthConfig | null> | null = null;

async function getSupabaseAuthClient(): Promise<SupabaseClient | null> {
  if (authClient) return authClient;
  authConfigPromise ??= fetch('/api/auth/config', { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) return null;
      const config = await response.json() as PublicAuthConfig;
      return config.url && config.publishableKey ? config : null;
    }).catch(() => null);
  const config = await authConfigPromise;
  if (!config) {
    authConfigPromise = null;
    return null;
  }
  authClient = createClient(config.url, config.publishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: false, autoRefreshToken: false },
  });
  return authClient;
}

export function getCachedGoogleAccessToken(): string | null { return cachedAccessToken; }

export async function signInWithGoogleAccount(): Promise<GoogleSignInResult> {
  cachedAccessToken = null;
  // Open synchronously during the click before the config request can yield.
  const popup = window.open('about:blank', 'aurapuntos-google-auth', 'popup,width=520,height=680');
  if (!popup) return { ok: false, error: 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.' };

  let callbackChannel: BroadcastChannel | null = null;
  try {
    const supabase = await getSupabaseAuthClient();
    if (!supabase) return { ok: false, error: 'El acceso con Gmail no está configurado en Supabase. Intenta más tarde.' };
    const channelName = `aurapuntos-google-${crypto.randomUUID()}`;
    callbackChannel = new BroadcastChannel(channelName);
    const callbackResult: { current: { code?: string; flowId?: string; error?: string } | null } = { current: null };
    callbackChannel.onmessage = (event: MessageEvent<{ code?: string; flowId?: string; error?: string }>) => {
      callbackResult.current = event.data;
    };
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/google-callback.html?channel=${encodeURIComponent(channelName)}`, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error || !data.url) throw error ?? new Error('No se recibió la URL de Supabase.');
    popup.location.replace(data.url);

    const deadline = Date.now() + 120_000;
    let closedAt: number | null = null;
    while (Date.now() < deadline) {
      if (callbackResult.current) {
          const authResult = callbackResult.current;
          if (authResult.error) throw new Error(authResult.error);
          if (authResult.code) {
            const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(authResult.code, authResult.flowId ? { flowId: authResult.flowId } : undefined);
            if (exchangeError || !exchanged.session) throw exchangeError ?? new Error('No se recibió sesión de Supabase.');
            const user = exchanged.session.user;
            const email = user.email?.trim().toLowerCase() ?? '';
            if (!email) throw new Error('Google no devolvió un correo válido.');
            cachedAccessToken = exchanged.session.access_token;
            return {
              ok: true, accessToken: exchanged.session.access_token, email,
              displayName: user.user_metadata.full_name?.trim() || user.user_metadata.name?.trim() || email.split('@')[0] || 'Usuario',
              photoURL: typeof user.user_metadata.avatar_url === 'string' && user.user_metadata.avatar_url.startsWith('https://') ? user.user_metadata.avatar_url : undefined,
              uid: user.id,
            };
          }
      }
      if (popup.closed) {
        closedAt ??= Date.now();
        if (Date.now() - closedAt > 1500) return { ok: false, cancelled: true };
      }
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    return { ok: false, error: 'La ventana de Google tardó demasiado. Intenta nuevamente.' };
  } catch {
    return { ok: false, error: 'No se pudo iniciar sesión con Gmail. Revisa que Google esté habilitado en Supabase e intenta nuevamente.' };
  } finally {
    callbackChannel?.close();
    if (!popup.closed) popup.close();
  }
}

export async function signOutGoogleAccount(): Promise<void> {
  cachedAccessToken = null;
  try {
    const supabase = await getSupabaseAuthClient();
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // App logout still clears the token if provider cleanup is unavailable.
  }
}
