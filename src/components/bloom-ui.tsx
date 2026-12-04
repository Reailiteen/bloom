import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'expo-router';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text as NativeText, TextInput as NativeTextInput, View, useWindowDimensions, type TextInputProps, type TextProps } from 'react-native';
import { Image } from 'expo-image';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, spacing, typeScale, type ModuleKey } from '../theme';
import { useBloomTheme } from '../lib/theme-context';
import { moduleForPath } from '../lib/route-access';
import { isMacDesktop } from '../lib/macos-blocking';
import { translateNode, translateText, useLocale } from '../lib/locale-context';

const moduleDetails: Record<ModuleKey, { title: string; icon: ComponentProps<typeof MaterialIcons>['name'] }> = {
  exercise: { title: 'Exercise', icon: 'fitness-center' },
  study: { title: 'Study', icon: 'school' },
  read: { title: 'Read', icon: 'menu-book' },
  tasks: { title: 'Tasks', icon: 'check-box' },
};


export function BloomMark({ size = 32, monochrome = false }: { size?: number; monochrome?: boolean }) {
  const { theme } = useBloomTheme();
  return <Image
    accessible
    accessibilityLabel="Bloom"
    source={require('../../assets/images/bloom-v3-assets/bloom-logo-trimmed.png')}
    contentFit="contain"
    style={{ width: size, height: size, tintColor: monochrome ? theme.colors.ink : undefined }}
  />;
}

export function BloomWordmark({ size = 32 }: { size?: number }) {
  const { theme } = useBloomTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.space2 }}>
    <BloomMark size={size} />
    <NativeText style={{ color: theme.colors.ink, fontSize: size * 0.72, lineHeight: size * 0.9, fontWeight: '800', letterSpacing: -0.8 }}>Bloom</NativeText>
  </View>;
}

export const BloomImmersiveBrandContext = createContext(false);

export function Screen({ children, safeAreaTop = true, safeAreaBottom = false, branded = false, header }: PropsWithChildren<{
  safeAreaTop?: boolean;
  safeAreaBottom?: boolean;
  branded?: boolean;
  header?: ReactNode;
}>) {
  const { theme } = useBloomTheme();
  const desktop = useIsDesktopLayout();
  const { width } = useWindowDimensions();
  const immersiveBrand = useContext(BloomImmersiveBrandContext);
  const horizontalPadding = desktop ? 40 : width < 420 ? spacing.space4 : spacing.space6;
  const contentWidth = desktop ? 1200 : width < 650 ? 640 : 880;
  return <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    edges={{ top: safeAreaTop ? 'additive' : 'off', bottom: safeAreaBottom ? 'additive' : 'off' }}>
    {header && <View style={[styles.screenHeader, { borderBottomColor: theme.colors.border, paddingHorizontal: horizontalPadding }]}>{header}</View>}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.outer, { paddingHorizontal: horizontalPadding }, desktop && styles.desktopOuter]}>
      <View style={[styles.content, { maxWidth: contentWidth, gap: desktop ? spacing.space6 : spacing.space5 }, desktop && styles.desktopContent]}>
        {(branded || (immersiveBrand && !header)) && <BloomWordmark size={22} />}
        {children}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

export function DesktopContent({ children, maxWidth = 920 }: PropsWithChildren<{ maxWidth?: number }>) {
  const desktop = useIsDesktopLayout();
  return <View style={[{ gap: desktop ? spacing.space6 : spacing.space3 }, desktop && { width: '100%', maxWidth, alignSelf: 'center' }]}>{children}</View>;
}

export function useIsDesktopLayout() {
  const { width } = useWindowDimensions();
  return isMacDesktop() || (Platform.OS === 'web' && width >= 1024);
}

export function useIsDesktopColumns() {
  const { width } = useWindowDimensions();
  return useIsDesktopLayout() && width >= 900;
}

export function useReduceMotionPreference() {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => { if (active) setReduceMotion(enabled); })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduceMotion;
}

