import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";

export function NewsStatusBar() {
  const focused = useIsFocused();
  return focused ? <StatusBar style="dark" /> : null;
}
