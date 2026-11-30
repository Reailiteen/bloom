import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useBloomTheme } from '../lib/theme-context';
import { Body, Button, Eyebrow, Label, LocalizedText as Text, Panel, sharedStyles } from './bloom-ui';

const PRESET_MINUTES = [1, 5, 10, 15] as const;

type Props = {
  childProfile: boolean;
  breakEnabled: boolean;
  breakDurationMinutes: number;
  breakRemainingMillis: number;
  busy: boolean;
  onChangeBreakSettings: (enabled: boolean, durationMinutes: number) => void;
  onEndBreak: () => void;
};

export function BlockedBreakSettings(props: Props) {
  const { theme } = useBloomTheme();
  const [expanded, setExpanded] = useState(props.breakRemainingMillis > 0);
  const breakActive = props.breakRemainingMillis > 0;
  const remainingMinutes = Math.max(1, Math.ceil(props.breakRemainingMillis / 60000));

  return <>
    {breakActive && <Panel>
      <Eyebrow>Break active</Eyebrow>
      <Label>{remainingMinutes === 1 ? 'About 1 minute left in your break' : `About ${remainingMinutes} minutes left in your break`}</Label>
      <Body>Your personal Focus blocks will turn back on automatically when this break ends.</Body>
      <Button label="End break now" variant="secondary" onPress={props.onEndBreak} busy={props.busy} />
    </Panel>}

    <Panel>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Blocked screen and breaks"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={styles.disclosure}>
        <View style={sharedStyles.grow}>
          <Eyebrow>BLOCKED SCREEN</Eyebrow>
          <Label>Quick breaks</Label>
          <Body>{props.childProfile
            ? 'Managed by family'
            : props.breakEnabled
              ? `Allowed · ${props.breakDurationMinutes} ${props.breakDurationMinutes === 1 ? 'minute' : 'minutes'}`
              : 'Off · Strict Focus'}</Body>
        </View>
        <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={24} color={theme.colors.inkMuted} />
      </Pressable>

      {expanded && <View style={styles.details}>
        {props.childProfile
          ? <Body>Blocked apps show Bloom’s Focus screen with a button to return to Bloom. Quick breaks are unavailable on family-managed profiles.</Body>
          : <>
            <Body>Blocked apps show Bloom’s Focus screen with an Open Bloom button and an optional 1–15 minute break button.</Body>
            <Button
              label={props.breakEnabled ? 'Turn off quick breaks' : 'Allow quick breaks'}
              variant="secondary"
              onPress={() => props.onChangeBreakSettings(!props.breakEnabled, props.breakDurationMinutes)}
              busy={props.busy}
            />
            {props.breakEnabled && <>
              <Label>Break duration (1–15 minutes)</Label>
              <View style={styles.stepperRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease break minutes"
                  disabled={props.busy || props.breakDurationMinutes <= 1}
                  onPress={() => props.onChangeBreakSettings(true, Math.max(1, props.breakDurationMinutes - 1))}
                  style={[styles.stepperButton, { borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceSoft, opacity: props.breakDurationMinutes <= 1 ? 0.45 : 1 }]}>
                  <Text style={[styles.stepperText, { color: theme.colors.ink }]}>−</Text>
                </Pressable>
                <Text style={[styles.durationValue, { color: theme.colors.ink }]}>{props.breakDurationMinutes} min</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase break minutes"
                  disabled={props.busy || props.breakDurationMinutes >= 15}
                  onPress={() => props.onChangeBreakSettings(true, Math.min(15, props.breakDurationMinutes + 1))}
                  style={[styles.stepperButton, { borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceSoft, opacity: props.breakDurationMinutes >= 15 ? 0.45 : 1 }]}>
                  <Text style={[styles.stepperText, { color: theme.colors.ink }]}>+</Text>
                </Pressable>
              </View>
              <View style={styles.presetRow}>
                {PRESET_MINUTES.map((mins) => {
                  const selected = props.breakDurationMinutes === mins;
                  return <Pressable
                    key={mins}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    disabled={props.busy}
                    onPress={() => props.onChangeBreakSettings(true, mins)}
                    style={[styles.presetChip, {
                      borderColor: selected ? theme.colors.action : theme.colors.border,
                      backgroundColor: selected ? theme.colors.surfaceTinted : theme.colors.surface,
                    }]}>
                    <Text style={[styles.presetText, { color: selected ? theme.colors.action : theme.colors.inkMuted }]}>{mins}m</Text>
                  </Pressable>;
                })}
              </View>
            </>}
          </>}
      </View>}
    </Panel>
  </>;
}

const styles = StyleSheet.create({
  disclosure: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  details: { gap: 12, paddingTop: 12 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepperButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepperText: { fontSize: 20, fontWeight: '700' },
  durationValue: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  presetText: { fontSize: 13, fontWeight: '700' },
});