export function Panel({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  const shadow = theme.shadows.card;
  return <View style={[styles.panel, {
    borderColor: theme.components.card.border,
    backgroundColor: theme.components.card.background,
    shadowColor: shadow.color,
    shadowOffset: shadow.offset,
    shadowOpacity: shadow.opacity,
    shadowRadius: shadow.radius,
    elevation: shadow.elevation,
  }]}>{children}</View>;
}

export function Eyebrow({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  const { isRTL } = useLocale();
  return <LocalizedText style={[styles.eyebrow, { color: theme.colors.inkMuted, letterSpacing: isRTL ? 0 : 0.9 }]}>{children}</LocalizedText>;
}

export function Heading({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  const { isRTL } = useLocale();
  return <LocalizedText style={[styles.heading, { color: theme.colors.ink, letterSpacing: isRTL ? 0 : -0.45 }]} accessibilityRole="header">{children}</LocalizedText>;
}

export function Label({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  return <LocalizedText style={[styles.label, { color: theme.colors.ink }]}>{children}</LocalizedText>;
}

export function Body({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  return <LocalizedText style={[styles.body, { color: theme.colors.inkMuted }]}>{children}</LocalizedText>;
}

export function ErrorText({ children }: PropsWithChildren) {
  const { theme } = useBloomTheme();
  return <LocalizedText accessibilityRole="alert" style={[styles.error, { color: theme.colors.dangerText }]}>{children}</LocalizedText>;
}

export function LocalizedText({ children, style, ...props }: TextProps) {
  const { language, isRTL } = useLocale();
  return <NativeText {...props} style={[isRTL && styles.rtlText, style]}>{translateNode(children, language)}</NativeText>;
}

export function LocalizedTextInput({ placeholder, accessibilityLabel, accessibilityHint, style, ...props }: TextInputProps) {
  const { language, isRTL } = useLocale();
  return <NativeTextInput
    {...props}
    placeholder={placeholder ? translateText(placeholder, language) : undefined}
    accessibilityLabel={accessibilityLabel ? translateText(accessibilityLabel, language) : undefined}
    accessibilityHint={accessibilityHint ? translateText(accessibilityHint, language) : undefined}
    style={[style, isRTL && styles.rtlTextInput]}
  />;
}

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive';

export function Button({ label, accessibilityLabel, accessibilityHint, onPress, variant, secondary = false, disabled = false, busy = false }: {
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Kept for existing call sites; prefer `variant="secondary"` in new screens. */
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const { theme } = useBloomTheme();
  const activeModule = moduleForPath(usePathname());
  const accent = activeModule ? theme.modules[activeModule] : null;
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const resolvedVariant = variant ?? (secondary ? 'secondary' : 'primary');
  const variants = {
    primary: { backgroundColor: accent?.deep ?? theme.components.button.primaryBackground, borderColor: accent?.deep ?? theme.components.button.primaryBackground, textColor: theme.components.button.primaryText },
    secondary: { backgroundColor: theme.components.button.secondaryBackground, borderColor: theme.components.button.secondaryBorder, textColor: theme.components.button.secondaryText },
    tertiary: { backgroundColor: 'transparent', borderColor: 'transparent', textColor: accent?.deep ?? theme.components.button.tertiaryText },
    destructive: { backgroundColor: theme.components.button.destructiveBackground, borderColor: theme.components.button.destructiveBackground, textColor: theme.components.button.destructiveText },
  } satisfies Record<ButtonVariant, { backgroundColor: string; borderColor: string; textColor: string }>;
  const selected = variants[resolvedVariant];
  const localizedLabel = translateText(label);
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={translateText(accessibilityLabel ?? label)}
    accessibilityHint={accessibilityHint ? translateText(accessibilityHint) : undefined}
    accessibilityState={{ disabled: disabled || busy, busy }}
    disabled={disabled || busy}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onHoverIn={() => setHovered(true)}
    onHoverOut={() => setHovered(false)}
    onPress={onPress}
    style={({ pressed }) => [
      styles.button,
      { backgroundColor: selected.backgroundColor, borderColor: focused ? theme.components.button.focusBorder : selected.borderColor },
      resolvedVariant === 'tertiary' && styles.tertiaryButton,
      focused && styles.focused,
      hovered && !disabled && !busy && styles.hovered,
      (disabled || busy) && styles.disabled,
      pressed && !disabled && !busy && styles.pressed,
    ]}>
    {busy
      ? <ActivityIndicator color={selected.textColor} />
      : <LocalizedText style={[styles.buttonText, { color: selected.textColor }]}>{localizedLabel}</LocalizedText>}
  </Pressable>;
}

export function Field({ label, helperText, error, ...props }: TextInputProps & { label: string; helperText?: string; error?: string }) {
  const { theme } = useBloomTheme();
  const activeModule = moduleForPath(usePathname());
  const focusBorder = activeModule ? theme.modules[activeModule].deep : theme.components.field.focusBorder;
  const [focused, setFocused] = useState(false);
  const { onFocus, onBlur, ...inputProps } = props;
  return <View style={styles.field}>
    <LocalizedText style={[styles.fieldLabel, { color: theme.components.field.label }]}>{label}</LocalizedText>
    <LocalizedTextInput
      accessibilityLabel={translateText(label)}
      accessibilityHint={error || helperText ? translateText(error ?? helperText ?? '') : undefined}
      placeholderTextColor={theme.components.field.placeholder}
      selectionColor={focusBorder}
      {...inputProps}
      placeholder={inputProps.placeholder ? translateText(inputProps.placeholder) : undefined}
      onFocus={(event) => { setFocused(true); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      style={[
        styles.input,
        { color: theme.components.field.text, borderColor: error ? theme.components.field.errorBorder : focused ? focusBorder : theme.components.field.border, backgroundColor: theme.components.field.background },
        focused && styles.focusedInput,
        inputProps.style,
      ]}
    />
    {error
      ? <LocalizedText accessibilityRole="alert" style={[styles.fieldHelp, { color: theme.components.field.error }]}>{error}</LocalizedText>
      : helperText ? <LocalizedText style={[styles.fieldHelp, { color: theme.components.field.helper }]}>{helperText}</LocalizedText> : null}
  </View>;
}

export function ModuleTile({ module, subtitle, onPress, selected = false, disabled = false, dense = false }: {
  module: ModuleKey;
  subtitle: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  dense?: boolean;
}) {
  const { theme } = useBloomTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const details = moduleDetails[module];
  const moduleTheme = theme.modules[module];
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`${details.title}. ${subtitle}`}
    accessibilityState={{ selected, disabled }}
    disabled={disabled}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onHoverIn={() => setHovered(true)}
    onHoverOut={() => setHovered(false)}
    onPress={onPress}
    style={({ pressed }) => [
      styles.moduleTile,
      dense && styles.moduleTileDense,
      { backgroundColor: moduleTheme.surface, borderColor: focused ? theme.colors.focusRing : selected ? moduleTheme.deep : theme.colors.border },
      selected && styles.moduleSelected,
      focused && styles.focused,
      hovered && !disabled && styles.hovered,
      disabled && styles.moduleTileDisabled,
      pressed && !disabled && styles.pressed,
    ]}>
    <View style={[styles.moduleIcon, dense && styles.moduleIconDense, { backgroundColor: theme.colors.surface }]}>
      <MaterialIcons name={details.icon} size={dense ? 18 : 22} color={moduleTheme.deep} />
    </View>
    <LocalizedText style={[styles.moduleTitle, dense && styles.moduleTitleDense, { color: theme.colors.ink }]}>{details.title}</LocalizedText>
    <LocalizedText style={[styles.moduleSubtitle, dense && styles.moduleSubtitleDense, { color: theme.colors.inkMuted }]}>{subtitle}</LocalizedText>
  </Pressable>;
}

export function FeatureTile({ title, subtitle, icon, onPress, accentColor, backgroundColor, disabled = false }: {
  title: string;
  subtitle: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  onPress: () => void;
  accentColor?: string;
  backgroundColor?: string;
  disabled?: boolean;
}) {
  const { theme } = useBloomTheme();
  const [focused, setFocused] = useState(false);
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={translateText(`${title}. ${subtitle}`)}
    accessibilityHint={translateText(`Open ${title}.`)}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onPress={onPress}
    style={({ pressed }) => [styles.featureTile, {
      backgroundColor: backgroundColor ?? theme.colors.surface,
      borderColor: focused ? theme.colors.focusRing : theme.colors.border,
    }, focused && styles.focused, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
    <View style={styles.featureTileTop}>
      <View style={[styles.featureIcon, { backgroundColor: theme.colors.surfaceSoft }]}>
        <MaterialIcons name={icon} size={19} color={accentColor ?? theme.colors.action} />
      </View>
      <MaterialIcons name="arrow-forward" size={17} color={accentColor ?? theme.colors.action} />
    </View>
    <LocalizedText style={[styles.featureTitle, { color: theme.colors.ink }]}>{title}</LocalizedText>
    <LocalizedText style={[styles.featureSubtitle, { color: theme.colors.inkMuted }]} numberOfLines={2}>{subtitle}</LocalizedText>
  </Pressable>;
}

export function EmptyState({ title, message, actionLabel, onAction }: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useBloomTheme();
  return <View style={[styles.emptyState, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceSoft }]}>
    <LocalizedText accessibilityRole="header" style={[styles.emptyTitle, { color: theme.colors.ink }]}>{title}</LocalizedText>
    <LocalizedText style={[styles.emptyMessage, { color: theme.colors.inkMuted }]}>{message}</LocalizedText>
    {actionLabel && onAction ? <Button label={actionLabel} variant="secondary" onPress={onAction} /> : null}
  </View>;
}

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export function StatusBanner({ tone = 'info', title, message }: { tone?: BannerTone; title: string; message: string }) {
  const { theme } = useBloomTheme();
  const toneColors = {
    info: theme.colors.infoText,
    success: theme.colors.successText,
    warning: theme.colors.warningText,
    danger: theme.colors.dangerText,
  } satisfies Record<BannerTone, string>;
  const accent = toneColors[tone];
  return <View accessibilityRole="summary" style={[styles.banner, { backgroundColor: theme.colors.surfaceSoft, borderStartColor: accent, borderColor: theme.colors.border }]}>
    <LocalizedText style={[styles.bannerTitle, { color: accent }]}>{title}</LocalizedText>
    <LocalizedText style={[styles.bannerMessage, { color: theme.colors.inkMuted }]}>{message}</LocalizedText>
  </View>;
}

export function ProgressBar({ value, label, color }: { value: number; label: string; color?: string }) {
  const { theme } = useBloomTheme();
  const activeModule = moduleForPath(usePathname());
  const clamped = Math.min(100, Math.max(0, value));
  return <View
    accessible
    accessibilityRole="progressbar"
    accessibilityLabel={label}
    accessibilityValue={{ min: 0, max: 100, now: clamped }}
    style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceSoft }]}>
    <View style={[styles.progressFill, { width: `${clamped}%`, backgroundColor: color ?? (activeModule ? theme.modules[activeModule].accent : theme.colors.action) }]} />
  </View>;
}

export const sharedStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3 },
  column: { gap: spacing.space3 },
  grow: { flex: 1 },
});

const styles = StyleSheet.create({
  rtlText: { writingDirection: 'rtl', textAlign: 'right' },
  rtlTextInput: { writingDirection: 'rtl', textAlign: 'right' },
  safe: { flex: 1 },
  screenHeader: { paddingHorizontal: spacing.space5, paddingVertical: spacing.space3, borderBottomWidth: StyleSheet.hairlineWidth },
  outer: { flexGrow: 1, alignItems: 'center', paddingHorizontal: spacing.space4, paddingTop: spacing.space5, paddingBottom: spacing.space10 },
  desktopOuter: { paddingHorizontal: 40, paddingTop: 32, paddingBottom: 48 },
  content: { width: '100%', maxWidth: 880, gap: spacing.space5 },
  desktopContent: { maxWidth: 1200, gap: spacing.space6 },
  panel: { borderRadius: radii.card, borderWidth: 1, padding: spacing.space5, gap: spacing.space4 },
  eyebrow: { fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight, fontWeight: '700', textTransform: 'uppercase', writingDirection: 'auto' },
  heading: { fontSize: typeScale.page.fontSize, lineHeight: typeScale.page.lineHeight, fontWeight: '700', writingDirection: 'auto' },
  label: { fontSize: 16, lineHeight: 23, fontWeight: '700', writingDirection: 'auto' },
  body: { fontSize: typeScale.body.fontSize, lineHeight: typeScale.body.lineHeight, writingDirection: 'auto' },
  error: { fontSize: typeScale.supporting.fontSize, lineHeight: typeScale.supporting.lineHeight, writingDirection: 'auto' },
  button: { minHeight: 50, borderRadius: radii.input, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.space4 },
  tertiaryButton: { borderWidth: 0 },
  focused: { borderWidth: 2 },
  hovered: { opacity: 0.94 },
  disabled: { opacity: 0.48 },
  pressed: { opacity: 0.82 },
  buttonText: { fontSize: 16, lineHeight: 22, fontWeight: '700', textAlign: 'center', writingDirection: 'auto' },
  focusedInput: { borderWidth: 2 },
  field: { gap: spacing.space2 },
  fieldLabel: { fontSize: typeScale.supporting.fontSize, lineHeight: typeScale.supporting.lineHeight, fontWeight: '700', writingDirection: 'auto' },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radii.input, paddingHorizontal: spacing.space4, fontSize: 16, writingDirection: 'auto' },
  fieldHelp: { fontSize: typeScale.supporting.fontSize, lineHeight: typeScale.supporting.lineHeight, writingDirection: 'auto' },
  moduleTile: { minHeight: 156, borderWidth: 1, borderRadius: radii.card, padding: spacing.space4, gap: spacing.space2 },
  moduleTileDense: { minHeight: 108, padding: spacing.space3, gap: 4 },
  moduleTileDisabled: { opacity: 0.82 },
  moduleSelected: { borderWidth: 2 },
  moduleIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, marginBottom: spacing.space1 },
  moduleIconDense: { width: 30, height: 30, borderRadius: 10, marginBottom: 0 },
  moduleTitle: { fontSize: 17, lineHeight: 22, fontWeight: '800', writingDirection: 'auto' },
  moduleTitleDense: { fontSize: 15, lineHeight: 20 },
  moduleSubtitle: { fontSize: 13, lineHeight: 18, writingDirection: 'auto' },
  moduleSubtitleDense: { fontSize: 11, lineHeight: 15 },
  featureTile: { flexGrow: 1, minHeight: 140, borderWidth: 1, borderRadius: radii.card, padding: spacing.space4, gap: spacing.space2 },
  featureTileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  featureIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 15, lineHeight: 20, fontWeight: '800', writingDirection: 'auto' },
  featureSubtitle: { fontSize: 12, lineHeight: 17, writingDirection: 'auto' },
  emptyState: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radii.card, padding: spacing.space5, gap: spacing.space2, alignItems: 'flex-start' },
  emptyTitle: { fontSize: 17, lineHeight: 23, fontWeight: '700', writingDirection: 'auto' },
  emptyMessage: { fontSize: typeScale.body.fontSize, lineHeight: typeScale.body.lineHeight, writingDirection: 'auto' },
  banner: { borderWidth: 1, borderStartWidth: 4, borderRadius: radii.input, padding: spacing.space4, gap: spacing.space1 },
  bannerTitle: { fontSize: 14, lineHeight: 20, fontWeight: '700', writingDirection: 'auto' },
  bannerMessage: { fontSize: 13, lineHeight: 19, writingDirection: 'auto' },
  progressTrack: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radii.pill },
});
