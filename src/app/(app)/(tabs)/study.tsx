import { useAuth } from '../../../lib/auth';
import { PillarHomeScreen } from '../../../components/pillar-home-screen';

export default function StudyRoute() {
  const { profileId } = useAuth();
  return <PillarHomeScreen key={profileId} moduleId="study" />;
}
