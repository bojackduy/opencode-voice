import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMacNode } from "./macos.ts";

test("the Mac launcher reuses its app and passes only node settings", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ocv-macos-"));
  const app = path.join(directory, "OpenCode Voice Node.app");
  const launch = {
    runtime: "/opt/local/opencode",
    entry: "/package/src/node/main.ts",
    output: path.join(directory, "node.out"),
    embedded: true,
  };
  const env = { PATH: "/custom/bin", XDG_CONFIG_HOME: "/custom/config", API_KEY: "private" };
  const commands: string[] = [];
  const openArgs = ["-g", "-a", app, "--stdout", launch.output, "--stderr", launch.output];
  try {
    const launchNode = () =>
      startMacNode(launch, {
        directory,
        env,
        run: async (cmd, args) => {
          commands.push(cmd);
          if (cmd === "/usr/bin/lockf") fs.mkdirSync(app);
          else expect(args).toEqual(openArgs);
          return { code: 0, stdout: "", stderr: "" };
        },
      });
    await launchNode();
    await launchNode();
    expect(commands).toEqual(["/usr/bin/lockf", "/usr/bin/open", "/usr/bin/open"]);
    const settingsFile = path.join(directory, "launch.json");
    expect(JSON.parse(fs.readFileSync(settingsFile, "utf8"))).toEqual({
      runtime: launch.runtime,
      entry: launch.entry,
      environment: { PATH: env.PATH, XDG_CONFIG_HOME: env.XDG_CONFIG_HOME, BUN_BE_BUN: "1" },
    });
    expect(fs.statSync(settingsFile).mode & 0o777).toBe(0o600);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
