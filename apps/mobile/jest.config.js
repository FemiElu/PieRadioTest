const { dirname } = require("node:path");

module.exports = {
  preset: "react-native",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  moduleDirectories: [
    "node_modules",
    "<rootDir>/node_modules",
    "<rootDir>/../../node_modules",
  ],
  transformIgnorePatterns: [
    "node_modules/(?!(?:@react-native|react-native|mdast-util-|micromark|decode-named-character-reference|character-entities|devlop|unist-util-stringify-position))",
  ],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^@packages/types$": "<rootDir>/../../packages/types/src/database.ts",
    "^react-native$": dirname(require.resolve("react-native/package.json")),
  },
};
