import { Ionicons } from "@expo/vector-icons";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useEffect, useRef, useState } from "react";

type Props = {
  title: string;
  isBookmarked: boolean;
  onShare: () => void | Promise<void>;
  onSave: () => void | Promise<void>;
  compact?: boolean;
  saving?: boolean;
};

export function NewsActions({
  title,
  isBookmarked,
  onShare,
  onSave,
  compact = false,
  saving = false,
}: Props) {
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  const pendingSave = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const isSaving = saving || pending;
  async function save() {
    if (saving || pendingSave.current) return;
    pendingSave.current = true;
    setPending(true);
    try {
      await onSave();
    } catch {
      if (mounted.current)
        Alert.alert("Unable to save", "Please try saving this article again.");
    } finally {
      pendingSave.current = false;
      if (mounted.current) setPending(false);
    }
  }
  async function share() {
    try {
      await onShare();
    } catch {
      Alert.alert("Unable to share", "Please try sharing this article again.");
    }
  }
  return (
    <View style={[styles.actions, !compact && styles.expanded]}>
      <Pressable
        onPress={share}
        accessibilityRole="button"
        accessibilityLabel={`Share article ${title}`}
        style={({ pressed }) => [
          styles.button,
          !compact && styles.labelButton,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons
          name="share-outline"
          size={19}
          color="#334aff"
          accessible={false}
        />
        {!compact && <Text style={styles.label}>Share</Text>}
      </Pressable>
      <Pressable
        onPress={save}
        disabled={isSaving}
        accessibilityRole="button"
        accessibilityLabel={`${isBookmarked ? "Unsave" : "Save"} article ${title}`}
        accessibilityState={{
          selected: isBookmarked,
          disabled: isSaving,
          busy: isSaving,
        }}
        style={({ pressed }) => [
          styles.button,
          !compact && styles.labelButton,
          pressed && styles.pressed,
          isSaving && styles.disabled,
        ]}
      >
        <Ionicons
          name={isBookmarked ? "bookmark" : "bookmark-outline"}
          size={19}
          color="#334aff"
          accessible={false}
        />
        {!compact && (
          <Text style={styles.label}>
            {isSaving ? "Saving…" : isBookmarked ? "Saved" : "Save"}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  expanded: { gap: 10 },
  button: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    borderRadius: 10,
  },
  labelButton: {
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#e2e7ff",
    gap: 7,
  },
  label: { fontSize: 14, fontWeight: "600", color: "#334aff" },
  pressed: { backgroundColor: "#eef0ff" },
  disabled: { opacity: 0.6 },
});
