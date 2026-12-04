import { useCallback, useEffect, useState } from 'react';
import { Redirect, Stack, router, useFocusEffect, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { ActivityIndicator, AppState, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BloomImmersiveBrandContext, Body, Button, ErrorText, Panel, Screen } from '../../components/bloom-ui';
import { overlayRouteOptions } from '../../components/route-overlay';
import { BloomAppHeader, BloomDesktopNavigation, BloomDesktopSectionNavigation } from '../../components/app-shell';
import { trackEvent } from '../../lib/analytics';
import { useAuth } from '../../lib/auth';
import { buildSignInHref } from '../../lib/auth-return-path';
import { BillingProvider, useBilling } from '../../lib/billing-context';
import { useBloom, BloomProvider } from '../../lib/bloom-context';
import { loadOnboardingState, shouldShowOnboarding } from '../../lib/onboarding';
import { completeAccountOnboarding } from '../../lib/onboarding-sync';
import { MacCreditRecovery } from '../../components/mac-credit-recovery';
import { supabase } from '../../lib/supabase';
import { isChildRestrictedRoute } from '../../lib/route-access';
import { useLocale } from '../../lib/locale-context';
import { identifyStoreBilling } from '../../lib/store-billing';
import { useBloomTheme } from '../../lib/theme-context';
import { ModuleVisibilityProvider } from '../../lib/module-visibility';
import { isMacDesktop, macosFilter } from '../../lib/macos-blocking';
import { flushOfflineActivitiesForProfile } from '../../lib/offline-sync-service';
import { checkInCurrentDevice } from '../../lib/devices';

export default function AppLayout() {
  const { theme } = useBloomTheme();
  const { session, loading, passwordRecovery, profileId, profileLoading, profileError, childProfile, onboardingCompleted, assignedModules, refreshProfile } = useAuth();
  const pathname = usePathname();
  const { attempt, tap_id: tapId, session_id: sessionId, subscription_id: subscriptionId, provider } = useGlobalSearchParams<{
    attempt?: string; tap_id?: string; session_id?: string; subscription_id?: string; provider?: string;
  }>();
  const { width } = useWindowDimensions();
  const [onboardingCheck, setOnboardingCheck] = useState<{ profileId: string; needsOnboarding: boolean } | null>(null);
  const desktop = isMacDesktop() || (Platform.OS === 'web' && width >= 1024);
  const immersive = pathname === '/session' || pathname === '/onboarding' || ['/apps/read/session', '/apps/read/session-complete', '/apps/study/active-session', '/apps/study/session-complete', '/apps/study/learning-check'].includes(pathname) || pathname.startsWith('/apps/read/reader/');

  useEffect(() => {
    void trackEvent('app_opened', undefined, { onceKey: 'session:app_opened' });
  }, []);

  useEffect(() => {
    if (!profileId || childProfile) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (onboardingCompleted) {
        if (active) setOnboardingCheck({ profileId, needsOnboarding: false });
        return;
      }
      const state = await loadOnboardingState(profileId);
      if (!active) return;
      if (state.completed) {
        void completeAccountOnboarding(profileId).then(async () => {
          await refreshProfile();
          if (active) setOnboardingCheck({ profileId, needsOnboarding: false });
        }).catch(() => {
          // Existing local completion remains valid if the migration sync is temporarily offline.
          if (active) setOnboardingCheck({ profileId, needsOnboarding: false });
        });
      } else {
        setOnboardingCheck({
          profileId,
          needsOnboarding: shouldShowOnboarding(state, { childProfile }),
        });
      }
    });
    return () => { active = false; };
  }, [childProfile, onboardingCompleted, pathname, profileId, refreshProfile]);

  useFocusEffect(useCallback(() => {
    if (pathname === '/onboarding') void refreshProfile();
    return undefined;
  }, [pathname, refreshProfile]));

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    let running = false;
    const flush = () => {
      if (!active || running || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      running = true;
      void flushOfflineActivitiesForProfile(profileId).catch(() => undefined).finally(() => { running = false; });
    };
    flush();
    const interval = setInterval(flush, 60_000);
    const lifecycle = AppState.addEventListener('change', (state) => { if (state === 'active') flush(); });
    return () => { active = false; clearInterval(interval); lifecycle.remove(); };
  }, [profileId]);

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    let running = false;
    const checkIn = () => {
      if (!active || running || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      running = true;
      void checkInCurrentDevice(profileId).catch(() => undefined).finally(() => { running = false; });
    };
    checkIn();
    const interval = setInterval(checkIn, 5 * 60_000);
    const lifecycle = AppState.addEventListener('change', (state) => { if (state === 'active') checkIn(); });
    return () => { active = false; clearInterval(interval); lifecycle.remove(); };
  }, [profileId]);

  if (loading || (session && profileLoading)) return <Screen branded><ActivityIndicator color={theme.colors.action} /></Screen>;
  if (passwordRecovery) return <Redirect href={'/reset-password' as Href} />;
  if (!session) return <Redirect href={pathname === '/subscription' && attempt
    ? { pathname: '/sign-in', params: { checkout: attempt, tap_id: tapId } }
    : buildSignInHref(pathname, {
      attempt: typeof attempt === 'string' ? attempt : undefined,
      tap_id: typeof tapId === 'string' ? tapId : undefined,
      session_id: typeof sessionId === 'string' ? sessionId : undefined,
      subscription_id: typeof subscriptionId === 'string' ? subscriptionId : undefined,
      provider: typeof provider === 'string' ? provider : undefined,
    }) as Href} />;
  if (!profileId) return <Screen branded><Panel><ErrorText>{profileError ?? 'Profile unavailable.'}</ErrorText><Button label="Try again" onPress={() => void refreshProfile()} /><Button label="Sign out" secondary onPress={() => { void supabase?.auth.signOut({ scope: 'local' }); }} /></Panel></Screen>;
  if (isChildRestrictedRoute(pathname, childProfile, assignedModules)) return <Redirect href="/" />;
  const onboardingAllowedRoute = ['/onboarding', '/subscription', '/legal', '/focus', '/reset-password'].includes(pathname);
  if (!childProfile && onboardingCheck?.profileId === profileId && !onboardingCheck.needsOnboarding && pathname === '/onboarding') {
    return <Redirect href={'/' as Href} />;
  }
  if (!childProfile && onboardingCheck?.profileId === profileId && onboardingCheck.needsOnboarding && !onboardingAllowedRoute) {
    return <Redirect href={'/onboarding' as Href} />;
  }
  return <BloomProvider key={`${session.user.id}:${profileId}`} userId={profileId}>
    <BillingProvider>
      <StoreBillingIdentity profileId={profileId} childProfile={childProfile} />
      <MacDeepLinkListener />
      <MacBalanceSync />
      <MacCreditRecovery key={`${session.user.id}:${profileId}`} />
      <ModuleVisibilityProvider key={`pillars:${profileId}`} profileId={profileId}>
        <View style={[styles.app, { backgroundColor: theme.colors.canvas }]}>
          {!immersive && <BloomAppHeader />}
          <View style={styles.workspace}>
            {desktop && !immersive && <BloomDesktopNavigation />}
            <View style={styles.routes}>
              {profileError && <Panel><ErrorText>{profileError}</ErrorText><Button label="Refresh account status" secondary onPress={() => void refreshProfile()} /></Panel>}
              {desktop && !immersive && <BloomDesktopSectionNavigation />}
              {!immersive && pathname === '/' && <BillingNotice />}
              <View style={styles.routeStack}>
                <BloomImmersiveBrandContext.Provider value={immersive && pathname !== '/onboarding'}>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="device-detail" options={overlayRouteOptions} />
                    <Stack.Screen name="privacy" options={overlayRouteOptions} />
                    <Stack.Screen name="profile-switch" options={overlayRouteOptions} />
                  </Stack>
                </BloomImmersiveBrandContext.Provider>
              </View>
            </View>
          </View>
        </View>
      </ModuleVisibilityProvider>
    </BillingProvider>
  </BloomProvider>;
}

