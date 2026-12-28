import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  FadeIn,
  FadeOut,
  useReducedMotion,
} from "react-native-reanimated";
import { ArrowRight } from "lucide-react-native";
import { darkColors, radii, spacing, typography } from "@/constants/theme";

const PLACEHOLDERS = [
  "What happened today?",
  "Something went wrong?",
  "What's on your mind?",
  "Where do you feel stuck?",
];

interface AnimatedInputBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: (text: string) => void;
  onFocusChange?: (focused: boolean) => void;
}

export function AnimatedInputBar({
  value,
  onChangeText,
  onSubmit,
  onFocusChange,
}: AnimatedInputBarProps) {
  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  useEffect(() => {
    if (focused || value.length > 0) return;
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % PLACEHOLDERS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [focused, value.length]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSubmit(trimmed);
  };

  return (
    <View style={[styles.container, focused && styles.containerFocused]}>
      <View style={styles.inputWrap}>
        {value.length === 0 && (
          <Animated.Text
            key={placeholderIndex}
            entering={reducedMotion ? undefined : FadeIn.duration(220)}
            exiting={reducedMotion ? undefined : FadeOut.duration(160)}
            style={styles.placeholderText}
            pointerEvents="none"
            numberOfLines={1}
          >
            {PLACEHOLDERS[placeholderIndex]}
          </Animated.Text>
        )}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocusChange?.(true);
          }}
          onBlur={() => {
            setFocused(false);
            onFocusChange?.(false);
          }}
          onSubmitEditing={handleSubmit}
          returnKeyType="send"
          style={styles.input}
          accessibilityLabel="Describe what happened today"
        />
      </View>

      <Pressable
        onPress={handleSubmit}
        disabled={value.trim().length === 0}
        accessibilityRole="button"
        accessibilityLabel="Submit situation"
        style={({ pressed }) => [
          styles.submitBtn,
          value.trim().length === 0 && styles.submitBtnDisabled,
          pressed && !reducedMotion && { transform: [{ scale: 0.92 }] },
        ]}
      >
        <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 58,
    borderRadius: 20,
    backgroundColor: darkColors.surface,
    borderWidth: 1,
    borderColor: darkColors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: 8,
    gap: spacing.sm,
  },
  containerFocused: {
    borderColor: darkColors.mascotAccent,
  },
  inputWrap: {
    flex: 1,
    justifyContent: "center",
    height: "100%",
  },
  placeholderText: {
    position: "absolute",
    fontFamily: typography.fonts.sansRegular,
    fontSize: 15,
    color: darkColors.textSecondary,
  },
  input: {
    fontFamily: typography.fonts.sansRegular,
    fontSize: 15,
    color: darkColors.textPrimary,
    height: "100%",
  },
  submitBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: darkColors.mascotAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
});
