import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Component, useEffect, useRef, type ErrorInfo, type ReactNode } from 'react';
import { PostHogProvider } from 'posthog-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Body, Button, Heading, Panel, Screen } from '../components/bloom-ui';
import { AuthProvider } from '../lib/auth';
import { LocaleProvider } from '../lib/locale-context';
import { captureException, initSentry } from '../lib/sentry';
import { ThemeProvider, useBloomTheme } from '../lib/theme-context';
import { posthog } from '../config/posthog';

class BloomErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const componentStack = info.componentStack?.slice(0, 300);

    captureException(error, { componentStack });
    posthog?.captureException(error, { component_stack: componentStack ?? null });
  }

  render() {
    if (this.state.hasError) {
      return <Screen branded>
        <Panel>
          <Heading>Something went wrong</Heading>
          <Body>Bloom encountered an unexpected error. Your saved progress is safe.</Body>
          <Button label="Try again" onPress={() => this.setState({ hasError: false })} />
        </Panel>
      </Screen>;
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  const pathname = usePathname();
  const previousPathname = useRef<string | undefined>(undefined);

  useEffect(() => {
    initSentry();
  }, []);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      posthog?.screen(pathname, { previous_screen: previousPathname.current ?? null });
      previousPathname.current = pathname;
    }
  }, [pathname]);

  const appTree = <LocaleProvider><ThemeProvider initialMode="light"><SafeAreaProvider><BloomErrorBoundary><AuthProvider><RootNavigator /></AuthProvider></BloomErrorBoundary></SafeAreaProvider></ThemeProvider></LocaleProvider>;

  return posthog ? <PostHogProvider client={posthog}>{appTree}</PostHogProvider> : appTree;
}

function RootNavigator() {
  const { mode, theme } = useBloomTheme();
  return <>
    <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />
  </>;
}
