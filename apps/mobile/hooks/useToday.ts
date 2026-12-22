import { useEffect, useState } from "react";
import { AppState } from "react-native";

export function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const update = () =>
      setToday((previous) => {
        const next = new Date();
        return previous.toDateString() === next.toDateString()
          ? previous
          : next;
      });
    const timer = setInterval(update, 60_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return today;
}
