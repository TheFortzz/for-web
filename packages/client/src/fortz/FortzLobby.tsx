/**
 * THEFORTZ LOBBY — self-contained, Appwrite-backed chat.
 * Replaces the Stoat client entirely. Receives the thefortz.me session via
 * postMessage, auto-opens TheFortz Lobby #general, guest read-only when logged out.
 */
import { For, Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";
import {
  type Game,
  type Message,
  type Room,
  GLOBAL_ROOM_ID,
  ensureGlobalRoom,
  listGames,
  listMessages,
  listRooms,
  sendMessage,
  setSession,
  subscribeRoom,
} from "./appwrite";

const BG = "#0f172a";
const PANEL = "#111c33";
const PANEL_2 = "#16233f";
const BORDER = "#1e2a44";
const TEXT = "#e2e8f0";
const MUTED = "#94a3b8";
const ACCENT = "#a855f7";
const ACCENT_2 = "#c084fc";

type Auth = {
  userId: string | null;
  username: string | null;
  avatar: string | null;
  session: string | null;
  loggedIn: boolean;
};

function post(payload: Record<string, unknown>) {
  try {
    window.parent.postMessage(payload, "*");
  } catch {
    /* noop */
  }
}

function channelLabel(room: Room): string {
  if (room.kind === "global" || room.id === GLOBAL_ROOM_ID) return "#general";
  return `#${room.gameTitle || room.title || "room"}`;
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function FortzLobby() {
  const [auth, setAuth] = createSignal<Auth>({
    userId: null,
    username: null,
    avatar: null,
    session: null,
    loggedIn: false,
  });
  const [rooms, setRooms] = createSignal<Room[]>([]);
  const [activeId, setActiveId] = createSignal<string>(GLOBAL_ROOM_ID);
  const [messages, setMessages] = createSignal<Message[]>([]);
  const [games, setGames] = createSignal<Game[]>([]);
  const [draft, setDraft] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  let scrollRef: HTMLDivElement | undefined;

  const activeRoom = () => rooms().find((r) => r.id === activeId()) || null;
  const isGuest = () => !auth().loggedIn || !auth().userId;

  /* ── postMessage auth bridge ─────────────────────────────────────────── */
  const applyAuth = (data: Partial<Auth>) => {
    const next: Auth = {
      userId: data.userId ?? null,
      username: data.username ?? null,
      avatar: data.avatar ?? null,
      session: data.session ?? null,
      loggedIn: !!data.loggedIn,
    };
    setAuth(next);
    setSession(next.session);
  };

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string } & Partial<Auth> | null;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "thefortz-auth") applyAuth(data);
    };
    window.addEventListener("message", onMessage);
    // Ask the parent for the session (it replies with thefortz-auth).
    post({ type: "thefortz-request-auth" });
    onCleanup(() => window.removeEventListener("message", onMessage));
  });

  /* ── initial load: rooms + default #general ──────────────────────────── */
  onMount(async () => {
    const [globalRoom, allRooms] = await Promise.all([ensureGlobalRoom(), listRooms()]);
    const merged: Room[] = [];
    const seen = new Set<string>();
    for (const r of [globalRoom, ...allRooms]) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      merged.push(r);
    }
    setRooms(merged);
    setActiveId(globalRoom.id || GLOBAL_ROOM_ID);
    setGames(await listGames());
    setLoading(false);
  });

  /* ── messages + realtime for the active room ─────────────────────────── */
  createEffect(() => {
    const id = activeId();
    if (!id) return;
    setLoading(true);
    listMessages(id).then((msgs) => {
      setMessages(msgs);
      setLoading(false);
      requestAnimationFrame(() => {
        if (scrollRef) scrollRef.scrollTop = scrollRef.scrollHeight;
      });
    });
    const unsub = subscribeRoom(id, (msg) => {
      setMessages((prev) => (prev.some((m) => m.$id === msg.$id) ? prev : [...prev, msg]));
      requestAnimationFrame(() => {
        if (scrollRef) scrollRef.scrollTop = scrollRef.scrollHeight;
      });
    });
    onCleanup(unsub);
  });

  async function onSend() {
    const text = draft().trim();
    if (!text || isGuest() || sending()) return;
    const a = auth();
    if (!a.userId || !a.username) return;
    setSending(true);
    const res = await sendMessage({
      roomId: activeId(),
      userId: a.userId,
      userName: a.username,
      avatarUrl: a.avatar || undefined,
      text,
    });
    setSending(false);
    if (res.ok) {
      setDraft("");
      requestAnimationFrame(() => {
        if (scrollRef) scrollRef.scrollTop = scrollRef.scrollHeight;
      });
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void onSend();
    }
  }

  function launch(gameId: string, mode: "JOIN_GAME" | "SPECTATE_GAME") {
    post({ type: mode, gameId });
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        "flex-direction": "column",
        background: BG,
        color: TEXT,
        "font-family": "Inter, system-ui, sans-serif",
        "font-size": "14px",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          "align-items": "center",
          gap: "12px",
          padding: "10px 16px",
          background: PANEL,
          "border-bottom": `1px solid ${BORDER}`,
        }}
      >
        <div
          style={{
            "font-weight": "800",
            "letter-spacing": "1px",
            color: ACCENT_2,
            "font-size": "15px",
          }}
        >
          THEFORTZ LOBBY
        </div>
        <div style={{ flex: 1 }} />
        <Show
          when={!isGuest()}
          fallback={
            <div style={{ color: MUTED, "font-size": "13px" }}>Guest · read-only</div>
          }
        >
          <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
            <Show
              when={auth().avatar}
              fallback={
                <div
                  style={{
                    width: "26px",
                    height: "26px",
                    "border-radius": "50%",
                    background: ACCENT,
                    display: "grid",
                    "place-items": "center",
                    color: "#fff",
                    "font-weight": "700",
                    "font-size": "12px",
                  }}
                >
                  {(auth().username || "?").slice(0, 1).toUpperCase()}
                </div>
              }
            >
              <img
                src={auth().avatar as string}
                alt=""
                style={{
                  width: "26px",
                  height: "26px",
                  "border-radius": "50%",
                  objectfit: "cover",
                }}
              />
            </Show>
            <span style={{ color: TEXT, "font-size": "13px" }}>
              {auth().username}
            </span>
          </div>
        </Show>
      </div>

      <div style={{ display: "flex", flex: 1, "min-height": 0 }}>
        {/* Left: servers + channels */}
        <div
          style={{
            width: "240px",
            background: PANEL,
            "border-right": `1px solid ${BORDER}`,
            display: "flex",
            "flex-direction": "column",
            "min-height": 0,
          }}
        >
          <div
            style={{
              padding: "14px 14px 8px",
              "font-weight": "700",
              color: TEXT,
              "font-size": "14px",
            }}
          >
            TheFortz Lobby
          </div>
          <div style={{ padding: "0 8px", "overflow-y": "auto", flex: 1 }}>
            <For each={rooms()}>
              {(room) => (
                <button
                  onClick={() => setActiveId(room.id)}
                  style={{
                    display: "flex",
                    "align-items": "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 10px",
                    "margin-bottom": "2px",
                    "border-radius": "8px",
                    border: "none",
                    cursor: "pointer",
                    "text-align": "left",
                    background:
                      room.id === activeId() ? PANEL_2 : "transparent",
                    color: room.id === activeId() ? ACCENT_2 : MUTED,
                    "font-weight": room.id === activeId() ? "600" : "500",
                  }}
                >
                  <span style={{ opacity: 0.7 }}>#</span>
                  <span style={{ overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" }}>
                    {channelLabel(room).replace(/^#/, "")}
                  </span>
                </button>
              )}
            </For>
          </div>
        </div>

        {/* Center: messages */}
        <div style={{ flex: 1, display: "flex", "flex-direction": "column", "min-width": 0 }}>
          <div
            style={{
              padding: "12px 18px",
              "border-bottom": `1px solid ${BORDER}`,
              background: PANEL,
            }}
          >
            <div style={{ "font-weight": "700", color: TEXT }}>
              {channelLabel(activeRoom() || { id: GLOBAL_ROOM_ID, kind: "global" } as Room)}
            </div>
            <div style={{ color: MUTED, "font-size": "12px", "margin-top": "2px" }}>
              {activeRoom()?.kind === "game"
                ? activeRoom()?.gameTitle
                : "The home of the THEFORTZ community"}
            </div>
          </div>

          <div
            ref={scrollRef}
            style={{
              flex: 1,
              "overflow-y": "auto",
              padding: "16px 18px",
              display: "flex",
              "flex-direction": "column",
              gap: "14px",
            }}
          >
            <Show
              when={!loading() && messages().length > 0}
              fallback={
                <div style={{ color: MUTED, "text-align": "center", "margin-top": "40px" }}>
                  {loading() ? "Loading…" : "No messages yet — start the conversation."}
                </div>
              }
            >
              <For each={messages()}>
                {(msg) => (
                  <div style={{ display: "flex", gap: "10px" }}>
                    <Show
                      when={msg.avatarUrl}
                      fallback={
                        <div
                          style={{
                            width: "34px",
                            height: "34px",
                            "border-radius": "50%",
                            background: ACCENT,
                            display: "grid",
                            "place-items": "center",
                            color: "#fff",
                            "font-weight": "700",
                            "flex-shrink": 0,
                          }}
                        >
                          {(msg.userName || "?").slice(0, 1).toUpperCase()}
                        </div>
                      }
                    >
                      <img
                        src={msg.avatarUrl}
                        alt=""
                        style={{
                          width: "34px",
                          height: "34px",
                          "border-radius": "50%",
                          objectfit: "cover",
                          "flex-shrink": 0,
                        }}
                      />
                    </Show>
                    <div style={{ "min-width": 0 }}>
                      <div style={{ display: "flex", "align-items": "baseline", gap: "8px" }}>
                        <span style={{ "font-weight": "600", color: TEXT }}>
                          {msg.userName}
                        </span>
                        <span style={{ color: MUTED, "font-size": "11px" }}>
                          {timeLabel(msg.$createdAt)}
                        </span>
                      </div>
                      <div style={{ color: "#cbd5e1", "white-space": "pre-wrap", "word-break": "break-word" }}>
                        {msg.text}
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </Show>
          </div>

          {/* Composer */}
          <div style={{ padding: "12px 18px", "border-top": `1px solid ${BORDER}`, background: PANEL }}>
            <Show
              when={!isGuest()}
              fallback={
                <div style={{ color: MUTED, "text-align": "center", "font-size": "13px" }}>
                  You're browsing as a guest. Sign in on thefortz.me to chat.
                </div>
              }
            >
              <div style={{ display: "flex", gap: "10px" }}>
                <input
                  value={draft()}
                  onInput={(e) => setDraft(e.currentTarget.value)}
                  onKeyDown={onKey}
                  placeholder="Message #general"
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    "border-radius": "10px",
                    border: `1px solid ${BORDER}`,
                    background: BG,
                    color: TEXT,
                    outline: "none",
                  }}
                />
                <button
                  onClick={() => void onSend()}
                  disabled={sending() || !draft().trim()}
                  style={{
                    padding: "10px 20px",
                    "border-radius": "10px",
                    border: "none",
                    cursor: "pointer",
                    "font-weight": "700",
                    color: "#fff",
                    background: ACCENT,
                    opacity: sending() || !draft().trim() ? 0.5 : 1,
                  }}
                >
                  Send
                </button>
              </div>
            </Show>
          </div>
        </div>

        {/* Right: Active Games + members */}
        <div
          style={{
            width: "280px",
            background: PANEL,
            "border-left": `1px solid ${BORDER}`,
            "overflow-y": "auto",
            padding: "14px",
          }}
        >
          <div style={{ "font-weight": "700", color: TEXT, "margin-bottom": "10px" }}>
            Active Games
          </div>
          <Show
            when={games().length > 0}
            fallback={<div style={{ color: MUTED, "font-size": "13px" }}>No live games.</div>}
          >
            <For each={games()}>
              {(game) => (
                <div
                  style={{
                    background: PANEL_2,
                    "border-radius": "10px",
                    padding: "10px",
                    "margin-bottom": "8px",
                  }}
                >
                  <div style={{ "font-weight": "600", color: TEXT, "font-size": "13px" }}>
                    {game.title}
                  </div>
                  <div style={{ color: MUTED, "font-size": "11px", "margin-bottom": "8px" }}>
                    {game.creator}
                    {game.genre ? ` · ${game.genre}` : ""}
                  </div>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      onClick={() => launch(game.id, "JOIN_GAME")}
                      style={{
                        flex: 1,
                        padding: "6px",
                        "border-radius": "8px",
                        border: "none",
                        cursor: "pointer",
                        "font-weight": "700",
                        "font-size": "12px",
                        color: "#fff",
                        background: ACCENT,
                      }}
                    >
                      Join
                    </button>
                    <button
                      onClick={() => launch(game.id, "SPECTATE_GAME")}
                      style={{
                        flex: 1,
                        padding: "6px",
                        "border-radius": "8px",
                        border: `1px solid ${BORDER}`,
                        cursor: "pointer",
                        "font-weight": "600",
                        "font-size": "12px",
                        color: TEXT,
                        background: "transparent",
                      }}
                    >
                      Spectate
                    </button>
                  </div>
                </div>
              )}
            </For>
          </Show>

          <div style={{ "font-weight": "700", color: TEXT, margin: "18px 0 10px" }}>
            Members
          </div>
          <div style={{ color: MUTED, "font-size": "13px" }}>
            {activeRoom()?.members ?? 0} in {channelLabel(activeRoom() || { id: GLOBAL_ROOM_ID, kind: "global" } as Room)}
          </div>
        </div>
      </div>
    </div>
  );
}