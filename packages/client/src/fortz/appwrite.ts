/**
 * THEFORTZ LOBBY — Appwrite data layer (REST via fetch, no SDK dependency).
 *
 * Talks directly to the thefortz.me Appwrite database (no Stoat backend).
 * Collections (shared with the main site's Community Hub):
 *   community_rooms     — chat rooms ("global" = TheFortz Lobby #general, plus game rooms)
 *   community_messages  — messages keyed by roomId
 *   games               — published games (Active Games sidebar)
 *
 * Auth: the thefortz.me session token (passed via postMessage) is sent as the
 * `X-Appwrite-Session` header so writes are attributed to the logged-in user.
 * When logged out, only public reads work (guest read-only).
 */
const ENDPOINT =
  (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined) ||
  "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID =
  (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined) ||
  "6a83071d00217ab38269";
const DATABASE_ID =
  (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined) || "fortz_db";
const ROOMS_COL =
  (import.meta.env.VITE_APPWRITE_COMMUNITY_ROOMS_COLLECTION_ID as string | undefined) ||
  "community_rooms";
const MESSAGES_COL =
  (import.meta.env.VITE_APPWRITE_COMMUNITY_MESSAGES_COLLECTION_ID as string | undefined) ||
  "community_messages";
const GAMES_COL =
  (import.meta.env.VITE_APPWRITE_GAMES_COLLECTION_ID as string | undefined) || "games";

export const GLOBAL_ROOM_ID = "global";

let sessionToken: string | null = null;

/** Authenticate subsequent requests with the thefortz.me session token. */
export function setSession(token: string | null | undefined): void {
  sessionToken = token || null;
}

function headers(json = false): Record<string, string> {
  const h: Record<string, string> = { "X-Appwrite-Project": PROJECT_ID };
  if (sessionToken) h["X-Appwrite-Session"] = sessionToken;
  if (json) h["Content-Type"] = "application/json";
  return h;
}

function uniqueId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Query =
  | { method: "equal"; attribute: string; values: unknown[] }
  | { method: "orderDesc" | "orderAsc"; attribute: string }
  | { method: "limit"; value: number };

