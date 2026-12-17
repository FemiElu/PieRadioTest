import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

interface InterestChipsProps {
  chips: string[];
  selectedCategory: string;
  onSelect: (chip: string) => void;
  onManage?: () => void;
}

export function InterestChips({
  chips,
  selectedCategory,
  onSelect,
}: InterestChipsProps) {
  return (
    <View style={styles.container}>
      <FlatList
        data={chips}
        keyExtractor={(item) => item}
        horizontal
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => {
          const selected = selectedCategory === item;
          return (
            <Pressable
              onPress={() => onSelect(item)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.chip,
                selected && styles.selected,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={[styles.label, selected && styles.selectedLabel]}>
                {item === "all" ? "All news" : item}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7ed",
    paddingBottom: 16,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 11,
    marginRight: 8,
    borderRadius: 10,
    backgroundColor: "#f4f5f8",
    alignItems: "center",
    justifyContent: "center",
  },
  selected: { backgroundColor: "#334aff" },
  label: { color: "#40495c", fontSize: 13, lineHeight: 20, fontWeight: "600" },
  selectedLabel: { color: "#fff" },
});
