/**
 * THEFORTZ LOBBY — Appwrite data layer.
 *
 * Talks directly to the thefortz.me Appwrite database (no Stoat backend).
 * Collections (shared with the main site's Community Hub):
 *   community_rooms     — chat rooms ("global" = TheFortz Lobby #general, plus game rooms)
 *   community_messages  — messages keyed by roomId
 *   games               — published games (Active Games sidebar)
 */
import { Client, Databases, ID, Permission, Query, Role } from "appwrite";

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

let client: Client | null = null;

export function getClient(): Client {
  if (!client) {
    client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID);
  }
  return client;
}

/** Authenticate the shared client with the thefortz.me session token. */
export function setSession(token: string | null | undefined): void {
  try {
    if (token) getClient().setSession(token);
  } catch {
    /* ignore */
  }
}

export function dbs(): Databases {
  return new Databases(getClient());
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

function mapRoom(doc: Record<string, unknown>): Room {
  return {
    id: String(doc.$id ?? ""),
    title: String(doc.title ?? ""),
    kind: doc.kind === "game" ? "game" : "global",
    gameId: String(doc.gameId ?? ""),
    gameTitle: String(doc.gameTitle ?? ""),
    members: Number(doc.members ?? 0),
  };
}

function mapMessage(doc: Record<string, unknown>): Message {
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
  const d = dbs();
  try {
    return mapRoom(await d.getDocument(DATABASE_ID, ROOMS_COL, GLOBAL_ROOM_ID));
  } catch {
    try {
      return mapRoom(
        await d.createDocument(
          DATABASE_ID,
          ROOMS_COL,
          GLOBAL_ROOM_ID,
          {
            title: "TheFortz Lobby",
            kind: "global",
            gameId: "",
            gameTitle: "",
            creatorId: "",
            members: 0,
          } as never,
          [Permission.update(Role.users())],
        ),
      );
    } catch {
      return {
        id: GLOBAL_ROOM_ID,
        title: "TheFortz Lobby",
        kind: "global",
        gameId: "",
        gameTitle: "",
        members: 0,
      };
    }
  }
}

export async function listRooms(limit = 60): Promise<Room[]> {
  try {
    const res = await dbs().listDocuments(DATABASE_ID, ROOMS_COL, [
      Query.orderDesc("members"),
      Query.limit(limit),
    ]);
    return res.documents.map(mapRoom) as unknown as Room[];
  } catch {
    return [];
  }
}

export async function listMessages(roomId: string, limit = 80): Promise<Message[]> {
  try {
    const res = await dbs().listDocuments(DATABASE_ID, MESSAGES_COL, [
      Query.equal("roomId", [roomId]),
      Query.orderDesc("$createdAt"),
      Query.limit(limit),
    ]);
    return res.documents.map(mapMessage).reverse() as unknown as Message[];
  } catch {
    return [];
  }
}

const PROFANITY = /fuck|shit|bitch|asshole|bastard|cunt|dick|nigg|retard|slut|whore|twat|wanker|jackass|faggot|fuk/gi;

export async function sendMessage(input: {
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl?: string;
  text: string;
}): Promise<{ ok: boolean; message?: Message; error?: string }> {
  const clean = input.text.replace(PROFANITY, "#".repeat(4)).slice(0, 1000).trim();
  if (!clean) return { ok: false, error: "That message isn't allowed." };
  try {
    const doc = await dbs().createDocument(
      DATABASE_ID,
      MESSAGES_COL,
      ID.unique(),
      {
        roomId: input.roomId,
        userId: input.userId,
        userName: input.userName.slice(0, 60),
        avatarUrl: (input.avatarUrl || "").slice(0, 400),
        text: clean,
        flagged: 0,
      },
      [
        Permission.update(Role.user(input.userId)),
        Permission.delete(Role.user(input.userId)),
      ],
    );
    return { ok: true, message: mapMessage(doc) };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/** Live updates for the open room. */
export function subscribeRoom(
  roomId: string,
  cb: (message: Message) => void,
): () => void {
  try {
    const channel = `databases.${DATABASE_ID}.collections.${MESSAGES_COL}.documents`;
    const sub = getClient().subscribe(channel, (event: {
      events: string[];
      payload: Record<string, unknown>;
    }) => {
      if (!event?.events?.some((ev) => ev.endsWith(".create"))) return;
      const msg = mapMessage(event.payload);
      if (msg.roomId !== roomId) return;
      cb(msg);
    });
    return () => {
      try {
        sub();
      } catch {
        /* noop */
      }
    };
  } catch {
    return () => undefined;
  }
}

/** Published, live games for the Active Games sidebar. */
export async function listGames(limit = 20): Promise<Game[]> {
  try {
    const res = await dbs().listDocuments(DATABASE_ID, GAMES_COL, [
      Query.equal("status", ["live"]),
      Query.limit(limit),
    ]);
    return res.documents.map((doc) => ({
      id: String(doc.$id ?? ""),
      title: String(doc.title ?? "Untitled"),
      creator: String(doc.creator ?? ""),
      genre: String(doc.genre ?? ""),
    })) as unknown as Game[];
  } catch {
    return [];
  }
}