import { StreakTracker } from '../features/streak/StreakTracker';
import { useMatchday } from '../features/streak/useMatchday';

/** HW 3: the tracker itself lives in features/streak because S3T Pulse embeds it too. */
export default function Hw3StreakTracker() {
  return <StreakTracker {...useMatchday()} />;
}
