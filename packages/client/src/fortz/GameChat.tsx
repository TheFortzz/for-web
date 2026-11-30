/**
 * THEFORTZ — chat view for a room (thefortz global or a game's server).
 * Appwrite-backed; receives thefortz.me session via postMessage; guest read-only.
 */
import { For, Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";
import {
  type Message,
  listMessages,
  sendMessage,
  setSession,
  subscribeRoom,
} from "./api";

const BG = "#0f172a";
const PANEL = "#111c33";
const BORDER = "#1e2a44";
const TEXT = "#e2e8f0";
const MUTED = "#94a3b8";
const ACCENT = "#a855f7";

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

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function GameChat(props: {
  roomId: string;
  title: string;
  subtitle?: string;
}) {
  const [auth, setAuth] = createSignal<Auth>({
    userId: null,
    username: null,
    avatar: null,
    session: null,
    loggedIn: false,
  });
  const [messages, setMessages] = createSignal<Message[]>([]);
  const [draft, setDraft] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  let scrollRef: HTMLDivElement | undefined;

  const isGuest = () => !auth().loggedIn || !auth().userId;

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
    post({ type: "thefortz-request-auth" });
    onCleanup(() => window.removeEventListener("message", onMessage));
  });

  createEffect(() => {
    const id = props.roomId;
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
      setMessages((prev) =>
        prev.some((m) => m.$id === msg.$id) ? prev : [...prev, msg],
      );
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
      roomId: props.roomId,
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

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        height: "100%",
        background: BG,
        color: TEXT,
        "font-family": "Inter, system-ui, sans-serif",
        "font-size": "14px",
        "min-height": 0,
      }}
    >
      <div
        style={{
          padding: "12px 18px",
          "border-bottom": `1px solid ${BORDER}`,
          background: PANEL,
        }}
      >
        <div style={{ "font-weight": "700", color: TEXT }}>{props.title}</div>
        <Show when={props.subtitle}>
          <div style={{ color: MUTED, "font-size": "12px", "margin-top": "2px" }}>
            {props.subtitle}
          </div>
        </Show>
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
          "min-height": 0,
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
                  <div
                    style={{
                      color: "#cbd5e1",
                      "white-space": "pre-wrap",
                      "word-break": "break-word",
                    }}
                  >
                    {msg.text}
                  </div>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>

      <div
        style={{
          padding: "12px 18px",
          "border-top": `1px solid ${BORDER}`,
          background: PANEL,
        }}
      >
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
              placeholder={`Message ${props.title}`}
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
  );
}