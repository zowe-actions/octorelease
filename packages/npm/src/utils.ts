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
import * as os from "node:os";
import * as path from "node:path";
import * as exec from "@actions/exec";
import { type IContext, utils } from "@octorelease/core";

export async function npmAddTag(
    context: IContext,
    pkgSpec: string,
    tag: string,
    registry: string,
    inDir?: string,
): Promise<void> {
    const registryPrefix = pkgSpec.startsWith("@") ? `${pkgSpec.split("/")[0]}:` : "";
    const cmdArgs = ["dist-tag", "add", pkgSpec, tag, `--${registryPrefix}registry=${registry}`];
    await utils.dryRunTask(context, `npm ${cmdArgs.join(" ")}`, async () => {
        await exec.exec("npm", cmdArgs, { cwd: inDir });
    });
}

export async function npmConfig(context: IContext, registry: string, useTokenAuth = true): Promise<void> {
    const npmrcLines: string[] = [];
    // Add trailing slash to end of registry URL and remove protocol at start
    const registrySpec = (registry.endsWith("/") ? registry : registry + "/").replace(/^\w+:/, "");
    if (useTokenAuth) {
        npmrcLines.push(`${registrySpec}:_authToken=${context.env.NPM_TOKEN}`);
    } else {
        const b64Auth = Buffer.from(`${context.env.NPM_USERNAME}:${context.env.NPM_PASSWORD}`).toString("base64");
        npmrcLines.push(`${registrySpec}:_auth=${b64Auth}`);
        npmrcLines.push(`${registrySpec}:email=${context.env.NPM_EMAIL}`);
    }
    fs.appendFileSync(path.join(os.homedir(), ".npmrc"), npmrcLines.join("\n"));
    await exec.exec("npm", ["whoami", "--registry", registry]);
}

export async function npmInstall(pkgSpec: string, registry: string, inDir?: string): Promise<void> {
    const registryPrefix = pkgSpec.startsWith("@") ? `${pkgSpec.split("/")[0]}:` : "";
    await exec.exec("npm", ["install", pkgSpec, `--${registryPrefix}registry=${registry}`], { cwd: inDir });
}

/**
 * Pack with the package manager that installed the project. In a pnpm workspace, `npm pack` cannot resolve
 * dependencies of symlinked workspace packages, so `bundleDependencies` end up missing from the tarball.
 */
export function usePnpmToPack(rootDir: string): boolean {
    return fs.existsSync(path.join(rootDir, "pnpm-lock.yaml"));
}

export async function npmPack(pkgSpec: string, registry: string, inDir?: string, usePnpm = false): Promise<string> {
    if (usePnpm) {
        const cmdOutput = await exec.getExecOutput("pnpm", ["pack"], { cwd: inDir });
        // The last line of output is the tarball name, which may be an absolute path depending on the pnpm version
        return path.basename(cmdOutput.stdout.trim().split(/\r?\n/).pop()?.trim() as string);
    }
    const registryPrefix = pkgSpec.startsWith("@") ? `${pkgSpec.split("/")[0]}:` : "";
    const cmdArgs = ["pack", `--${registryPrefix}registry=${registry}`];
    const cmdOutput = await exec.getExecOutput("npm", cmdArgs, { cwd: inDir });
    return cmdOutput.stdout.trim().split(/\s+/).pop() as string;
}

export async function checkTarballForNativeBuilds(filename: string, inDir?: string): Promise<void> {
    const listing = await exec.getExecOutput("tar", ["-tzf", filename], { cwd: inDir, silent: true });
    const entries = new Set(listing.stdout.split(/\r?\n/));
    const nativeBuilds: string[] = [];
    for (const entry of entries) {
        if (!entry.endsWith(".node")) continue;
        for (let dir = path.posix.dirname(entry); dir !== "."; dir = path.posix.dirname(dir)) {
            const name = path.posix.basename(dir);
            if (name === "prebuilds" || name === "node_modules") break;
            if (name !== "build") continue;
            const binding = path.posix.join(dir, "..", "binding.gyp");
            if (entries.has(binding)) {
                nativeBuilds.push(entry);
                break;
            }
        }
    }
    if (nativeBuilds.length > 0) {
        throw new Error(
            [
                `${filename} contains native build output.`,
                ...nativeBuilds.map((entry) => `- ${entry}`),
                "Exclude the listed files before packing, or set ALLOW_NATIVE_BUILDS=true to ship them intentionally.",
            ].join("\n"),
        );
    }
}

export interface INpmPublishOptions {
    tag: string;
    pkgSpec: string;
    registry: string;
    tarball?: string;
    inDir?: string;
}
export async function npmPublish(context: IContext, options: INpmPublishOptions): Promise<void> {
    const registryPrefix = options.pkgSpec.startsWith("@") ? `${options.pkgSpec.split("/")[0]}:` : "";
    const cmdArgs = ["publish", "--tag", options.tag, `--${registryPrefix}registry=${options.registry}`];
    if (context.dryRun) {
        cmdArgs.push("--dry-run");
    }
    if (options.tarball != null) {
        cmdArgs.splice(1, 0, options.tarball);
    }
    await exec.exec("npm", cmdArgs, { cwd: options.inDir });
}

export async function npmVersion(newVersion: string, inDir?: string): Promise<void> {
    await exec.exec(
        "npm",
        ["version", newVersion, "--allow-same-version", "--no-git-tag-version", "--no-workspaces-update"],
        { cwd: inDir },
    );
}

export async function npmView(pkgSpec: string, registry: string, property?: string): Promise<any> {
    const registryPrefix = pkgSpec.startsWith("@") ? `${pkgSpec.split("/")[0]}:` : "";
    const cmdArgs = ["view", `${pkgSpec}`, "--json", `--${registryPrefix}registry=${registry}`];
    if (property != null) {
        cmdArgs.push(property);
    }
    try {
        const cmdOutput = await exec.getExecOutput("npm", cmdArgs);
        return JSON.parse(cmdOutput.stdout.trim());
    } catch {
        /* Do nothing */
    }
}

export function verifyConditions(context: IContext): boolean {
    const useTokenAuth =
        context.env.NPM_USERNAME == null && context.env.NPM_PASSWORD == null && context.env.NPM_EMAIL == null;
    if (useTokenAuth && context.env.NPM_TOKEN == null) {
        throw new Error("Required environment variable NPM_TOKEN is undefined");
    } else if (!useTokenAuth) {
        const missingEnvVars = ["NPM_USERNAME", "NPM_PASSWORD", "NPM_EMAIL"].filter(
            (name) => context.env[name] == null,
        );
        if (missingEnvVars.length === 1) {
            throw new Error(`Required environment variable ${missingEnvVars[0]} is undefined`);
        } else if (missingEnvVars.length > 1) {
            throw new Error(`Required environment variables ${missingEnvVars.join(", ")} are undefined`);
        }
    }
    return useTokenAuth;
}
