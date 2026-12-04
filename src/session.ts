import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import lockfile from "proper-lockfile";
import { type AccessToken, CoworkError } from "./client.js";
import { exchangeGrant, loginHint, OAuthRequestNotProcessed, oauthSession, type OAuthSession } from "./oauth.js";

function stateDirectory(): string {
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA || homedir(), "cowork-mcp");
  return join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "cowork-mcp");
}

export class SessionStore {
  private readonly file: string;

  constructor(private readonly gateway: URL, private readonly directory = stateDirectory()) {
    this.file = join(directory, createHash("sha256").update(gateway.origin).digest("hex") + ".json");
  }

  private async locked<T>(operation: () => Promise<T>): Promise<T> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const release = await lockfile.lock(this.file, {
      realpath: false, stale: 30_000, retries: { retries: 80, minTimeout: 100, maxTimeout: 500 },
    }).catch(() => { throw new CoworkError("Could not lock the local cowork session. Try again."); });
    try {
      return await operation();
    } finally {
      await release().catch(() => console.error("Could not release the local cowork session lock."));
    }
  }

  private async read(): Promise<OAuthSession> {
    try {
      return oauthSession.parse(JSON.parse(await readFile(this.file, "utf8")));
    } catch {
      throw new CoworkError(`No readable session for this cowork gateway. ${loginHint}`);
    }
  }

  private async write(session: OAuthSession) {
    const tmp = this.file + "." + randomUUID();
    try {
      await writeFile(tmp, JSON.stringify(session), { mode: 0o600, flag: "wx" });
      await rename(tmp, this.file);
    } finally {
      await rm(tmp, { force: true });
    }
  }

  save(session: OAuthSession): Promise<void> {
    return this.locked(() => this.write(session));
  }

  access(rejected?: string): Promise<AccessToken> {
    return this.locked(async () => {
      const current = await this.read();
      if (current.refreshAt > Date.now() && current.value !== rejected) {
        return { value: current.value, refreshAt: current.refreshAt };
      }
      // The gateway revokes the whole grant on reuse. A crash after sending must not replay this token.
      await rm(this.file);
      let next: OAuthSession;
      try {
        next = await exchangeGrant(this.gateway, current.tokenEndpoint, {
          grant_type: "refresh_token", refresh_token: current.refreshToken,
        });
      } catch (error) {
        if (error instanceof OAuthRequestNotProcessed) await this.write(current);
        throw error;
      }
      await this.write(next);
      return { value: next.value, refreshAt: next.refreshAt };
    });
  }
}
