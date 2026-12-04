import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useIsFocused, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { translateText, useLocale } from '../lib/locale-context';
import { useBloomTheme } from '../lib/theme-context';
import { returnToPrevious } from '../lib/app-navigation';
import { Heading, useIsDesktopLayout, useReduceMotionPreference } from './bloom-ui';

export const overlayRouteOptions = { presentation: 'transparentModal', animation: 'none' } as const;

export function RouteOverlay({ children, title, fallback, sidePanel = false, busy = false }: PropsWithChildren<{
  title: string;
  fallback: Href;
  sidePanel?: boolean;
  busy?: boolean;
}>) {
  const focused = useIsFocused();
  return <BloomOverlay title={title} visible={focused} onClose={() => returnToPrevious(fallback)}
    sidePanel={sidePanel} busy={busy}>{children}</BloomOverlay>;
}

export function BloomOverlay({ children, title, visible, onClose, sidePanel = false, busy = false }: PropsWithChildren<{
  title: string;
  visible: boolean;
  onClose: () => void;
  sidePanel?: boolean;
  busy?: boolean;
}>) {
  const { theme } = useBloomTheme();
  const { language } = useLocale();
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktopLayout();
  const reduceMotion = useReduceMotionPreference();
  const panel = desktop && sidePanel;
  const close = () => { if (!busy) onClose(); };

  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'}
    statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.backdrop, desktop && (panel ? styles.panelBackdrop : styles.dialogBackdrop), { backgroundColor: theme.colors.overlay },
        { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        desktop && { paddingBottom: insets.bottom }]}>
      <Pressable accessible={false} tabIndex={-1} style={StyleSheet.absoluteFill} onPress={close} disabled={busy} />
      <View accessibilityViewIsModal style={[styles.surface, desktop && (panel ? styles.panel : styles.dialog),
        { backgroundColor: theme.colors.canvas }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <View style={styles.title}><Heading>{title}</Heading></View>
          <Pressable accessibilityRole="button" accessibilityLabel={translateText('Close', language)}
            accessibilityState={{ disabled: busy }} disabled={busy} onPress={close}
            style={({ pressed }) => [styles.close, { backgroundColor: theme.colors.surfaceSoft }, pressed && styles.pressed]}>
            <MaterialIcons name="close" color={theme.colors.ink} size={24} />
          </Pressable>
        </View>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: 20 + (desktop ? 0 : insets.bottom) }]}>
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  dialogBackdrop: { alignItems: 'center', justifyContent: 'center' },
  panelBackdrop: { alignItems: 'flex-end', justifyContent: 'flex-start' },
  surface: { maxHeight: '92%', borderTopStartRadius: 24, borderTopEndRadius: 24, overflow: 'hidden' },
  dialog: { width: '92%', maxWidth: 520, borderRadius: 24 },
  panel: { width: '100%', maxWidth: 520, height: '100%', maxHeight: '100%', borderRadius: 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { flex: 1, minWidth: 0 },
  close: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.7 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 16, padding: 20 },
});
