/**
 * THEFORTZ — lightweight stoat.js-compatible client backed by Appwrite.
 * Implements just enough of the stoat.js surface for the REAL Stoat UI
 * (Sidebar, ChannelPage, MemberSidebar, message list) to render and work.
 * No external Stoat server. Session from thefortz.me via postMessage.
 */
import { CHANNELS, type Message as HubMessage, listMessages, sendMessage, setSession, subscribeRoom } from "./api";

/** True if a string is a valid 26-char Crockford-base32 ULID. */
function isULID(v: string | undefined): v is string {
  return !!v && /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(v);
}

/* ── tiny event emitter ─────────────────────────────────────────────────── */
class Emitter {
  private map = new Map<string, Set<(...a: unknown[]) => void>>();
  lastError: { type: string; data: unknown } | undefined;
  on(ev: string, cb: (...a: unknown[]) => void) {
    if (!this.map.has(ev)) this.map.set(ev, new Set());
    this.map.get(ev)!.add(cb);
  }
  off(ev: string, cb: (...a: unknown[]) => void) {
    this.map.get(ev)?.delete(cb);
  }
  emit(ev: string, ...args: unknown[]) {
    this.map.get(ev)?.forEach((cb) => cb(...args));
  }
  /** Connection state (2 = connected), mirrors stoat.js EventClient. */
  state() {
    return 2;
  }
  /** No-op send (typing/ack frames); the fake client has no socket. */
  send(_data: unknown) {
    /* noop */
  }
}

/* ── collection (Map-like) ──────────────────────────────────────────────── */
class Collection<T extends { id: string }> {
  private items = new Map<string, T>();
  get size() {
    return this.items.size;
  }
  get(id: string): T | undefined {
    return this.items.get(id);
  }
  getByKey(opts: { id?: string; userId?: string }): T | undefined {
    return this.items.get((opts.id || opts.userId) as string);
  }
  has(id: string) {
    return this.items.has(id);
  }
  set(id: string, v: T) {
    this.items.set(id, v);
  }
  values(): T[] {
    return [...this.items.values()];
  }
  toList(): T[] {
    return this.values();
  }
  keys(): string[] {
    return [...this.items.keys()];
  }
  entries(): [string, T][] {
    return [...this.items.entries()];
  }
  map<U>(fn: (v: T) => U): U[] {
    return this.values().map(fn);
  }
  find(fn: (v: T) => boolean): T | undefined {
    return this.values().find(fn);
  }
  every(fn: (v: T) => boolean): boolean {
    return this.values().every(fn);
  }
  delete(id: string): boolean {
    return this.items.delete(id);
  }
  clear(): void {
    this.items.clear();
  }
  [Symbol.iterator](): Iterator<T> {
    return this.items.values();
  }
  filter(fn: (v: T) => boolean): T[] {
    return this.values().filter(fn);
  }
  some(fn: (v: T) => boolean): boolean {
    return this.values().some(fn);
  }
  reduce<U>(fn: (acc: U, v: T) => U, init: U): U {
    return this.values().reduce(fn, init);
  }
  forEach(fn: (v: T) => void) {
    this.items.forEach(fn);
  }
}

/* ── domain objects ─────────────────────────────────────────────────────── */
class FakeUser {
  id: string;
  username: string;
  displayName: string;
  avatarURL: string | undefined;
  pronouns = "";
  privileged = false;
  bot = false;
  relationship = "User";
  presence = "Online";
  constructor(id: string, username: string, avatar?: string) {
    this.id = id;
    this.username = username;
    this.displayName = username;
    this.avatarURL = avatar;
  }
  openDM() {
    return Promise.resolve();
  }
}

class FakeMember {
  server: FakeServer;
  nickname?: string;
  timeout?: number;
  joinedAt = new Date();
  pronouns = "";
  constructor(server: FakeServer) {
    this.server = server;
  }
  hasPermission() {
    return true;
  }
}

