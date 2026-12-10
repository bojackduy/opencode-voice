import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultRun, type RunFn } from "../audio/usb.ts";

const FORWARDED_ENV = [
  "PATH",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  "SSH_AUTH_SOCK",
  "ADB_SERVER_SOCKET",
  "ANDROID_SERIAL",
] as const;

export async function startMacNode(
  launch: { runtime: string; entry: string; output: string; embedded: boolean },
  deps: { directory?: string; env?: NodeJS.ProcessEnv; run?: RunFn } = {},
): Promise<void> {
  const directory =
    deps.directory ?? path.join(os.homedir(), "Library", "Application Support", "opencode-voice");
  const env = deps.env ?? process.env;
  const run = deps.run ?? defaultRun;
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const info = fs.lstatSync(directory);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o022) !== 0) {
    throw new Error("The OpenCode Voice Node app needs a user-owned, non-shared directory");
  }

  const app = path.join(directory, "OpenCode Voice Node.app");
  const installer = fileURLToPath(new URL("./macos/install.sh", import.meta.url));
  const lock = path.join(directory, "install.lock");
  const staging = fs.mkdtempSync(path.join(directory, ".launch-"));
  try {
    if (!fs.existsSync(app)) {
      const result = await run(
        "/usr/bin/lockf",
        ["-k", "-t", "30", lock, "/bin/sh", installer, app, staging],
        60_000,
      );
      if (result.code !== 0) {
        const detail = result.stderr.trim() || result.error?.message || `exit ${result.code}`;
        throw new Error(
          `Could not build the macOS voice node app (Xcode tools required): ${detail}`,
        );
      }
    }

    const environment: Record<string, string> = launch.embedded ? { BUN_BE_BUN: "1" } : {};
    for (const key of FORWARDED_ENV) {
      const value = env[key];
      if (value !== undefined) environment[key] = value;
    }
    const file = path.join(staging, "launch.json");
    const settings = { runtime: launch.runtime, entry: launch.entry, environment };
    fs.writeFileSync(file, JSON.stringify(settings), {
      mode: 0o600,
      flag: "wx",
    });
    fs.renameSync(file, path.join(directory, "launch.json"));
    // LaunchServices starts this app in the desktop session even when OpenCode runs over SSH.
    const result = await run(
      "/usr/bin/open",
      ["-g", "-a", app, "--stdout", launch.output, "--stderr", launch.output],
      5000,
    );
    if (result.code !== 0) {
      const detail = result.stderr.trim() || result.error?.message || `exit ${result.code}`;
      throw new Error(`Could not open the voice node app in the macOS desktop session: ${detail}`);
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}
