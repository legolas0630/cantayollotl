import { Canvas, Skia, Path, Paint, useValue, runTiming, useDerivedValue } from '@shopify/react-native-skia';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function freqToY(freq: number, height: number, minFreq: number, maxFreq: number): number {
  const logMin = Math.log(minFreq);
  const logMax = Math.log(maxFreq);
  const logF = Math.log(freq);
  const t = (logF - logMin) / (logMax - logMin);
  return height * (1 - t);
}

type Props = {
  width: number;
  height: number;
  pitch: number | null;
  targetMidi: number;
  phase: 'count-in' | 'recording' | 'done';
};

export function PitchRibbon({ width, height, pitch, targetMidi, phase }: Props) {
  const pathRef = useRef<Skia.Path | null>(null);
  const paintRef = useRef<Skia.Paint | null>(null);

  useEffect(() => {
    const path = Skia.Path.Make();
    pathRef.current = path;
    const paint = Skia.Paint();
    paint.setColor(Skia.Color('#4ade80'));
    paint.setStyle(Skia.PaintStyle.Stroke);
    paint.setStrokeWidth(3);
    paint.setAntiAlias(true);
    paintRef.current = paint;
  }, []);

  const gridPaintRef = useRef<Skia.Paint | null>(null);
  useEffect(() => {
    const paint = Skia.Paint();
    paint.setColor(Skia.Color('#1e293b'));
    paint.setStyle(Skia.PaintStyle.Stroke);
    paint.setStrokeWidth(1);
    paint.setAntiAlias(true);
    gridPaintRef.current = paint;
  }, []);

  const minFreq = midiToFreq(48);
  const maxFreq = midiToFreq(84);
  const targetFreq = midiToFreq(targetMidi);
  const targetY = freqToY(targetFreq, height, minFreq, maxFreq);

  const points = useRef<Array<{ x: number; y: number }>>([]);
  const maxPoints = Math.ceil(width / 4);

  useEffect(() => {
    if (phase !== 'recording' || pitch == null) return;
    const y = freqToY(midiToFreq(pitch), height, minFreq, maxFreq);
    const x = points.current.length > 0 ? points.current[points.current.length - 1].x + 4 : 0;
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
    <View style={styles.wrap}>
      <Canvas style={styles.canvas} width={width} height={height}>
        {(() => {
          const lines: JSX.Element[] = [];
          for (let midi = 48; midi <= 84; midi += 12) {
            const fy = freqToY(midiToFreq(midi), height, minFreq, maxFreq);
            lines.push(
              <Path
                path={Skia.Path.Make()
                  .moveTo(0, fy)
                  .lineTo(width, fy)}
                color="#1e293b"
                strokeWidth={1}
                style="stroke"
              />
            );
            lines.push(
              <Path
                path={Skia.Path.Make()
                  .moveTo(0, fy)
                  .lineTo(width, fy)}
                color="#334155"
                strokeWidth={1}
                style="stroke"
              />
            );
          }
          const targetLine = Skia.Path.Make().moveTo(0, targetY).lineTo(width, targetY);
          lines.push(<Path path={targetLine} color="#38bdf8" strokeWidth={2} style="stroke" />);
          if (points.current.length > 1) {
            const p = Skia.Path.Make();
            p.moveTo(points.current[0].x, points.current[0].y);
            for (let i = 1; i < points.current.length; i++) {
              p.lineTo(points.current[i].x, points.current[i].y);
            }
            lines.push(<Path path={p} color="#4ade80" strokeWidth={3} style="stroke" />);
          }
          return lines;
        })()}
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', alignItems: 'center' },
  canvas: { backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b' },
});
