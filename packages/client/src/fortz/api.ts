/**
 * THEFORTZ LOBBY — Appwrite data layer (REST via fetch, no SDK).
 * Channels + messages in community_messages (roomId = channel id).
 * Games metadata from the games collection (Active Game card).
 * Auth: thefortz.me session token (via postMessage) -> X-Appwrite-Session.
 */
const ENDPOINT =
  (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined) ||
  "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID =
  (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined) ||
  "6a83071d00217ab38269";
const DATABASE_ID =
  (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined) || "fortz_db";
const MESSAGES_COL =
  (import.meta.env.VITE_APPWRITE_COMMUNITY_MESSAGES_COLLECTION_ID as string | undefined) ||
  "community_messages";
const GAMES_COL =
  (import.meta.env.VITE_APPWRITE_GAMES_COLLECTION_ID as string | undefined) || "games";
const GAMES_BUCKET =
  (import.meta.env.VITE_APPWRITE_GAMES_BUCKET_ID as string | undefined) ||
  (import.meta.env.VITE_APPWRITE_BUCKET_ID as string | undefined) ||
  "games";

export const CHANNELS = [
  { id: "global", name: "general" },
  { id: "clips-and-wins", name: "clips-and-wins" },
  { id: "find-players", name: "find-players" },
  { id: "bugs-and-ideas", name: "bugs-and-ideas" },
] as const;

export type ChannelId = (typeof CHANNELS)[number]["id"];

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

export type Message = {
  $id: string;
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl: string;
  text: string;
  $createdAt: string;
};

export type Game = { id: string; title: string; creator: string; thumbnailUrl: string };

type Doc = Record<string, unknown> & { $id: string; $createdAt?: string };

function mapMessage(doc: Doc): Message {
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

function fileUrl(fileId: string): string {
  if (!fileId) return "";
  return `${ENDPOINT}/storage/buckets/${GAMES_BUCKET}/files/${fileId}/view?project=${PROJECT_ID}`;
}

export async function listMessages(roomId: string, limit = 80): Promise<Message[]> {
  try {
    const params = new URLSearchParams();
    params.append(
      "queries[]",
      JSON.stringify({ method: "equal", attribute: "roomId", values: [roomId] }),
    );
    params.append(
      "queries[]",
      JSON.stringify({ method: "orderDesc", attribute: "$createdAt" }),
    );
    params.append("limit", String(limit));
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${MESSAGES_COL}/documents?${params.toString()}`,
      { headers: headers() },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: Doc[] };
    return (json.documents || []).map(mapMessage).reverse();
  } catch {
    return [];
  }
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
  try {
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${MESSAGES_COL}/documents`,
      {
        method: "POST",
        headers: headers(true),
        body: JSON.stringify({
          documentId: uniqueId(),
          data: {
            roomId: input.roomId,
            userId: input.userId,
            userName: input.userName.slice(0, 60),
            avatarUrl: (input.avatarUrl || "").slice(0, 400),
            text: clean,
            flagged: 0,
          },
          permissions: [
            "read(Role:users())",
            `update(Role:user(${input.userId}))`,
            `delete(Role:user(${input.userId}))`,
          ],
        }),
      },
    );
    if (!res.ok) return { ok: false, error: "Send failed." };
    return { ok: true, message: mapMessage((await res.json()) as Doc) };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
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
        const data = JSON.parse(ev.data as string) as { events?: string[]; payload?: Doc };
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

/** Published, live games for the Active Game card. */
export async function listGames(limit = 10): Promise<Game[]> {
  try {
    const params = new URLSearchParams();
    params.append(
      "queries[]",
      JSON.stringify({ method: "equal", attribute: "status", value: "live" }),
    );
    params.append("limit", String(limit));
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${GAMES_COL}/documents?${params.toString()}`,
      { headers: headers() },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: Doc[] };
    return (json.documents || []).map((doc) => ({
      id: String(doc.$id ?? ""),
      title: String(doc.title ?? "Untitled"),
      creator: String(doc.creator ?? ""),
      thumbnailUrl: fileUrl(String(doc.thumbnailFileId ?? doc.thumbnail ?? "")),
    }));
  } catch {
    return [];
  }
}

/** Get real member count for the thefortz server (subscriptions to community_rooms/thefortz). */
const ROOMS_COL = "community_rooms";
const SUBSCRIPTIONS_COL = "community_subscriptions";

export async function getThefortzMemberCount(): Promise<number> {
  try {
    // First get the room ID for "thefortz"
    const params = new URLSearchParams();
    params.append(
      "queries[]",
      JSON.stringify({ method: "equal", attribute: "name", value: "thefortz" }),
    );
    params.append("limit", "1");
    const roomRes = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${ROOMS_COL}/documents?${params.toString()}`,
      { headers: headers() },
    );
    if (!roomRes.ok) return 0;
    const roomJson = (await roomRes.json()) as { documents?: Doc[] };
    const room = roomJson.documents?.[0];
    if (!room) return 0;
    const roomId = String(room.$id);

    // Now count subscriptions for this room
    const subParams = new URLSearchParams();
    subParams.append(
      "queries[]",
      JSON.stringify({ method: "equal", attribute: "roomId", value: roomId }),
    );
    subParams.append("limit", "1");
    const subRes = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${SUBSCRIPTIONS_COL}/documents?${subParams.toString()}`,
      { headers: headers() },
    );
    if (!subRes.ok) return 0;
    const subJson = (await subRes.json()) as { documents?: Doc[]; total?: number };
    return subJson.total ?? subJson.documents?.length ?? 0;
  } catch {
    return 0;
  }
}