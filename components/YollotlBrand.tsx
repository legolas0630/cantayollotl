import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Canvas,
  Circle,
  Line,
  Path,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';

interface YollotlEmblemProps {
  size?: number;
}

/**
 * Geometric Mesoamerican / Wixarica Yollotl (heart-microphone) emblem
 * rendered with React Native Skia in Obsidian, Neon Mint, Electric Sky, and Marigold.
 */
export function YollotlEmblem({ size = 56 }: YollotlEmblemProps) {
  const half = size / 2;

  const { outerDiamond, innerHeart } = useMemo(() => {
    const diamond = Skia.Path.Make();
    const pad = size * 0.08;
    diamond.moveTo(half, pad);
    diamond.lineTo(size - pad, half);
    diamond.lineTo(half, size - pad);
    diamond.lineTo(pad, half);
    diamond.close();

    // Stylized geometric yollotl heart silhouette
    const heart = Skia.Path.Make();
    heart.moveTo(half, size * 0.77);
    heart.lineTo(size * 0.25, size * 0.49);
    heart.lineTo(size * 0.34, size * 0.31);
    heart.lineTo(half, size * 0.40);
    heart.lineTo(size * 0.66, size * 0.31);
    heart.lineTo(size * 0.75, size * 0.49);
    heart.close();

    return { outerDiamond: diamond, innerHeart: heart };
  }, [size, half]);

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        {/* Obsidian medallion background */}
        <Circle cx={half} cy={half} r={half - 1} color="#0f172a" />
        <Circle
          cx={half}
          cy={half}
          r={half - 1.5}
          color="#1e293b"
          style="stroke"
          strokeWidth={1.5}
        />

        {/* Wixarica outer diamond halo */}
        <Path
          path={outerDiamond}
          color="#38bdf8"
          style="stroke"
          strokeWidth={1.5}
        />

        {/* Yollotl heart base */}
        <Path path={innerHeart} color="rgba(74, 222, 128, 0.20)" />
        <Path
          path={innerHeart}
          color="#4ade80"
          style="stroke"
          strokeWidth={2}
          strokeJoin="round"
        />

        {/* Centered microphone capsule */}
        <RoundedRect
          x={half - size * 0.09}
          y={size * 0.36}
          width={size * 0.18}
          height={size * 0.25}
          r={size * 0.09}
          color="#fbbf24"
        />
        <Line
          p1={vec(half, size * 0.61)}
          p2={vec(half, size * 0.70)}
          color="#fbbf24"
          strokeWidth={2}
        />
        <Line
          p1={vec(half - size * 0.09, size * 0.70)}
          p2={vec(half + size * 0.09, size * 0.70)}
          color="#fbbf24"
          strokeWidth={2}
        />
      </Canvas>
    </View>
  );
}

/**
 * Stepped Mesoamerican / Wixarica geometric motif strip.
 */
export function WixaricaDivider() {
  return (
    <View style={styles.motifRow}>
      <View style={[styles.motifSeg, { backgroundColor: '#4ade80', flex: 2 }]} />
      <View style={[styles.diamond, { backgroundColor: '#fbbf24' }]} />
      <View style={[styles.motifSeg, { backgroundColor: '#38bdf8', flex: 3 }]} />
      <View style={[styles.diamond, { backgroundColor: '#fb7185' }]} />
      <View style={[styles.motifSeg, { backgroundColor: '#4ade80', flex: 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  motifRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  motifSeg: {
    height: 3,
    borderRadius: 2,
  },
  diamond: {
    width: 7,
    height: 7,
    transform: [{ rotate: '45deg' }],
    borderRadius: 1,
  },
});