function StoreBillingIdentity({ profileId, childProfile }: { profileId: string; childProfile: boolean }) {
  useEffect(() => {
    if (!childProfile) void identifyStoreBilling(profileId).catch(() => undefined);
  }, [childProfile, profileId]);
  return null;
}

function BillingNotice() {
  const { childProfile } = useAuth();
  const { summary } = useBilling();
  const { locale, language } = useLocale();
  if (!summary?.metered || summary.plan) return null;
  const arabic = language === 'ar';
  return <Panel>
    {summary.can_access && summary.enforcement_at
      ? <Body>{arabic ? 'ينتهي الوصول الانتقالي في' : 'Your transition access ends'} {
        new Date(summary.enforcement_at).toLocaleDateString(locale, { dateStyle: 'long' })
      }</Body>
      : <Body>{childProfile
        ? (arabic ? 'يتولى وليّ الأمر إدارة الفوترة لهذا الحساب.' : 'Your household payer manages billing for this account.')
        : (arabic ? 'تحتاج إلى اشتراك لبدء نشاط جديد.' : 'Choose a subscription to start new activities.')}</Body>}
    {!childProfile && <Button label={arabic ? 'عرض الاشتراك' : 'View subscription'} secondary onPress={() => router.push('/subscription')} />}
  </Panel>;
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  workspace: { flex: 1, flexDirection: 'row' },
  routes: { flex: 1, minWidth: 0 },
  routeStack: { flex: 1, minWidth: 0 },
});

function MacDeepLinkListener() {
  useEffect(() => {
    if (!isMacDesktop()) return;
    let active = true;
    const navigate = (route: string | null) => {
      if (!active || !route || !route.startsWith('/focus')) return;
      router.push(route as Href);
    };
    void invoke<string | null>('take_pending_deep_link').then(navigate).catch(() => undefined);
    let unlisten: (() => void) | undefined;
    void listen<string>('bloom-deep-link', (event) => navigate(event.payload))
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);
  return null;
}

function MacBalanceSync() {
  const { creditsEnabled, creditBalance, loading, walletError, dataConfirmedAt } = useBloom();
  const roundedBalance = Math.max(0, Math.floor(creditBalance * 100) / 100);
  useEffect(() => {
    if (!isMacDesktop() || loading || walletError || dataConfirmedAt === null) return;
    void macosFilter(
      'syncDisplayBalance',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { creditsEnabled, balanceMinutes: roundedBalance },
    ).catch(() => undefined);
  }, [creditsEnabled, dataConfirmedAt, loading, roundedBalance, walletError]);
  return null;
}
