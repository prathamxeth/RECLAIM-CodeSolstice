import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronRight, Clock, Plus, Settings } from "lucide-react-native";
import { ChecklistItemRow } from "@/components/ChecklistItemRow";
import { AnimatedInputBar } from "@/components/dashboard/AnimatedInputBar";
import { CircularProgressRing } from "@/components/dashboard/CircularProgressRing";
import { DisclosureSources } from "@/components/dashboard/DisclosureSources";
import { SegmentedControl } from "@/components/dashboard/SegmentedControl";
import { ToastBanner } from "@/components/dashboard/ToastBanner";
import { ReclaimMascot } from "@/components/onboarding/ReclaimMascot";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, radii, spacing, typography } from "@/constants/theme";
import {
  createDevExampleSituation,
  loadSituations,
  saveSituations,
  type RecoverySituation,
} from "@/services/recoveryStorage";

const FILTER_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "resolved", label: "Resolved" },
] as const;

export default function HomeScreen() {
  const reducedMotion = useReducedMotion();

  const [situations, setSituations] = useState<RecoverySituation[]>([]);
  const [filter, setFilter] = useState<"active" | "resolved">("active");
  const [inputText, setInputText] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    undoAction?: () => void;
  } | null>(null);

  useEffect(() => {
    loadSituations().then(setSituations);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const persist = (next: RecoverySituation[]) => {
    setSituations(next);
    saveSituations(next);
  };

  const filtered = situations.filter((s) => s.status === filter);
  const primary = filtered[0] ?? null;
  const recent = filtered.slice(1);

  const handleSubmitSituation = (text: string) => {
    const created: RecoverySituation = {
      id: `sit-${Date.now()}`,
      title: text,
      status: "active",
      updatedAt: new Date().toISOString(),
      actions: [
        {
          id: `act-${Date.now()}-1`,
          title: "Identify one immediate next step",
          status: "pending",
        },
      ],
    };
    persist([created, ...situations]);
    setInputText("");
    setFilter("active");
    setToast({ message: "Situation added" });
  };

  const toggleActionComplete = (situationId: string, actionId: string) => {
    const previous = situations;
    const next = situations.map((s) => {
      if (s.id !== situationId) return s;
      const actions = s.actions.map((a) =>
        a.id === actionId
          ? {
              ...a,
              status:
                a.status === "completed"
                  ? ("pending" as const)
                  : ("completed" as const),
            }
          : a
      );
      const allDone =
        actions.length > 0 && actions.every((a) => a.status === "completed");
      return {
        ...s,
        actions,
        status: allDone ? ("resolved" as const) : ("active" as const),
        updatedAt: new Date().toISOString(),
      };
    });
    persist(next);
    setToast({
      message: "Action updated",
      undoAction: () => persist(previous),
    });
  };

  const toggleActionBlocked = (situationId: string, actionId: string) => {
    const next = situations.map((s) => {
      if (s.id !== situationId) return s;
      return {
        ...s,
        actions: s.actions.map((a) =>
          a.id === actionId
            ? {
                ...a,
                status:
                  a.status === "blocked"
                    ? ("pending" as const)
                    : ("blocked" as const),
              }
            : a
        ),
        updatedAt: new Date().toISOString(),
      };
    });
    persist(next);
    setToast({ message: "Action status updated" });
  };

  const handleSituationLongPress = (situation: RecoverySituation) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert(situation.title, "Choose an action", [
      {
        text:
          situation.status === "active" ? "Mark resolved" : "Reopen situation",
        onPress: () => {
          const next = situations.map((s) =>
            s.id === situation.id
              ? {
                  ...s,
                  status:
                    s.status === "active"
                      ? ("resolved" as const)
                      : ("active" as const),
                  updatedAt: new Date().toISOString(),
                }
              : s
          );
          persist(next);
        },
      },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          persist(situations.filter((s) => s.id !== situation.id)),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleLoadDevExample = () => {
    const example = createDevExampleSituation();
    persist([example, ...situations]);
    setFilter("active");
    setToast({ message: "Dev example loaded" });
  };

  const enterAnim = (index: number) =>
    reducedMotion
      ? undefined
      : FadeInDown.duration(MOTION_CONFIG.dashboardEntrance.duration)
          .delay(index * MOTION_CONFIG.dashboardEntrance.stagger)
          .easing(MOTION_CONFIG.dashboardEntrance.easing);

  const completedCount = primary
    ? primary.actions.filter((a) => a.status === "completed").length
    : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Editorial Two-Line Header */}
          <Animated.View entering={enterAnim(0)} style={styles.header}>
            <View style={styles.titleBlock}>
              <Text style={styles.titleYour}>Your</Text>
              <Text style={styles.titleRecovery}>recovery</Text>
            </View>
            <Pressable
              onPress={() =>
                setToast({ message: "Settings will open in the next phase" })
              }
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={styles.settingsBtn}
            >
              <Settings size={20} color={darkColors.textPrimary} />
            </Pressable>
          </Animated.View>

          {/* Mascot peeking behind AnimatedInputBar */}
          <Animated.View entering={enterAnim(1)} style={styles.inputSection}>
            <View style={styles.mascotPeek} pointerEvents="none">
              <ReclaimMascot size={62} />
            </View>
            <AnimatedInputBar
              value={inputText}
              onChangeText={setInputText}
              onSubmit={handleSubmitSituation}
            />
          </Animated.View>

          {/* Active / Resolved Segmented Control */}
          <Animated.View entering={enterAnim(2)}>
            <SegmentedControl
              options={FILTER_OPTIONS}
              selected={filter}
              onSelect={setFilter}
            />
          </Animated.View>

          {/* Dominant Recovery Card or Empty State */}
          <Animated.View entering={enterAnim(3)}>
            {primary ? (
              <Pressable
                onLongPress={() => handleSituationLongPress(primary)}
                style={styles.card}
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.cardTitleBlock}>
                    {primary.isDevExample && (
                      <Text style={styles.devBadge}>DEV FIXTURE</Text>
                    )}
                    <Text style={styles.cardTitle}>{primary.title}</Text>
                    {primary.subtitle ? (
                      <Text style={styles.cardSubtitle}>
                        {primary.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  <CircularProgressRing
                    completed={completedCount}
                    total={primary.actions.length}
                  />
                </View>

                <View style={styles.checklist}>
                  {primary.actions.map((action) => (
                    <ChecklistItemRow
                      key={action.id}
                      action={action}
                      onToggleComplete={(id) =>
                        toggleActionComplete(primary.id, id)
                      }
                      onToggleBlocked={(id) =>
                        toggleActionBlocked(primary.id, id)
                      }
                    />
                  ))}
                </View>

                <DisclosureSources sources={primary.sources} />
              </Pressable>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {filter === "active"
                    ? "No active recovery"
                    : "No resolved situations yet"}
                </Text>
                <Text style={styles.emptyBody}>
                  Describe what happened above to start a calm, step-by-step
                  recovery plan.
                </Text>
                {filter === "active" && (
                  <Pressable
                    onPress={handleLoadDevExample}
                    style={styles.devFixtureBtn}
                  >
                    <Text style={styles.devFixtureText}>
                      Load laptop-crash dev fixture
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </Animated.View>

          {/* Recent Situations */}
          {recent.length > 0 && (
            <Animated.View entering={enterAnim(4)} style={styles.recentSection}>
              <Text style={styles.sectionHeading}>Recent situations</Text>
              {recent.map((item) => (
                <Pressable
                  key={item.id}
                  onLongPress={() => handleSituationLongPress(item)}
                  style={({ pressed }) => [
                    styles.recentRow,
                    pressed && styles.recentRowPressed,
                  ]}
                >
                  <View style={styles.recentIcon}>
                    <Clock size={16} color={darkColors.textSecondary} />
                  </View>
                  <View style={styles.recentMeta}>
                    <Text style={styles.recentTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.recentDate}>
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={darkColors.textSubtle} />
                </Pressable>
              ))}
            </Animated.View>
          )}
        </ScrollView>

        <ToastBanner
          message={toast?.message ?? null}
          actionLabel={toast?.undoAction ? "Undo" : undefined}
          onAction={toast?.undoAction}
        />

        {/* Floating Action Button */}
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {}
            );
            setToast({
              message: "Situation intake screen connects in the next phase",
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Start a new recovery"
          style={styles.fab}
        >
          <Plus size={26} color="#FFFFFF" strokeWidth={2.5} />
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: darkColors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 112,
    gap: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  titleBlock: {
    gap: 0,
  },
  titleYour: {
    fontFamily: typography.fonts.sansExtraBold,
    fontSize: typography.sizes.headerYour,
    color: darkColors.textPrimary,
    letterSpacing: -0.8,
    lineHeight: 42,
  },
  titleRecovery: {
    fontFamily: typography.fonts.serifItalic,
    fontSize: typography.sizes.headerRecovery,
    color: darkColors.textPrimary,
    lineHeight: 50,
    marginTop: -6,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  inputSection: {
    marginTop: -6,
  },
  mascotPeek: {
    alignSelf: "flex-end",
    marginRight: spacing.md,
    marginBottom: -28,
    zIndex: 1,
  },
  card: {
    backgroundColor: darkColors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: darkColors.border,
    gap: spacing.md,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  cardTitleBlock: {
    flex: 1,
    gap: 2,
  },
  devBadge: {
    fontFamily: typography.fonts.sansSemiBold,
    fontSize: 10,
    color: darkColors.highlight,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  cardTitle: {
    fontFamily: typography.fonts.sansBold,
    fontSize: typography.sizes.situationTitle,
    color: darkColors.textPrimary,
  },
  cardSubtitle: {
    fontFamily: typography.fonts.sansRegular,
    fontSize: typography.sizes.description,
    color: darkColors.textSecondary,
  },
  checklist: {
    gap: spacing.xs,
  },
  emptyCard: {
    backgroundColor: darkColors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: darkColors.border,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontFamily: typography.fonts.sansBold,
    fontSize: 18,
    color: darkColors.textPrimary,
  },
  emptyBody: {
    fontFamily: typography.fonts.sansRegular,
    fontSize: 14,
    color: darkColors.textSecondary,
    lineHeight: 20,
  },
  devFixtureBtn: {
    marginTop: spacing.xs,
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: darkColors.surfaceSecondary,
    borderWidth: 1,
    borderColor: darkColors.border,
  },
  devFixtureText: {
    fontFamily: typography.fonts.sansMedium,
    fontSize: 13,
    color: darkColors.highlight,
  },
  recentSection: {
    gap: spacing.xs,
  },
  sectionHeading: {
    fontFamily: typography.fonts.sansBold,
    fontSize: typography.sizes.sectionHeading,
    color: darkColors.textPrimary,
    marginBottom: spacing.xs,
  },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: darkColors.border,
    gap: spacing.md,
    minHeight: 52,
  },
  recentRowPressed: {
    opacity: 0.7,
  },
  recentIcon: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: darkColors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  recentMeta: {
    flex: 1,
    gap: 2,
  },
  recentTitle: {
    fontFamily: typography.fonts.sansMedium,
    fontSize: 15,
    color: darkColors.textPrimary,
  },
  recentDate: {
    fontFamily: typography.fonts.sansRegular,
    fontSize: 12,
    color: darkColors.textSubtle,
  },
  fab: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.lg,
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: darkColors.mascotAccent,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
});
