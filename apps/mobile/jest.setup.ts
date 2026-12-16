jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});

// Icon fonts are a native asset concern; action labels and actual image
// components remain available to the component regression tests.
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
