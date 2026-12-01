/**
 * THEFORTZ — find-or-create a REAL Stoat server (stoat.js).
 * Each game gets one server named after it; "thefortz" is the main server.
 * The server's #general channel is created by Stoat on server creation.
 */
import type { Client, Server } from "stoat.js";

const MAP_KEY = "thefortz_server_map";

type Map = Record<string, string>;

function readMap(): Map {
  try {
    return JSON.parse(localStorage.getItem(MAP_KEY) || "{}") as Map;
  } catch {
    return {};
  }
}

function writeMap(map: Map) {
  try {
    localStorage.setItem(MAP_KEY, JSON.stringify(map));
  } catch {
    /* noop */
  }
}

/** Find an existing server the user is in by name (never creates). */
export function findServer(client: Client, name: string): Server | undefined {
  return [...client.servers.values()].find(
    (s) => s.name.toLowerCase() === name.toLowerCase(),
  );
}

/** Find a server the user is in by name, or create it (icon = thumbnail). */
export async function findOrCreateServer(
  client: Client,
  key: string,
  name: string,
  iconUrl?: string,
): Promise<Server> {
  // 1) cached id from a previous join
  const cachedId = readMap()[key];
  if (cachedId) {
    try {
      const cached = client.servers.get(cachedId);
      if (cached) return cached;
    } catch {
      /* stale id — fall through */
    }
  }

  // 2) an existing server with the same name
  const byName = [...client.servers.values()].find(
    (s) => s.name.toLowerCase() === name.toLowerCase(),
  );
  if (byName) {
    writeMap({ ...readMap(), [key]: byName.id });
    return byName;
  }

  // 3) create a real Stoat server (Stoat creates #general automatically)
  const server = await client.servers.createServer({ name });
  writeMap({ ...readMap(), [key]: server.id });

  // best-effort: use the game thumbnail as the server icon
  if (iconUrl) {
    try {
      await server.edit({ icon: iconUrl });
    } catch {
      /* icon upload may be unsupported — ignore */
    }
  }

  return server;
}