async function listDocs<T>(
  col: string,
  queries: Query[],
): Promise<T[]> {
  try {
    const q = encodeURIComponent(JSON.stringify(queries));
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${col}/documents?queries=${q}`,
      { headers: headers() },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: T[] };
    return json.documents || [];
  } catch {
    return [];
  }
}

async function getDoc<T>(col: string, id: string): Promise<T | null> {
  try {
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${col}/documents/${id}`,
      { headers: headers() },
    );
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function createDoc<T>(
  col: string,
  data: Record<string, unknown>,
  permissions: string[],
): Promise<T | null> {
  if (!sessionToken) return null;
  try {
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${col}/documents`,
    {
      method: "POST",
      headers: headers(true),
      body: JSON.stringify({ documentId: uniqueId(), data, permissions }),
    },
    );
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export type Room = {
  id: string;
  title: string;
  kind: "global" | "game";
  gameId: string;
  gameTitle: string;
  members: number;
};

export type Message = {
  $id: string;
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl: string;
  text: string;
  flagged: number;
  $createdAt: string;
};

export type Game = {
  id: string;
  title: string;
  creator: string;
  genre: string;
};

type RoomDoc = Record<string, unknown> & { $id: string };
type MessageDoc = Record<string, unknown> & { $id: string; $createdAt: string };

function mapRoom(doc: RoomDoc): Room {
  return {
    id: String(doc.$id ?? ""),
    title: String(doc.title ?? ""),
    kind: doc.kind === "game" ? "game" : "global",
    gameId: String(doc.gameId ?? ""),
    gameTitle: String(doc.gameTitle ?? ""),
    members: Number(doc.members ?? 0),
  };
}

function mapMessage(doc: MessageDoc): Message {
  return {
    $id: String(doc.$id ?? ""),
    roomId: String(doc.roomId ?? ""),
    userId: String(doc.userId ?? ""),
    userName: String(doc.userName ?? ""),
    avatarUrl: String(doc.avatarUrl ?? ""),
    text: String(doc.text ?? ""),
    flagged: Number(doc.flagged ?? 0),
    $createdAt: String(doc.$createdAt ?? ""),
  };
}

/** TheFortz Lobby home base (#general). Creates the doc on first boot. */
export async function ensureGlobalRoom(): Promise<Room> {
  const existing = await getDoc<RoomDoc>(ROOMS_COL, GLOBAL_ROOM_ID);
  if (existing) return mapRoom(existing);
  const created = await createDoc<RoomDoc>(
    ROOMS_COL,
    {
      title: "TheFortz Lobby",
      kind: "global",
      gameId: "",
      gameTitle: "",
      creatorId: "",
      members: 0,
    },
    ["read(Role:users())", "update(Role:users())"],
  );
  if (created) return mapRoom(created);
  return {
    id: GLOBAL_ROOM_ID,
    title: "TheFortz Lobby",
    kind: "global",
    gameId: "",
    gameTitle: "",
    members: 0,
  };
}

export async function listRooms(limit = 60): Promise<Room[]> {
  const docs = await listDocs<RoomDoc>(ROOMS_COL, [
    { method: "orderDesc", attribute: "members" },
    { method: "limit", value: limit },
  ]);
  return docs.map(mapRoom);
}

export async function listMessages(roomId: string, limit = 80): Promise<Message[]> {
  const docs = await listDocs<MessageDoc>(MESSAGES_COL, [
    { method: "equal", attribute: "roomId", values: [roomId] },
    { method: "orderDesc", attribute: "$createdAt" },
    { method: "limit", value: limit },
  ]);
  return docs.map(mapMessage).reverse(); // oldest → newest
}

const PROFANITY =
  /fuck|shit|bitch|asshole|bastard|cunt|dick|nigg|retard|slut|whore|twat|wanker|jackass|faggot|fuk/gi;

export async function sendMessage(input: {
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl?: string;
  text: string;
}): Promise<{ ok: boolean; message?: Message; error?: string }> {
  const clean = input.text.replace(PROFANITY, "#".repeat(4)).slice(0, 1000).trim();
  if (!clean) return { ok: false, error: "That message isn't allowed." };
  if (!sessionToken) return { ok: false, error: "Not signed in." };
  const doc = await createDoc<MessageDoc>(
    MESSAGES_COL,
    {
      roomId: input.roomId,
      userId: input.userId,
      userName: input.userName.slice(0, 60),
      avatarUrl: (input.avatarUrl || "").slice(0, 400),
      text: clean,
      flagged: 0,
    },
    [
      "read(Role:users())",
      `update(Role:user(${input.userId}))`,
      `delete(Role:user(${input.userId}))`,
    ],
  );
  if (!doc) return { ok: false, error: "Send failed." };
  return { ok: true, message: mapMessage(doc) };
}

/**
 * Live-ish updates for the open room. Uses Appwrite Realtime when available and
 * falls back to polling. Returns an unsubscribe function.
 */
export function subscribeRoom(
  roomId: string,
  cb: (message: Message) => void,
): () => void {
  let closed = false;
  const seen = new Set<string>();
  let ws: WebSocket | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;

  const emit = (msg: Message) => {
    if (msg.roomId !== roomId || seen.has(msg.$id)) return;
    seen.add(msg.$id);
    cb(msg);
  };

  // Prime the seen-set with existing messages so we only emit new ones.
  listMessages(roomId).then((msgs) => msgs.forEach((m) => seen.add(m.$id)));

  // Try Appwrite Realtime.
  try {
    const url =
      ENDPOINT.replace(/^http/, "ws") +
      `/realtime?project=${PROJECT_ID}` +
      `&channels[]=${encodeURIComponent(
        `databases.${DATABASE_ID}.collections.${MESSAGES_COL}.documents`,
      )}`;
    ws = new WebSocket(url);
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data as string) as {
          events?: string[];
          payload?: MessageDoc;
        };
        if (!data.events?.some((e) => e.endsWith(".create"))) return;
        if (data.payload) emit(mapMessage(data.payload));
      } catch {
        /* ignore */
      }
    };
  } catch {
    ws = null;
  }

  // Polling fallback (also covers guests / restricted realtime).
  poll = setInterval(() => {
    listMessages(roomId).then((msgs) => msgs.forEach(emit));
  }, 4000);

  return () => {
    closed = true;
    if (poll) clearInterval(poll);
    try {
      ws?.close();
    } catch {
      /* noop */
    }
    if (closed) return;
  };
}

/** Published, live games for the Active Games sidebar. */
export async function listGames(limit = 20): Promise<Game[]> {
  const docs = await listDocs<Record<string, unknown> & { $id: string }>(GAMES_COL, [
    { method: "equal", attribute: "status", values: ["live"] },
    { method: "limit", value: limit },
  ]);
  return docs.map((doc) => ({
    id: String(doc.$id ?? ""),
    title: String(doc.title ?? "Untitled"),
    creator: String(doc.creator ?? ""),
    genre: String(doc.genre ?? ""),
  }));
}