import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus, Settings, Trash2, X } from "lucide-react-native";
import { ChecklistItemRow } from "@/components/ChecklistItemRow";
import { ReclaimMascot } from "@/components/onboarding/ReclaimMascot";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, radii, spacing, typography } from "@/constants/theme";
import {
  createDevExampleSituation,
  loadSituations,
  saveSituations,
  type RecoverySituation,
} from "@/services/recoveryStorage";
import { ONBOARDING_COMPLETE_KEY } from "./index";

export default function HomeScreen() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();

  const [situations, setSituations] = useState<RecoverySituation[]>([]);
  const [filter, setFilter] = useState<"active" | "resolved">("active");
  const [quickInput, setQuickInput] = useState("");
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newStepsText, setNewStepsText] = useState("");

  useEffect(() => {
    loadSituations().then(setSituations);
  }, []);

  const persist = (next: RecoverySituation[]) => {
    setSituations(next);
    saveSituations(next);
  };

  const filtered = situations.filter((s) => s.status === filter);
  const primary = filtered[0] ?? null;
  const recent = filtered.slice(1);

  const handleQuickCreate = () => {
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    const created: RecoverySituation = {
      id: `sit-${Date.now()}`,
      title: trimmed,
      status: "active",
      updatedAt: new Date().toISOString(),
      actions: [
        { id: `act-${Date.now()}-1`, title: "Pause and take one breath.", status: "pending" },
        { id: `act-${Date.now()}-2`, title: "List what is in your control right now.", status: "pending" },
      ],
    };
    persist([created, ...situations]);
    setQuickInput("");
    setFilter("active");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const handleModalCreate = () => {
    const title = newTitle.trim();
    if (!title) return;
    const lines = newStepsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const actions =
      lines.length > 0
        ? lines.map((line, i) => ({
            id: `act-${Date.now()}-${i}`,
            title: line,
            status: "pending" as const,
          }))
        : [{ id: `act-${Date.now()}-0`, title: "Identify one immediate next step.", status: "pending" as const }];

    const created: RecoverySituation = {
      id: `sit-${Date.now()}`,
      title,
      status: "active",
      updatedAt: new Date().toISOString(),
      actions,
    };
    persist([created, ...situations]);
    setNewTitle("");
    setNewStepsText("");
    setIntakeOpen(false);
    setFilter("active");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const toggleActionComplete = (situationId: string, actionId: string) => {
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
      const allDone = actions.length > 0 && actions.every((a) => a.status === "completed");
      return {
        ...s,
        actions,
        status: allDone ? ("resolved" as const) : ("active" as const),
        updatedAt: new Date().toISOString(),
      };
    });
    persist(next);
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
  };

  const setCheckIn = (
    situationId: string,
    mood: RecoverySituation["emotionalCheckIn"]
  ) => {
    const next = situations.map((s) =>
      s.id === situationId
        ? { ...s, emotionalCheckIn: mood, updatedAt: new Date().toISOString() }
        : s
    );
    persist(next);
  };

  const deleteSituation = (situationId: string) => {
    persist(situations.filter((s) => s.id !== situationId));
  };

  const handleLoadDevExample = () => {
    const example = createDevExampleSituation();
    persist([example, ...situations]);
    setFilter("active");
    setSettingsOpen(false);
  };

  const handleReplayOnboarding = async () => {
    await AsyncStorage.removeItem(ONBOARDING_COMPLETE_KEY);
    setSettingsOpen(false);
    router.replace("/onboarding");
  };

  const enterAnim = (index: number) =>
    reducedMotion
      ? undefined
      : FadeInDown.duration(MOTION_CONFIG.dashboardEntrance.duration)
          .delay(index * MOTION_CONFIG.dashboardEntrance.stagger)
          .easing(MOTION_CONFIG.dashboardEntrance.easing);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <Animated.View entering={enterAnim(0)} style={styles.header}>
            <Text style={styles.headerTitle}>Your recovery</Text>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={styles.iconButton}
            >
              <Settings size={20} color={darkColors.textPrimary} />
            </Pressable>
          </Animated.View>

          {/* Mascot peeking ~30pt above situation input */}
          <Animated.View entering={enterAnim(1)} style={styles.inputSection}>
            <View style={styles.mascotPeek}>
              <ReclaimMascot size={60} />
            </View>
            <View style={styles.inputBox}>
              <TextInput
                value={quickInput}
                onChangeText={setQuickInput}
                onSubmitEditing={handleQuickCreate}
                placeholder="What happened today?"
                placeholderTextColor={darkColors.textSecondary}
                returnKeyType="done"
                style={styles.situationInput}
                accessibilityLabel="What happened today?"
              />
            </View>
          </Animated.View>

          {/* Filters */}
          <Animated.View entering={enterAnim(2)} style={styles.filterRow}>
            {(["active", "resolved"] as const).map((tab) => {
              const active = filter === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setFilter(tab)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                    ]}
                  >
                    {tab === "active" ? "Active" : "Resolved"}
                  </Text>
                </Pressable>
              );
            })}
          </Animated.View>

          {/* Primary Recovery Card or Empty State */}
          <Animated.View entering={enterAnim(3)}>
            {primary ? (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    {primary.isDevExample && (
                      <Text style={styles.devBadge}>DEV EXAMPLE</Text>
                    )}
                    <Text style={styles.cardTitle}>{primary.title}</Text>
                  </View>
                  <Pressable
                    onPress={() => deleteSituation(primary.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${primary.title}`}
                    style={styles.iconButton}
                  >
                    <Trash2 size={18} color={darkColors.textSecondary} />
                  </Pressable>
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

                {/* Optional emotional check-in */}
                <View style={styles.checkInRow}>
                  <Text style={styles.checkInLabel}>Check-in:</Text>
                  {(["overwhelmed", "steady", "relieved"] as const).map(
                    (mood) => {
                      const selected = primary.emotionalCheckIn === mood;
                      return (
                        <Pressable
                          key={mood}
                          onPress={() => setCheckIn(primary.id, mood)}
                          style={[
                            styles.moodChip,
                            selected && styles.moodChipSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.moodText,
                              selected && styles.moodTextSelected,
                            ]}
                          >
                            {mood}
                          </Text>
                        </Pressable>
                      );
                    }
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {filter === "active"
                    ? "No active situations"
                    : "No resolved situations yet"}
                </Text>
                <Text style={styles.emptyBody}>
                  Describe what happened above or tap + to create a step-by-step
                  recovery checklist.
                </Text>
                {filter === "active" && (
                  <Pressable
                    onPress={handleLoadDevExample}
                    style={styles.devExampleBtn}
                  >
                    <Text style={styles.devExampleText}>
                      Load dev example (Laptop crash)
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
              {recent.map((item) => {
                const done = item.actions.filter(
                  (a) => a.status === "completed"
                ).length;
                return (
                  <View key={item.id} style={styles.recentCard}>
                    <View style={styles.recentInfo}>
                      <Text style={styles.recentTitle}>{item.title}</Text>
                      <Text style={styles.recentMeta}>
                        {done}/{item.actions.length} actions · {item.status} ·{" "}
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </Animated.View>
          )}
        </ScrollView>

        {/* Floating Action Button */}
        <Pressable
          onPress={() => setIntakeOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Start a new recovery"
          style={styles.fab}
        >
          <Plus size={26} color="#FFFFFF" strokeWidth={2.5} />
        </Pressable>

        {/* Native Situation Intake Modal */}
        <Modal
          visible={intakeOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setIntakeOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Start a new recovery</Text>
                <Pressable
                  onPress={() => setIntakeOpen(false)}
                  accessibilityLabel="Close"
                  style={styles.iconButton}
                >
                  <X size={20} color={darkColors.textPrimary} />
                </Pressable>
              </View>

              <TextInput
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="What happened?"
                placeholderTextColor={darkColors.textSecondary}
                style={styles.modalInput}
              />

              <TextInput
                value={newStepsText}
                onChangeText={setNewStepsText}
                placeholder="Optional checklist steps (one per line)"
                placeholderTextColor={darkColors.textSecondary}
                multiline
                numberOfLines={4}
                style={[styles.modalInput, styles.modalTextarea]}
              />

              <Pressable
                onPress={handleModalCreate}
                style={styles.modalSubmit}
              >
                <Text style={styles.modalSubmitText}>Create checklist</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Settings Modal */}
        <Modal
          visible={settingsOpen}
          animationType="fade"
          transparent
          onRequestClose={() => setSettingsOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Settings</Text>
                <Pressable
                  onPress={() => setSettingsOpen(false)}
                  accessibilityLabel="Close settings"
                  style={styles.iconButton}
                >
                  <X size={20} color={darkColors.textPrimary} />
                </Pressable>
              </View>

              <Pressable
                onPress={handleReplayOnboarding}
                style={styles.settingsRow}
              >
                <Text style={styles.settingsText}>Replay onboarding</Text>
              </Pressable>

              <Pressable
                onPress={handleLoadDevExample}
                style={styles.settingsRow}
              >
                <Text style={styles.settingsText}>
                  Load dev example (Laptop crash)
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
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
    paddingTop: spacing.md,
    paddingBottom: 110,
    gap: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes.header,
    color: darkColors.textPrimary,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  inputSection: {
    marginTop: spacing.sm,
  },
  mascotPeek: {
    alignSelf: "flex-end",
    marginRight: spacing.md,
    marginBottom: -26,
    zIndex: 2,
  },
  inputBox: {
    backgroundColor: darkColors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: darkColors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    zIndex: 3,
  },
  situationInput: {
    fontFamily: typography.fonts.body,
    fontSize: 15,
    color: darkColors.textPrimary,
    minHeight: 44,
  },
  filterRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: darkColors.surfaceSecondary,
    minHeight: 44,
    justifyContent: "center",
  },
  filterChipActive: {
    backgroundColor: darkColors.mascotAccent,
  },
  filterText: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: 13,
    color: darkColors.textSecondary,
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  card: {
    backgroundColor: darkColors.surfaceElevated,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: darkColors.border,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 4,
  },
  devBadge: {
    fontFamily: typography.fonts.bodySemiBold,
    fontSize: 10,
    color: darkColors.highlight,
    letterSpacing: 0.8,
  },
  cardTitle: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.cardTitle,
    color: darkColors.textPrimary,
  },
  checklist: {
    gap: spacing.xs,
  },
  checkInRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: darkColors.border,
  },
  checkInLabel: {
    fontFamily: typography.fonts.body,
    fontSize: 12,
    color: darkColors.textSecondary,
    marginRight: spacing.xs,
  },
  moodChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: darkColors.surfaceSecondary,
  },
  moodChipSelected: {
    backgroundColor: darkColors.highlight,
  },
  moodText: {
    fontFamily: typography.fonts.body,
    fontSize: 12,
    color: darkColors.textSecondary,
  },
  moodTextSelected: {
    color: "#000000",
    fontFamily: typography.fonts.bodyMedium,
  },
  emptyCard: {
    backgroundColor: darkColors.surfaceSecondary,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: darkColors.border,
  },
  emptyTitle: {
    fontFamily: typography.fonts.bodySemiBold,
    fontSize: 16,
    color: darkColors.textPrimary,
  },
  emptyBody: {
    fontFamily: typography.fonts.body,
    fontSize: 13,
    color: darkColors.textSecondary,
    lineHeight: 20,
  },
  devExampleBtn: {
    marginTop: spacing.xs,
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: darkColors.surfaceElevated,
    borderWidth: 1,
    borderColor: darkColors.border,
  },
  devExampleText: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: 13,
    color: darkColors.highlight,
  },
  recentSection: {
    gap: spacing.sm,
  },
  sectionHeading: {
    fontFamily: typography.fonts.bodySemiBold,
    fontSize: 14,
    color: darkColors.textSecondary,
  },
  recentCard: {
    backgroundColor: darkColors.surfaceSecondary,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: darkColors.border,
  },
  recentInfo: {
    gap: 4,
  },
  recentTitle: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: 14,
    color: darkColors.textPrimary,
  },
  recentMeta: {
    fontFamily: typography.fonts.body,
    fontSize: 12,
    color: darkColors.textSecondary,
  },
  fab: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.lg,
    width: 58,
    height: 58,
    borderRadius: radii.pill,
    backgroundColor: darkColors.mascotAccent,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: darkColors.surfaceElevated,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
    borderTopWidth: 1,
    borderColor: darkColors.border,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontFamily: typography.fonts.heading,
    fontSize: 18,
    color: darkColors.textPrimary,
  },
  modalInput: {
    backgroundColor: darkColors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: darkColors.border,
    padding: spacing.md,
    color: darkColors.textPrimary,
    fontFamily: typography.fonts.body,
    fontSize: 14,
  },
  modalTextarea: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  modalSubmit: {
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: darkColors.mascotAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSubmitText: {
    fontFamily: typography.fonts.bodySemiBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  settingsRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: darkColors.border,
    minHeight: 44,
    justifyContent: "center",
  },
  settingsText: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: 15,
    color: darkColors.textPrimary,
  },
});
