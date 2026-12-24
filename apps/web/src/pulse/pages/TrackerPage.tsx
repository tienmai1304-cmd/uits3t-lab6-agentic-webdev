import { StreakTracker } from '../../features/streak/StreakTracker';
import { usePageTitle } from '../hooks/usePageTitle';
import { useLeague } from '../state/contexts';

export default function TrackerPage() {
  usePageTitle('Man Dan FC tracker');
  return (
    <>
      <h1>Man Dan FC tracker</h1>
      <StreakTracker {...useLeague()} />
    </>
  );
}
