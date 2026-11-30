/**
 * THEFORTZ — Appwrite REST helpers for the lobby (games as servers + chat).
 * No Stoat backend. Session token (from thefortz.me via postMessage) is sent as
 * X-Appwrite-Session so message writes are attributed to the logged-in user.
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
const GAMES_BUCKET =
  (import.meta.env.VITE_APPWRITE_GAMES_BUCKET_ID as string | undefined) ||
  (import.meta.env.VITE_APPWRITE_BUCKET_ID as string | undefined) ||
  "games";

export const GLOBAL_ROOM_ID = "global";

let sessionToken: string | null = null;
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

async function listDocs<T>(col: string, queries: Query[]): Promise<T[]> {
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
  $createdAt: string;
};

export type Game = {
  id: string;
  title: string;
  creator: string;
  genre: string;
  thumbnailUrl: string;
};

type Doc = Record<string, unknown> & { $id: string };

function mapRoom(doc: Doc): Room {
  return {
    id: String(doc.$id ?? ""),
    title: String(doc.title ?? ""),
    kind: doc.kind === "game" ? "game" : "global",
    gameId: String(doc.gameId ?? ""),
    gameTitle: String(doc.gameTitle ?? ""),
    members: Number(doc.members ?? 0),
  };
}

function mapMessage(doc: Doc & { $createdAt?: string }): Message {
  return {
    $id: String(doc.$id ?? ""),
    roomId: String(doc.roomId ?? ""),
    userId: String(doc.userId ?? ""),
    userName: String(doc.userName ?? ""),
    avatarUrl: String(doc.avatarUrl ?? ""),
    text: String(doc.text ?? ""),
    $createdAt: String(doc.$createdAt ?? ""),
  };
}

/** Room doc id for a game — matches the main site's scheme. */
export function gameRoomId(gameId: string): string {
  return `game_${gameId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30)}`.slice(0, 36);
}

function fileUrl(fileId: string): string {
  if (!fileId) return "";
  return `${ENDPOINT}/storage/buckets/${GAMES_BUCKET}/files/${fileId}/view?project=${PROJECT_ID}`;
}

export async function ensureGlobalRoom(): Promise<Room> {
  const existing = await getDoc<Doc>(ROOMS_COL, GLOBAL_ROOM_ID);
  if (existing) return mapRoom(existing);
  const created = await createDoc<Doc>(
    ROOMS_COL,
    {
      title: "thefortz",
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
    title: "thefortz",
    kind: "global",
    gameId: "",
    gameTitle: "",
    members: 0,
  };
}

export async function listRooms(limit = 60): Promise<Room[]> {
  const docs = await listDocs<Doc>(ROOMS_COL, [
    { method: "orderDesc", attribute: "members" },
    { method: "limit", value: limit },
  ]);
  return docs.map(mapRoom);
}

export async function listMessages(roomId: string, limit = 80): Promise<Message[]> {
  const docs = await listDocs<Doc>(MESSAGES_COL, [
    { method: "equal", attribute: "roomId", values: [roomId] },
    { method: "orderDesc", attribute: "$createdAt" },
    { method: "limit", value: limit },
  ]);
  return docs.map(mapMessage).reverse();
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
  const doc = await createDoc<Doc>(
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

/** Live updates via Appwrite Realtime with a polling fallback. */
export function subscribeRoom(roomId: string, cb: (m: Message) => void): () => void {
  const seen = new Set<string>();
  let ws: WebSocket | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;
  const emit = (m: Message) => {
    if (m.roomId !== roomId || seen.has(m.$id)) return;
    seen.add(m.$id);
    cb(m);
  };
  listMessages(roomId).then((msgs) => msgs.forEach((m) => seen.add(m.$id)));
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
          payload?: Doc;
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
  poll = setInterval(() => {
    listMessages(roomId).then((msgs) => msgs.forEach(emit));
  }, 4000);
  return () => {
    if (poll) clearInterval(poll);
    try {
      ws?.close();
    } catch {
      /* noop */
    }
  };
}

/** Published, live games — shown as servers + in the Discover grid. */
export async function listGames(limit = 60): Promise<Game[]> {
  const docs = await listDocs<Doc>(GAMES_COL, [
    { method: "equal", attribute: "status", values: ["live"] },
    { method: "limit", value: limit },
  ]);
  return docs.map((doc) => {
    const fileId = String(doc.thumbnailFileId ?? doc.thumbnail ?? "");
    return {
      id: String(doc.$id ?? ""),
      title: String(doc.title ?? "Untitled"),
      creator: String(doc.creator ?? ""),
      genre: String(doc.genre ?? ""),
      thumbnailUrl: fileUrl(fileId),
    };
  });
}