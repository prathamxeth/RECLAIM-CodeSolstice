import React, { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, ExternalLink } from "lucide-react-native";
import { darkColors, radii, spacing, typography } from "@/constants/theme";
import type { RecoverySource } from "@/services/recoveryStorage";

interface DisclosureSourcesProps {
  sources?: RecoverySource[];
}

export function DisclosureSources({ sources }: DisclosureSourcesProps) {
  const [expanded, setExpanded] = useState(false);

  if (!sources || sources.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.headerRow}
      >
        <Text style={styles.headerText}>Sources ({sources.length})</Text>
        <ChevronRight
          size={16}
          color={darkColors.textSecondary}
          style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}
        />
      </Pressable>

      {expanded && (
        <View style={styles.list}>
          {sources.map((src, idx) => (
            <Pressable
              key={`${src.url}-${idx}`}
              onPress={() => Linking.openURL(src.url).catch(() => {})}
              style={styles.sourceItem}
            >
              <View style={styles.sourceMeta}>
                <Text style={styles.sourceTitle}>{src.title}</Text>
                <Text style={styles.sourcePublisher}>{src.publisher}</Text>
                {src.guidance ? (
                  <Text style={styles.sourceGuidance}>{src.guidance}</Text>
                ) : null}
              </View>
              <ExternalLink size={14} color={darkColors.textSecondary} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: darkColors.border,
    paddingTop: spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 36,
  },
  headerText: {
    fontFamily: typography.fonts.sansMedium,
    fontSize: 13,
    color: darkColors.textSecondary,
  },
  list: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  sourceItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    backgroundColor: darkColors.surfaceSecondary,
    padding: spacing.sm,
    borderRadius: radii.sm,
    gap: spacing.sm,
  },
  sourceMeta: {
    flex: 1,
    gap: 2,
  },
  sourceTitle: {
    fontFamily: typography.fonts.sansSemiBold,
    fontSize: 13,
    color: darkColors.textPrimary,
  },
  sourcePublisher: {
    fontFamily: typography.fonts.sansMedium,
    fontSize: 11,
    color: darkColors.textSubtle,
  },
  sourceGuidance: {
    fontFamily: typography.fonts.sansRegular,
    fontSize: 12,
    color: darkColors.textSecondary,
    marginTop: 2,
  },
});
