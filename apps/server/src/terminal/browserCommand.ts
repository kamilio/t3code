import * as HostProcess from "@t3tools/shared/HostProcess";
import { resolveSelfInvocation, selfInvocationArgs } from "@t3tools/shared/nodeRuntime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import type * as ServerConfig from "../config.ts";

const quoteShell = (value: string) => `'${value.replaceAll("'", `'"'"'`)}'`;

/**
 * Writes the script integrated terminals get as BROWSER: it runs `t3 browser open` against this
 * server. None on Windows, where a `.cmd` script re-parses the `&` in URLs; on macOS, where tools
 * hand BROWSER to `open -a` as an app name; or when the path has whitespace or quotes, since
 * tools shell-split BROWSER.
 */
export const writeTerminalBrowserCommand = Effect.fn("terminal.writeBrowserCommand")(function* (
  config: Pick<ServerConfig.ServerConfig["Service"], "baseDir" | "stateDir" | "devUrl">,
) {
  const platform = yield* HostProcess.Platform;
  if (platform === "win32" || platform === "darwin") return undefined;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const scriptPath = path.join(config.stateDir, "bin", "t3-browser");
  if (/[\s'"\\`$]/.test(scriptPath)) return undefined;
  // `--base-dir` always resolves to userdata, so a dev server's state is found by its dev URL.
  const location =
    config.stateDir === path.join(config.baseDir, "userdata")
      ? ["--base-dir", config.baseDir]
      : config.devUrl === undefined
        ? []
        : ["--dev-url", config.devUrl.href];
  const invocation = yield* resolveSelfInvocation();
  const command = [
    invocation.command,
    ...selfInvocationArgs(invocation, ["browser", "open", ...location]),
  ]
    .map(quoteShell)
    .join(" ");
  yield* fs.makeDirectory(path.dirname(scriptPath), { recursive: true });
  yield* fs.writeFileString(scriptPath, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${command} "$@"\n`);
  yield* fs.chmod(scriptPath, 0o755);
  return scriptPath;
});

/** Each connection inherits the CLI from its own server, including SSH launches. */
export const exposeServerCli = Effect.fn("terminal.exposeServerCli")(function* (
  config: Pick<ServerConfig.ServerConfig["Service"], "baseDir" | "stateDir">,
) {
  const platform = yield* HostProcess.Platform;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const env = yield* HostProcess.Environment;
  const invocation = yield* resolveSelfInvocation();
  const bin = path.join(config.stateDir, "bin");
  const windows = platform === "win32";
  const delimiter = windows ? ";" : ":";
  const script = path.join(bin, windows ? "t3.cmd" : "t3");
  const args = [invocation.command, ...selfInvocationArgs(invocation, [])];
  const contents = windows
    ? `@echo off\r\nset "ELECTRON_RUN_AS_NODE=1"\r\nset "T3CODE_HOME=${config.baseDir}"\r\n${args.map((arg) => '"' + arg + '"').join(" ")} %*\r\n`
    : `#!/bin/sh\nT3CODE_HOME=${quoteShell(config.baseDir)} ELECTRON_RUN_AS_NODE=1 exec ${args.map(quoteShell).join(" ")} "$@"\n`;
  yield* fs.makeDirectory(bin, { recursive: true });
  yield* fs.writeFileString(script, contents);
  if (!windows) yield* fs.chmod(script, 0o755);
  env.PATH = [bin, ...(env.PATH?.split(delimiter).filter((entry) => entry !== bin) ?? [])].join(
    delimiter,
  );
});
