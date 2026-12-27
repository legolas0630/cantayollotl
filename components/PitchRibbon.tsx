import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';

interface Props {
  width: number;
  height: number;
  pitch: number | null;
  targetMidi: number;
  phase: 'count-in' | 'recording' | 'done' | 'paused';
}

function midiToFreq(midi: number) { return 440 * Math.pow(2, (midi - 69) / 12); }
function freqToY(freq: number, height: number, minFreq: number, maxFreq: number) {
  const logMin = Math.log(minFreq);
  const logMax = Math.log(maxFreq);
  const t = (Math.log(freq) - logMin) / (logMax - logMin);
  return height - t * height;
}

export function PitchRibbon({ width, height, pitch, targetMidi, phase }: Props) {
  const minFreq = midiToFreq(48);
  const maxFreq = midiToFreq(84);
  const targetY = freqToY(midiToFreq(targetMidi), height, minFreq, maxFreq);
  const points = useRef<Array<{ x: number; y: number }>>([]);
  const maxPoints = Math.ceil(width / 4);

  useEffect(() => {
    if (phase !== 'recording' || pitch == null) return;
    const y = freqToY(midiToFreq(pitch), height, minFreq, maxFreq);
    const x = points.current.length > 0 ? points.current[points.current.length - 1]!.x + 4 : 0;
    points.current.push({ x, y });
    if (points.current.length > maxPoints) {
      points.current = points.current.slice(-maxPoints);
      points.current = points.current.map((p, i) => ({ x: i * 4, y: p.y }));
    }
  }, [pitch, phase, height, minFreq, maxFreq]);

  useEffect(() => {
    if (phase !== 'count-in') {
      points.current = [];
    }
  }, [phase]);

  return (
    <View style={[styles.wrap, { width, height }]}>
      <View style={[styles.targetLine, { top: targetY, width }]} />
      {points.current.map((p, i) => (
        <View key={i} style={[styles.dot, { left: p.x, top: p.y }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#0b1220', borderRadius: 12, overflow: 'hidden', position: 'relative' },
  targetLine: { position: 'absolute', height: 2, backgroundColor: '#38bdf8' },
  dot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: '#4ade80' },
});
