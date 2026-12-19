import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/lib/supabase';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, AUTH_GRADIENT } from '@/lib/theme';
import Svg, { Path } from 'react-native-svg';

const GOOGLE_RETURN_SCHEME = 'myapp://';

function GoogleIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

// Google returns the session in the redirect URL (hash tokens on web implicit flow).
// The client has detectSessionInUrl disabled, so pick it up here.
async function captureSessionFromRedirect(): Promise<string | null> {
  if (Platform.OS !== 'web') return null;
  const hash = window.location.hash;
  const query = new URL(window.location.href).searchParams;

  const oauthError = query.get('error_description') || query.get('error');
  if (oauthError) {
    window.history.replaceState({}, '', window.location.pathname);
    return oauthError;
  }

  const getFragment = (key: string) => {
    const match = hash.match(new RegExp(`${key}=([^&]+)`));
    return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : null;
  };

  const accessToken = getFragment('access_token');
  const refreshToken = getFragment('refresh_token');
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    window.history.replaceState({}, '', window.location.pathname);
    if (error) return error.message;
  }
  return null;
}

function extractTokens(url: string): { accessToken: string; refreshToken: string } | null {
  const get = (key: string) => {
    const match = url.match(new RegExp(`${key}=([^&]+)`));
    return match ? match[1] : null;
  };
  const accessToken = get('access_token');
  const refreshToken = get('refresh_token');
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

type Mode = 'parent' | 'child';

export default function LoginScreen() {
  const [mode, setMode] = useState<Mode>('parent');

  // Parent fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Child fields
  const [username, setUsername] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const redirectError = await captureSessionFromRedirect();
      if (redirectError) setError(redirectError);
    })();
  }, []);

  async function handleParentLogin() {
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (authError) setError(authError.message);
  }

  async function handleChildLogin() {
    const trimmed = username.trim().toLowerCase();
    if (!trimmed) {
      setError('Please enter your username.');
      return;
    }
    setLoading(true);
    setError(null);
    const { data, error: dbError } = await supabase
      .from('child_profiles')
      .select('id, display_name, first_name, child_name, login_enabled, account_locked')
      .eq('username', trimmed)
      .eq('login_enabled', true)
      .maybeSingle();

    setLoading(false);

    if (dbError || !data) {
      setError('Username not found. Please check with a parent.');
      return;
    }
    if (data.account_locked) {
      setError('This account is locked. Please ask a parent to unlock it.');
      return;
    }

    router.push({ pathname: '/(child)/pin', params: { childId: data.id } });
  }

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);

    try {
      if (Platform.OS === 'web') {
        const { error: oauthError } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin + '/(auth)/login' },
        });
        if (oauthError) {
          setError(oauthError.message);
          setLoading(false);
        }
        return;
      }

      const timeout = setTimeout(() => WebBrowser.dismissBrowser(), 60 * 1000);
      const result = await WebBrowser.openAuthSessionAsync(
        `${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(GOOGLE_RETURN_SCHEME)}`,
        GOOGLE_RETURN_SCHEME
      );
      clearTimeout(timeout);

      if (result.type !== 'success' || !result.url) {
        setLoading(false);
        return;
      }

      const tokens = extractTokens(result.url);
      if (!tokens) {
        setError('Google sign-in was cancelled or failed. Please try again.');
        setLoading(false);
        return;
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
      setLoading(false);
      if (sessionError) setError(sessionError.message);
    } catch {
      setLoading(false);
      setError('Something went wrong starting Google sign-in. Please try again.');
    }
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setEmail('');
    setPassword('');
    setUsername('');
  }

  return (
    <LinearGradient colors={AUTH_GRADIENT} style={styles.gradient}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.logoWrapper}>
            <Text style={styles.logoMark}>$</Text>
          </View>
          <Text style={styles.brand}>Savvy</Text>
          <Text style={styles.tagline}>Family Finance, Made Simple</Text>

          {/* Mode toggle */}
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, mode === 'parent' && styles.toggleBtnActive]}
              onPress={() => switchMode('parent')}
            >
              <Text style={[styles.toggleText, mode === 'parent' && styles.toggleTextActive]}>
                Parent
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, mode === 'child' && styles.toggleBtnActive]}
              onPress={() => switchMode('child')}
            >
              <Text style={[styles.toggleText, mode === 'child' && styles.toggleTextActive]}>
                I'm a Kid
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            {mode === 'parent' ? (
              <>
                <Text style={styles.title}>Welcome back</Text>

                {error && <Text style={styles.errorText}>{error}</Text>}

                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.lightMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Text style={styles.label}>Password</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={COLORS.lightMuted}
                  secureTextEntry
                />

                <TouchableOpacity
                  style={[styles.button, loading && styles.buttonDisabled]}
                  onPress={handleParentLogin}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.buttonText}>Sign In</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or</Text>
                  <View style={styles.dividerLine} />
                </View>

                <TouchableOpacity
                  style={[styles.googleButton, loading && styles.buttonDisabled]}
                  onPress={handleGoogleLogin}
                  disabled={loading}
                >
                  <GoogleIcon />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => router.push('/(auth)/register')} style={styles.linkRow}>
                  <Text style={styles.linkText}>
                    Don't have an account? <Text style={styles.link}>Sign Up</Text>
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.title}>Kid Login</Text>
                <Text style={styles.subtitle}>Enter your username to get started</Text>

                {error && <Text style={styles.errorText}>{error}</Text>}

                <Text style={styles.label}>Username</Text>
                <TextInput
                  style={styles.input}
                  value={username}
                  onChangeText={setUsername}
                  placeholder="e.g. tucker"
                  placeholderTextColor={COLORS.lightMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={handleChildLogin}
                />

                <TouchableOpacity
                  style={[styles.button, styles.buttonChild, loading && styles.buttonDisabled]}
                  onPress={handleChildLogin}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.buttonText}>Continue</Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoWrapper: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: COLORS.blue,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: COLORS.blue,
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  logoMark: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 36,
    color: COLORS.white,
  },
  brand: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 32,
    color: COLORS.white,
    letterSpacing: 1,
  },
  tagline: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 24,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
    width: '100%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 9,
  },
  toggleBtnActive: {
    backgroundColor: COLORS.blue,
  },
  toggleText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
    color: COLORS.muted,
  },
  toggleTextActive: {
    color: COLORS.white,
  },
  card: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: {
    fontFamily: 'Inter-Bold',
    fontSize: 22,
    color: COLORS.text,
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: COLORS.muted,
    marginBottom: 16,
  },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: COLORS.input,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    color: COLORS.text,
    fontFamily: 'Inter-Regular',
    fontSize: 15,
  },
  button: {
    backgroundColor: COLORS.blue,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonChild: {
    backgroundColor: COLORS.blueDark,
  },
  buttonDisabled: { opacity: 0.6 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    color: COLORS.muted,
    marginHorizontal: 12,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  googleButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: COLORS.text,
  },
  buttonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
    color: COLORS.white,
  },
  linkRow: { marginTop: 16, alignItems: 'center' },
  linkText: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: COLORS.muted,
  },
  link: {
    fontFamily: 'Inter-SemiBold',
    color: COLORS.blue,
  },
  errorText: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    color: COLORS.red,
    backgroundColor: COLORS.errorSoft,
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
});
