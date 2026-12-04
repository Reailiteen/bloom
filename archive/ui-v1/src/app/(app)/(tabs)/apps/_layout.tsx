import { Stack } from 'expo-router';
import { useBloomTheme } from '../../../../lib/theme-context';

export default function PillarSectionsLayout() {
  const { theme } = useBloomTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.canvas } }} />;
}
