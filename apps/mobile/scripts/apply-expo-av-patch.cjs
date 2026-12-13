const { execFileSync, spawnSync } = require("node:child_process");
const { dirname, join } = require("node:path");

const manifest = require.resolve("expo-av/package.json");
const cwd = dirname(manifest);
const { version } = require(manifest);
if (version !== "16.0.8") throw new Error(`The radio metadata patch needs expo-av 16.0.8, found ${version}`);

const patch = join(__dirname, "../patches/expo-av-16.0.8.patch");
// npm workspaces hoist expo-av. Apply paths relative to that package even
// when the installation is inside a Git checkout.
const env = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(cwd) };
const options = { cwd, env };
const applied = spawnSync("git", ["apply", "--reverse", "--check", patch], options);

if (applied.status !== 0) {
    execFileSync("git", ["apply", "--check", patch], { ...options, stdio: "inherit" });
    execFileSync("git", ["apply", patch], { ...options, stdio: "inherit" });
}
