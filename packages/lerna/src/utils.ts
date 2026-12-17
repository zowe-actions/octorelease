/**
 * Copyright 2020-202X Zowe Actions Contributors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as exec from "@actions/exec";
import { utils } from "@octorelease/core";

let usePnpm: boolean | undefined;
async function npxCmd(binName: "lerna"): Promise<string> {
    usePnpm ??= await utils.commandExists("pnpm");
    if (!usePnpm) return `npx ${binName}`;
    // Binaries installed in the current project are available to pnpm exec even when absent from PATH.
    const hasLocalBin = fs.existsSync(path.join("node_modules", ".bin", binName));
    if (hasLocalBin || (await utils.commandExists(binName))) {
        return `pnpm exec ${binName}`;
    }
    return `pnpm dlx ${binName}`;
}

export async function getLernaMajorVersion(): Promise<number> {
    // If using lerna lite, the version is "unknown" so this function will return NaN
    const cmdOutput = await exec.getExecOutput(await npxCmd("lerna"), ["--version"]);
    return parseInt(cmdOutput.stdout.split(".", 1)[0]);
}

export async function lernaList(onlyChanged?: boolean): Promise<Record<string, any>[]> {
    const cmdArgs = onlyChanged ? ["changed", "--include-merged-tags"] : ["list"];
    cmdArgs.push("--all", "--json", "--toposort");
    const cmdOutput = await exec.getExecOutput(await npxCmd("lerna"), cmdArgs, { ignoreReturnCode: onlyChanged });
    return cmdOutput.exitCode === 0 ? JSON.parse(cmdOutput.stdout) : [];
}

export async function lernaVersion(newVersion: string): Promise<void> {
    await exec.exec(await npxCmd("lerna"), [
        "version",
        newVersion,
        "--exact",
        "--include-merged-tags",
        "--no-git-tag-version",
        "--yes",
    ]);
}

export async function lernaPostVersion(): Promise<void> {
    if (!fs.existsSync("yarn.lock") && !usePnpm) {
        // Update subpackage versions in lockfile (requires npm@8.5 or newer)
        await exec.exec("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit"]);
    } else if (usePnpm) {
        await exec.exec("pnpm", ["install", "--lockfile-only", "--ignore-scripts"]);
    }
}