class FakeMessage {
  id: string;
  channelId: string;
  content: string;
  authorId: string;
  author?: FakeUser;
  member?: FakeMember;
  createdAt: Date;
  editedAt?: Date;
  mentioned = false;
  replyIds: string[] = [];
  mentionIds: string[] = [];
  embeds: unknown[] = [];
  reactions: unknown[] = [];
  system?: unknown;
  masquerade?: unknown;
  username?: string;
  webhook?: unknown;
  isSuppressed = false;
  roleColour?: string;
  iconRole?: unknown;
  animatedAvatarURL?: string;
  avatarURL?: string;
  channel?: FakeChannel;
  constructor(hub: HubMessage, channel: FakeChannel, users: Collection<FakeUser>) {
    this.id = hub.$id;
    this.channelId = hub.roomId;
    this.content = hub.text;
    // authorId must be ULID-parseable (Message.tsx calls decodeTime on it)
    this.authorId = isULID(hub.userId) ? hub.userId : "01ARZ3NDEKTSV4RRFFQ69G5FAV";
    this.author = users.get(this.authorId) || new FakeUser(this.authorId, hub.userName, hub.avatarUrl);
    this.createdAt = new Date(hub.$createdAt || Date.now());
    this.avatarURL = hub.avatarUrl || undefined;
    this.channel = channel;
  }
  react() {
    return Promise.resolve();
  }
  unreact() {
    return Promise.resolve();
  }
}

class FakeChannel {
  id: string;
  name: string;
  type = "TextChannel";
  server?: FakeServer;
  mature = false;
  unread = false;
  mentions = new Set<string>();
  typing: unknown[] = [];
  voiceParticipants = new Map<string, unknown>();
  lastMessage?: FakeMessage;
  private client: FakeClient;
  constructor(client: FakeClient, id: string, name: string) {
    this.client = client;
    this.id = id;
    this.name = name;
  }
  get isVoice() {
    return false;
  }
  get serverId() {
    return this.server?.id;
  }
  havePermission() {
    return true;
  }
  orPermission() {
    return true;
  }
  userSlowmode() {
    return 0;
  }
  async fetchMessagesWithUsers(opts?: { limit?: number; before?: string; nearby?: string }) {
    const limit = opts?.limit ?? 30;
    const hub = await listMessages(this.id, limit);
    const msgs = hub.map((m) => new FakeMessage(m, this, this.client.users));
    return { messages: msgs };
  }
  async sendMessage(content: { content?: string } | string) {
    const text = typeof content === "string" ? content : content?.content || "";
    const user = this.client.user;
    if (!user) return;
    const res = await sendMessage({
      roomId: this.id,
      userId: user.id,
      userName: user.displayName,
      avatarUrl: user.avatarURL,
      text,
    });
    if (res.ok && res.message) {
      const msg = new FakeMessage(res.message, this, this.client.users);
      this.client.events.emit("messageCreate", msg);
    }
  }
}

class FakeServer {
  id: string;
  name: string;
  iconURL: string | undefined;
  channels: FakeChannel[] = [];
  orderedRoles: unknown[] = [];
  unread = false;
  member: FakeMember;
  private client: FakeClient;
  constructor(client: FakeClient, serverId: string) {
    this.client = client;
    this.id = serverId;
    this.name = serverId === "thefortz" ? "thefortz" : serverId;
    this.iconURL = serverId === "thefortz" ? "/titleicon.png" : undefined;
    this.member = new FakeMember(this);
    this.channels = CHANNELS.map((c) => {
      const ch = new FakeChannel(client, c.id, c.name);
      ch.server = this;
      return ch;
    });
  }
  hasPermission() {
    return true;
  }
  havePermission() {
    return true;
  }
  orPermission() {
    return true;
  }
  ack() {
    return Promise.resolve();
  }
  edit() {
    return Promise.resolve();
  }
  syncMembers() {
    return Promise.resolve();
  }
  get orderedChannels(): FakeChannel[] {
    return this.channels;
  }
  get defaultChannel(): FakeChannel | undefined {
    return this.channels[0];
  }
}

