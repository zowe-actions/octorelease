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
import { type IContext, utils } from "@octorelease/core";

const packageNames = { ovsx: "ovsx", vsce: "@vscode/vsce" };
let usePnpm: boolean | undefined;
async function npxCmd(binName: "ovsx" | "vsce"): Promise<string> {
    usePnpm ??= await utils.commandExists("pnpm");
    // Binaries installed in the current project are available to npx and pnpm exec even when absent from PATH.
    const hasLocalBin = fs.existsSync(path.join("node_modules", ".bin", binName));
    if (hasLocalBin || (await utils.commandExists(binName))) {
        return `${usePnpm ? "pnpm exec" : "npx"} ${binName}`;
    }
    return `${usePnpm ? "pnpm dlx" : "npx"} ${packageNames[binName]}`;
}

export async function ovsxInfo(extensionName: string): Promise<Record<string, any> | undefined> {
    try {
        const cmdOutput = await exec.getExecOutput(await npxCmd("ovsx"), ["get", extensionName, "--metadata"]);
        return JSON.parse(cmdOutput.stdout);
    } catch {
        /* Do nothing */
    }
}

export async function ovsxPublish(context: IContext, vsixPath?: string): Promise<void> {
    const command = await npxCmd("ovsx");
    const cmdArgs = ["publish"];
    if (vsixPath != null) {
        cmdArgs.push("--packagePath", vsixPath);
    } else if (fs.existsSync(path.join(context.rootDir, "yarn.lock"))) {
        cmdArgs.push("--yarn");
    }
    if (context.version.prerelease != null) {
        cmdArgs.push("--pre-release");
    }
    await utils.dryRunTask(context, `${command} ${cmdArgs.join(" ")}`, async () => {
        await exec.exec(command, cmdArgs);
    });
}

export async function vsceInfo(extensionName: string): Promise<Record<string, any> | undefined> {
    try {
        const cmdOutput = await exec.getExecOutput(await npxCmd("vsce"), ["show", extensionName, "--json"]);
        return JSON.parse(cmdOutput.stdout);
    } catch {
        /* Do nothing */
    }
}

export async function vscePackage(context: IContext): Promise<string> {
    const command = await npxCmd("vsce");
    const cmdArgs = ["package"];
    if (fs.existsSync(path.join(context.rootDir, "yarn.lock"))) {
        cmdArgs.push("--yarn");
    }
    if (context.version.prerelease != null) {
        cmdArgs.push("--pre-release");
    }
    if (usePnpm) {
        // Skip dependency analysis since we webpack as part of our build process
        //      Source: https://github.com/microsoft/vscode-vsce/issues/758#issuecomment-1282081038
        // This prevents the common **/json5 issue when the vsce process runs an `npm list` command
        /**
         *  ERROR  Command failed: npm list --production --parseable --depth=99999 --loglevel=error
         *  npm ERR! Override without name: **\/json5
         *  npm ERR! A complete log of this run can be found in: /path/to/npm/log
         */
        cmdArgs.push("--no-dependencies");
    }
    const cmdOutput = await exec.getExecOutput(command, cmdArgs);
    return cmdOutput.stdout.trim().match(/Packaged: (.*\.vsix)/)?.[1] as string;
}

export async function vscePublish(context: IContext, vsixPath?: string): Promise<void> {
    const command = await npxCmd("vsce");
    const cmdArgs = ["publish"];
    if (vsixPath != null) {
        cmdArgs.push("--packagePath", vsixPath);
    } else if (fs.existsSync(path.join(context.rootDir, "yarn.lock"))) {
        cmdArgs.push("--yarn");
    }
    if (context.version.prerelease != null) {
        cmdArgs.push("--pre-release");
    }
    await utils.dryRunTask(context, `${command} ${cmdArgs.join(" ")}`, async () => {
        await exec.exec(command, cmdArgs);
    });
}

export async function verifyToken(tool: "ovsx" | "vsce", publisher: string): Promise<void> {
    await exec.exec(await npxCmd(tool), ["verify-pat", publisher]);
}
