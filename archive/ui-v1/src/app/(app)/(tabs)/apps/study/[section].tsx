import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../../../lib/auth';
import { GrowthModuleScreen } from '../../../../../components/growth-module-screen';

export default function StudySectionRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { profileId } = useAuth();
  return <GrowthModuleScreen key={profileId} moduleId="study" sectionId={section} />;
}
