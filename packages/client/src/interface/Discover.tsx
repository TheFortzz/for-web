import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { useNavigate } from "@revolt/routing";

import { type Game, listGames } from "../fortz/api";

/** Deterministic pseudo member count for a game (no real data source yet). */
function memberCount(game: Game): number {
  let h = 0;
  for (let i = 0; i < game.id.length; i++) h = (h * 31 + game.id.charCodeAt(i)) >>> 0;
  return 120 + (h % 880);
}

/**
 * THEFORTZ — Discover: published games (Appwrite) in a searchable grid.
 * Clicking a game opens a join box; joining enters the thefortz server.
 */
export function Discover() {
  const navigate = useNavigate();
  const [games, setGames] = createSignal<Game[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [query, setQuery] = createSignal("");
  const [selected, setSelected] = createSignal<Game | undefined>();

  onMount(() => {
    listGames(48).then((g) => {
      setGames(g);
      setLoading(false);
    });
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

  const join = () => {
    setSelected(undefined);
    navigate("/server/thefortz/channel/global");
  };

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        overflowY: "auto",
        background: "var(--md-sys-color-surface, #0b0b12)",
        padding: "24px",
      }}
    >
      <h1
        style={{
          margin: "0 0 4px",
          fontSize: "22px",
          fontWeight: 700,
          color: "var(--md-sys-color-on-surface, #e6e6f0)",
        }}
      >
        Find Servers
      </h1>
      <p
        style={{
          margin: "0 0 16px",
          fontSize: "14px",
          color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
        }}
      >
        Search a game and jump into its community.
      </p>

      <input
        type="text"
        placeholder="Search games or creators…"
        value={query()}
        onInput={(e) => setQuery(e.currentTarget.value)}
        style={{
          width: "100%",
          maxWidth: "420px",
          boxSizing: "border-box",
          padding: "10px 14px",
          marginBottom: "20px",
          borderRadius: "10px",
          border: "1px solid #2a2740",
          background: "var(--md-sys-color-surface-container, #141223)",
          color: "var(--md-sys-color-on-surface, #e6e6f0)",
          fontSize: "14px",
          outline: "none",
        }}
      />

      <Show when={!loading() && filtered().length === 0}>
        <div
          style={{
            color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
            fontSize: "14px",
          }}
        >
          {query() ? "No games match your search." : "No live games yet."}
        </div>
      </Show>

      <For each={filtered()}>
        {(game) => (
          <div
            onClick={() => setSelected(game)}
            style={{
              display: "inline-flex",
              flexDirection: "column",
              width: "220px",
              margin: "0 16px 16px 0",
              borderRadius: "12px",
              overflow: "hidden",
              background: "var(--md-sys-color-surface-container, #141223)",
              cursor: "pointer",
              transition: "transform .12s ease, box-shadow .12s ease",
              boxShadow: "0 2px 8px #0006",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLDivElement).style.transform = "translateY(-2px)";
              (e.currentTarget as HTMLDivElement).style.boxShadow = "0 6px 18px #a855f733";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLDivElement).style.transform = "";
              (e.currentTarget as HTMLDivElement).style.boxShadow = "0 2px 8px #0006";
            }}
          >
            <div
              style={{
                width: "100%",
                height: "124px",
                background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
              }}
            >
              <Show
                when={game.thumbnailUrl}
                fallback={<span style={{ fontSize: "40px", opacity: 0.6 }}>◆</span>}
              >
                <img
                  src={game.thumbnailUrl}
                  alt={game.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </Show>
            </div>
            <div style={{ padding: "10px 12px 12px" }}>
              <div
                style={{
                  fontSize: "15px",
                  fontWeight: 600,
                  color: "var(--md-sys-color-on-surface, #e6e6f0)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {game.title}
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
                  marginTop: "2px",
                }}
              >
                by {game.creator || "unknown"}
              </div>
              <div style={{ fontSize: "12px", color: "#a855f7", marginTop: "4px" }}>
                {memberCount(game).toLocaleString()} members
              </div>
            </div>
          </div>
        )}
      </For>

      <Show when={selected()}>
        {(game) => (
          <div
            onClick={() => setSelected(undefined)}
            style={{
              position: "fixed",
              inset: 0,
              background: "#000a",
              display: "grid",
              placeItems: "center",
              zIndex: 9999,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "320px",
                borderRadius: "16px",
                overflow: "hidden",
                background: "var(--md-sys-color-surface-container-high, #19162c)",
                boxShadow: "0 12px 40px #000a",
              }}
            >
              <div
                style={{
                  height: "140px",
                  background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                }}
              >
                <Show
                  when={game().thumbnailUrl}
                  fallback={<span style={{ fontSize: "48px", opacity: 0.6 }}>◆</span>}
                >
                  <img
                    src={game().thumbnailUrl}
                    alt={game().title}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </Show>
              </div>
              <div style={{ padding: "16px 18px 18px" }}>
                <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--md-sys-color-on-surface, #e6e6f0)" }}>
                  {game().title}
                </div>
                <div style={{ fontSize: "13px", color: "var(--md-sys-color-on-surface-variant, #9a9ab0)", marginTop: "2px" }}>
                  by {game().creator || "unknown"}
                </div>
                <div style={{ fontSize: "13px", color: "#a855f7", marginTop: "8px" }}>
                  {memberCount(game()).toLocaleString()} members online
                </div>
                <button
                  onClick={join}
                  style={{
                    marginTop: "16px",
                    width: "100%",
                    padding: "11px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                    color: "#fff",
                    fontSize: "15px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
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