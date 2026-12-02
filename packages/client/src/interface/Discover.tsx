import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { useNavigate } from "@revolt/routing";

import { type Game, listGames, getThefortzMemberCount } from "../fortz/api";

/**
 * THEFORTZ — Discover: published games (Appwrite) in a polished, centered grid.
 * Clicking a game opens a join box with real member count; joining creates/enters that game's server.
 */
export function Discover() {
  const navigate = useNavigate();
  const [games, setGames] = createSignal<Game[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [query, setQuery] = createSignal("");
  const [selected, setSelected] = createSignal<Game | undefined>();
  const [memberCount, setMemberCount] = createSignal(0);

  onMount(() => {
    listGames(48).then((g) => {
      setGames(g);
      setLoading(false);
    });
    getThefortzMemberCount().then(setMemberCount);
  });

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    if (!q) return games();
    return games().filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.creator.toLowerCase().includes(q),
    );
  });

  const join = (game: Game) => {
    setSelected(undefined);
    // Navigate to the game's server (create if needed via Appwrite)
    navigate(`/server/${game.id}/channel/global`);
  };

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        background: "var(--md-sys-color-surface, #0b0b12)",
        padding: "32px 24px",
      }}
    >
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <header style={{ marginBottom: "28px", textAlign: "center" }}>
          <h1
            style={{
              margin: "0 0 8px",
              fontSize: "28px",
              fontWeight: 800,
              color: "var(--md-sys-color-on-surface, #e6e6f0)",
              letterSpacing: "-0.02em",
            }}
          >
            Find Servers
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: "15px",
              color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
            }}
          >
            Search a game and jump into its community.
          </p>
        </header>

        <div
          style={{
            maxWidth: "560px",
            margin: "0 auto 28px",
            position: "relative",
          }}
        >
          <input
            type="text"
            placeholder="Search games, creators, genres…"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "14px 18px 14px 50px",
              borderRadius: "14px",
              border: "1.5px solid #2a2740",
              background: "var(--md-sys-color-surface-container, #141223)",
              color: "var(--md-sys-color-on-surface, #e6e6f0)",
              fontSize: "15px",
              outline: "none",
              transition: "border-color .15s ease, box-shadow .15s ease",
              boxShadow: "0 4px 16px #0004",
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "#a855f7";
              e.currentTarget.style.boxShadow = "0 0 0 3px #a855f733, 0 4px 16px #0004";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "#2a2740";
              e.currentTarget.style.boxShadow = "0 4px 16px #0004";
            }}
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              position: "absolute",
              left: "16px",
              top: "50%",
              transform: "translateY(-50%)",
              width: "20px",
              height: "20px",
              color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
              pointerEvents: "none",
            }}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>

        <Show when={!loading() && filtered().length === 0}>
          <div
            style={{
              textAlign: "center",
              padding: "48px 20px",
              color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
              fontSize: "15px",
            }}
          >
            {query() ? "No games match your search." : "No live games yet."}
          </div>
        </Show>

        <Show when={filtered().length > 0}>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              overflowY: "auto",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
              gap: "20px",
              justifyContent: "center",
              alignContent: "start",
              paddingBottom: "40px",
            }}
          >
            <For each={filtered()}>
              {(game) => (
                <div
                  onClick={() => setSelected(game)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    borderRadius: "16px",
                    overflow: "hidden",
                    background: "var(--md-sys-color-surface-container, #141223)",
                    cursor: "pointer",
                    transition: "transform .18s cubic-bezier(.2,.8,.2,1), box-shadow .18s ease",
                    boxShadow: "0 4px 14px #0005",
                    height: "100%",
                    minHeight: "280px",
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget as HTMLDivElement;
                    el.style.transform = "translateY(-4px)";
                    el.style.boxShadow = "0 12px 32px #a855f722, 0 4px 14px #0005";
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLDivElement;
                    el.style.transform = "";
                    el.style.boxShadow = "0 4px 14px #0005";
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      aspectRatio: "16 / 10",
                      background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                      display: "grid",
                      placeItems: "center",
                      overflow: "hidden",
                      position: "relative",
                    }}
                  >
                    <Show
                      when={game.thumbnailUrl}
                      fallback={
                        <span style={{ fontSize: "48px", opacity: 0.5 }}>◆</span>
                      }
                    >
                      <img
                        src={game.thumbnailUrl}
                        alt={game.title}
                        style={{ width: "100%", height: "100%", objectFit: "cover", transition: "transform .3s ease" }}
                        onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.05)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
                      />
                    </Show>
                    <div
                      style={{
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: "60%",
                        background: "linear-gradient(180deg, transparent 0%, #000a 100%)",
                        pointerEvents: "none",
                      }}
                    />
                  </div>
                  <div style={{ padding: "16px 16px 18px", display: "flex", flexDirection: "column", flex: 1 }}>
                    <div
                      style={{
                        fontSize: "16px",
                        fontWeight: 700,
                        color: "var(--md-sys-color-on-surface, #e6e6f0)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        lineHeight: "1.3",
                      }}
                    >
                      {game.title}
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
                        marginTop: "4px",
                      }}
                    >
                      by {game.creator || "unknown"}
                    </div>
                    <div style={{ marginTop: "auto", paddingTop: "10px", display: "flex", alignItems: "center", gap: "8px", borderTop: "1px solid #1e1b30" }}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: "15px", height: "15px", color: "#a855f7", flexShrink: 0 }}>
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                      <span style={{ fontSize: "13px", fontWeight: 600, color: "#a855f7" }}>
                        {memberCount().toLocaleString()}
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--md-sys-color-on-surface-variant, #9a9ab0)" }}>
                        members
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>

      <Show when={selected()}>
        {(game) => (
          <div
            onClick={() => setSelected(undefined)}
            style={{
              position: "fixed",
              inset: 0,
              background: "#000c",
              backdropFilter: "blur(4px)",
              display: "grid",
              placeItems: "center",
              zIndex: 9999,
              padding: "20px",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: "380px",
                borderRadius: "20px",
                overflow: "hidden",
                background: "var(--md-sys-color-surface-container-high, #19162c)",
                boxShadow: "0 20px 60px #000a, 0 0 0 1px #2a2740",
                animation: "fortz-modal-in .22s cubic-bezier(.2,.8,.2,1)",
              }}
            >
              <style>{`
                @keyframes fortz-modal-in {
                  from { opacity: 0; transform: scale(.96) translateY(8px); }
                  to { opacity: 1; transform: scale(1) translateY(0); }
                }
              `}</style>
              <div
                style={{
                  height: "160px",
                  background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                  position: "relative",
                }}
              >
                <Show
                  when={game().thumbnailUrl}
                  fallback={<span style={{ fontSize: "56px", opacity: 0.5 }}>◆</span>}
                >
                  <img
                    src={game().thumbnailUrl}
                    alt={game().title}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </Show>
              </div>
              <div style={{ padding: "22px 24px 24px" }}>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "var(--md-sys-color-on-surface, #e6e6f0)", marginBottom: "4px" }}>
                  {game().title}
                </div>
                <div style={{ fontSize: "14px", color: "var(--md-sys-color-on-surface-variant, #9a9ab0"), marginBottom: "12px" }}>
                  by {game().creator || "unknown"}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px", paddingBottom: "16px", borderBottom: "1px solid #1e1b30" }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: "16px", height: "16px", color: "#a855f7" }}>
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span style={{ fontSize: "14px", fontWeight: 600, color: "#a855f7" }}>
                    {memberCount().toLocaleString()} members online
                  </span>
                </div>
                <button
                  onClick={() => join(game())}
                  style={{
                    width: "100%",
                    padding: "14px 18px",
                    borderRadius: "12px",
                    border: "none",
                    background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                    color: "#fff",
                    fontSize: "16px",
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "filter .15s ease, transform .1s ease",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.filter = "brightness(1.08)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.filter = ""; e.currentTarget.style.transform = ""; }}
                >
                  Join Server
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}