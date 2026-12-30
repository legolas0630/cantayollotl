import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Canvas,
  Circle,
  Line,
  Path,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { midiToCentsOffset, midiToNoteName } from '../lib/music';

export type SessionPhase = 'count-in' | 'recording' | 'done' | 'paused';

export interface PitchRibbonProps {
  width: number;
  height: number;
  pitch: number | null;
  targetMidi: number;
  phase: SessionPhase;
  /** Increment to force-clear history (e.g. on restart). */
  resetKey?: number;
}

interface RibbonSample {
  midi: number | null;
  inTune: boolean;
}

const MIDI_SPAN_HALF = 8; // ±8 semitones around target note
const SAMPLE_STEP_PX = 4;

function midiToY(midi: number, height: number, minMidi: number, maxMidi: number): number {
  const clamped = Math.max(minMidi, Math.min(maxMidi, midi));
  const t = (clamped - minMidi) / (maxMidi - minMidi);
  return height - t * height;
}

export function PitchRibbon({
  width,
  height,
  pitch,
  targetMidi,
  phase,
  resetKey = 0,
}: PitchRibbonProps) {
  const safeWidth = Math.max(120, Math.floor(width));
  const safeHeight = Math.max(120, Math.floor(height));
  const maxSamples = Math.max(16, Math.floor((safeWidth - 36) / SAMPLE_STEP_PX));

  const samplesRef = useRef<RibbonSample[]>([]);

  // Clear history during count-in or explicit reset (NOT when entering recording)
  useEffect(() => {
    if (phase === 'count-in') {
      samplesRef.current = [];
    }
  }, [phase, resetKey]);

  // Append incoming pitch sample during active recording
  if (phase === 'recording') {
    const inTune =
      pitch != null ? Math.abs(midiToCentsOffset(pitch, targetMidi)) <= 50 : false;
    samplesRef.current.push({ midi: pitch, inTune });
    if (samplesRef.current.length > maxSamples) {
      samplesRef.current = samplesRef.current.slice(-maxSamples);
    }
  }

  const minMidi = targetMidi - MIDI_SPAN_HALF;
  const maxMidi = targetMidi + MIDI_SPAN_HALF;

  const targetY = midiToY(targetMidi, safeHeight, minMidi, maxMidi);
  const bandTop = midiToY(targetMidi + 0.35, safeHeight, minMidi, maxMidi);
  const bandBottom = midiToY(targetMidi - 0.35, safeHeight, minMidi, maxMidi);
  const bandHeight = Math.max(6, bandBottom - bandTop);

  const gridLines = useMemo(() => {
    const lines: Array<{ y: number; isOctave: boolean; midi: number }> = [];
    for (let m = Math.ceil(minMidi); m <= Math.floor(maxMidi); m += 2) {
      lines.push({
        midi: m,
        y: midiToY(m, safeHeight, minMidi, maxMidi),
        isOctave: m % 12 === 0,
      });
    }
    return lines;
  }, [minMidi, maxMidi, safeHeight]);

  const { ribbonPath, lastPoint, headColor } = useMemo(() => {
    const path = Skia.Path.Make();
    const list = samplesRef.current;
    let penDown = false;
    let last: { x: number; y: number } | null = null;
    let color = '#4ade80';

    for (let i = 0; i < list.length; i++) {
      const sample = list[i];
      if (!sample || sample.midi == null) {
        penDown = false;
        continue;
      }
      const x = 16 + i * SAMPLE_STEP_PX;
      const y = midiToY(sample.midi, safeHeight, minMidi, maxMidi);
      if (!penDown) {
        path.moveTo(x, y);
        penDown = true;
      } else {
        path.lineTo(x, y);
      }
      last = { x, y };
      const absCents = Math.abs(midiToCentsOffset(sample.midi, targetMidi));
      if (absCents <= 35) {
        color = '#4ade80';
      } else if (absCents <= 80) {
        color = '#fbbf24';
      } else {
        color = '#fb7185';
      }
    }

    return { ribbonPath: path, lastPoint: last, headColor: color };
  }, [pitch, targetMidi, phase, safeHeight, minMidi, maxMidi, resetKey]);

  return (
    <View style={[styles.wrap, { width: safeWidth, height: safeHeight }]}>
      <Canvas style={{ width: safeWidth, height: safeHeight }}>
        {gridLines.map((line) => (
          <Line
            key={line.midi}
            p1={vec(0, line.y)}
            p2={vec(safeWidth, line.y)}
            color={line.isOctave ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.10)'}
            strokeWidth={line.isOctave ? 1.25 : 1}
          />
        ))}

        {/* Target pitch corridor (±35 cents tolerance glow) */}
        <RoundedRect
          x={0}
          y={bandTop}
          width={safeWidth}
          height={bandHeight}
          r={4}
          color="rgba(56, 189, 248, 0.16)"
        />
        <Line
          p1={vec(0, targetY)}
          p2={vec(safeWidth, targetY)}
          color="#38bdf8"
          strokeWidth={2}
        />

        {/* Continuous sung pitch ribbon */}
        <Path
          path={ribbonPath}
          color="#4ade80"
          style="stroke"
          strokeWidth={3.5}
          strokeJoin="round"
          strokeCap="round"
        />

        {/* Current playhead indicator */}
        {lastPoint && (
          <>
            <Circle
              cx={lastPoint.x}
              cy={lastPoint.y}
              r={9}
              color="rgba(74, 222, 128, 0.22)"
            />
            <Circle cx={lastPoint.x} cy={lastPoint.y} r={5} color={headColor} />
          </>
        )}
      </Canvas>

      {/* Target note badge */}
      <View
        pointerEvents="none"
        style={[
          styles.targetBadge,
          { top: Math.max(8, Math.min(safeHeight - 28, targetY - 11)) },
        ]}
      >
        <Text style={styles.targetBadgeText}>{midiToNoteName(targetMidi)}</Text>
      </View>

      {phase === 'paused' && (
        <View style={styles.pausedOverlay}>
          <Text style={styles.pausedText}>PAUSED</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#0b1220',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
    position: 'relative',
  },
  targetBadge: {
    position: 'absolute',
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  targetBadgeText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
  },
  pausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 11, 22, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausedText: {
    color: '#fbbf24',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
