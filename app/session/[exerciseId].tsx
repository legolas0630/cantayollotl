import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PitchSessionView } from '../../components/PitchSessionView';

export default function DynamicExerciseSessionScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId?: string }>();
  const resolvedId = typeof exerciseId === 'string' && exerciseId.length > 0
    ? exerciseId
    : 'pitch-single-note-04';

  return <PitchSessionView exerciseId={resolvedId} />;
}
