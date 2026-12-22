import { Pressable, StyleSheet, Text, View } from "react-native";

export function DataStatus({
  error,
  updating,
  savedAt,
  onRetry,
}: {
  error: string | null;
  updating?: boolean;
  savedAt?: number | null;
  onRetry: () => void;
}) {
  if (!error && !updating) return null;
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <Text style={styles.text}>
        {error ?? "Updating…"}
        {error && savedAt ? " Showing saved content." : ""}
      </Text>
      {!!error && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try loading again"
          onPress={onRetry}
          style={styles.button}
        >
          <Text style={styles.action}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    marginVertical: 12,
    padding: 12,
    backgroundColor: "#f1f3ff",
    borderRadius: 12,
  },
  text: { color: "#454d62", fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  action: { color: "#334aff", fontWeight: "700" },
});