/* ── client ─────────────────────────────────────────────────────────────── */
export class FakeClient {
  configuration: Record<string, unknown> = {
    features: {
      captcha: { enabled: false },
      email: false,
      invite_only: false,
      limits: { global: {}, new_user: {} },
      autumn: { url: "https://autumn.thefortz.local" },
      january: { url: "https://january.thefortz.local" },
      livekit: { nodes: {} },
      legal_links: {},
      assets: {},
    },
  };
  options: Record<string, unknown> = {};
  events = new Emitter();
  servers = new Collection<FakeServer>();
  channels = new Collection<FakeChannel>();
  users = new Collection<FakeUser>();
  conversations = new Collection<{ id: string }>();
  members = new Collection<{ id: string }>();
  roles = new Collection<{ id: string }>();
  emojis = new Collection<{ id: string }>();
  webhooks = new Collection<{ id: string }>();
  bots = new Collection<{ id: string }>();
  sessions = new Collection<{ id: string }>();
  serverMembers = new Collection<{ id: string }>();
  user: FakeUser | undefined;
  api = {
    get: async () => ({}),
    post: async () => ({}),
    put: async () => ({}),
    patch: async () => ({}),
    delete: async () => ({}),
  };
  private unsub: (() => void) | null = null;

  constructor() {
    (window as unknown as { __fortzDebug?: unknown }).__fortzDebug = {
      stage: "client-constructed",
    };
    // Ensure the main thefortz server always exists
    const mainServer = new FakeServer(this, "thefortz");
    this.servers.set(mainServer.id, mainServer);
    mainServer.channels.forEach((c) => this.channels.set(c.id, c));

    // default thefortz user (id must be a valid ULID for decodeTime)
    this.setUser(
      "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      "thefortz",
      "https://thefortz.me/thefortztext.webp",
    );

    // receive thefortz.me session from the parent window
    window.addEventListener("message", this.handleAuth);
    try {
      window.parent.postMessage({ type: "thefortz-request-auth" }, "*");
    } catch {
      /* noop */
    }
  }

  /** Get or create a server for a given ID (game ID). */
  getOrCreateServer(serverId: string): FakeServer {
    let server = this.servers.get(serverId);
    if (!server) {
      server = new FakeServer(this, serverId);
      this.servers.set(serverId, server);
      server.channels.forEach((c) => this.channels.set(c.id, c));
    }
    return server;
  }

  private handleAuth = (event: MessageEvent) => {
    const data = event.data as
      | { type?: string; userId?: string; username?: string; avatar?: string; session?: string; loggedIn?: boolean }
      | null;
    if (!data || data.type !== "thefortz-auth") return;
    setSession(data.session);
    if (data.loggedIn && data.userId && data.username) {
      this.setUser(data.userId, data.username, data.avatar ?? undefined);
    }
  };

  get sessionId() {
    return "thefortz";
  }

  ready() {
    return true;
  }

  setUser(id: string, username: string, avatar?: string) {
    const u = new FakeUser(id, username, avatar);
    this.users.set(id, u);
    this.user = u;
  }

  async initConfig() {
    return this.configuration;
  }

  async connect() {
    (window as unknown as { __fortzDebug?: unknown }).__fortzDebug = {
      stage: "connect-called",
    };
    // subscribe to the active channel for live messages
    const ch = this.channels.get("global");
    if (ch) this.unsub = subscribeRoom("global", (m) => {
      const msg = new FakeMessage(m, ch, this.users);
      this.events.emit("messageCreate", msg);
    });
    // THEFORTZ: emit synchronously so the controller's onReady runs within
    // the same tick as connect() (a deferred emit can be missed).
    (window as unknown as { __fortzDebug?: unknown }).__fortzDebug = {
      stage: "ready-emit-sync",
    };
    this.events.emit("ready");
    this.events.emit("state", "Connected");
    (window as unknown as { __fortzDebug?: unknown }).__fortzDebug = {
      stage: "ready-emitted",
    };
  }

  useExistingSession(_session: unknown) {
    /* user already set */
  }

  addListener(ev: string, cb: (...a: unknown[]) => void) {
    this.events.on(ev, cb);
  }
  removeListener(ev: string, cb: (...a: unknown[]) => void) {
    this.events.off(ev, cb);
  }
  on(ev: string, cb: (...a: unknown[]) => void) {
    this.events.on(ev, cb);
  }
  logout() {
    /* noop */
  }
  dispose() {
    if (this.unsub) this.unsub();
  }
}

export function newFakeClient(): FakeClient {
  return new FakeClient();
}

export { setSession };