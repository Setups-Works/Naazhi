import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";

import { Font, Palette, themedStyles } from "@/constants/theme";
import { useRuntimePrefs } from "@/lib/preferences";

const STEPS = [0, 0.25, 0.5, 0.75, 1];

/** Waiting for an answer: a breathing dot, and a light that passes over the words (the web's `.cx-think`). Still when less motion is wanted. */
export function Thinking({ text }: { text: string }) {
  const { reduceMotion } = useRuntimePrefs();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1700, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, t]);
  const letters = [...text];
  /** The light is at letter `t * (n + tail)`; each letter is brightest as it passes. */
  const glow = (i: number) => {
    if (reduceMotion) return 1;
    const at = (i + 3) / (letters.length + 6);
    const near = 3 / (letters.length + 6);
    return t.interpolate({ inputRange: [0, at - near, at, at + near, 1].map((v, k) => (k === 0 ? -1 : k === 4 ? 2 : v)), outputRange: [0.45, 0.45, 1, 0.45, 0.45] });
  };
  const breathe = reduceMotion ? 1 : t.interpolate({ inputRange: STEPS, outputRange: [1, 0.6, 1, 0.6, 1] });
  return (
    <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={text} style={styles.row}>
      <Animated.View style={[styles.dot, { transform: [{ scale: breathe }] }]} />
      <View style={styles.words}>
        {letters.map((c, i) => (
          <Animated.Text key={i} style={[styles.letter, { opacity: glow(i) }]}>
            {c === " " ? "\u00a0" : c}
          </Animated.Text>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Palette.fg },
  words: { flexDirection: "row", flexShrink: 1 },
  letter: { ...Font.sans, fontSize: 15, lineHeight: 22, color: Palette.fg },
}));
