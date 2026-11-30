/**
 * THEFORTZ — "Find a new server" tab.
 * Shows all published games as cards (Games-tab style) with a search bar.
 * Clicking a card opens that game's server.
 */
import { For, Show, createSignal, onMount } from "solid-js";
import { useNavigate } from "@revolt/routing";
import { type Game, listGames } from "../fortz/api";

const BG = "#0f172a";
const PANEL = "#111c33";
const PANEL_2 = "#16233f";
const BORDER = "#1e2a44";
const TEXT = "#e2e8f0";
const MUTED = "#94a3b8";
const ACCENT = "#a855f7";

export function Discover() {
  const navigate = useNavigate();
  const [games, setGames] = createSignal<Game[]>([]);
  const [query, setQuery] = createSignal("");
  const [loading, setLoading] = createSignal(true);

  onMount(() => {
    listGames().then((g) => {
      setGames(g);
      setLoading(false);
    });
  });

  const filtered = () => {
    const q = query().trim().toLowerCase();
    if (!q) return games();
    return games().filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.creator.toLowerCase().includes(q) ||
        g.genre.toLowerCase().includes(q),
    );
  };

  return (
    <div
      style={{
        height: "100%",
        "overflow-y": "auto",
        background: BG,
        color: TEXT,
        padding: "20px 24px",
        "font-family": "Inter, system-ui, sans-serif",
        "min-height": 0,
      }}
    >
      <div style={{ "max-width": "1100px", margin: "0 auto" }}>
        <div
          style={{
            "font-weight": "800",
            "font-size": "20px",
            color: TEXT,
            "margin-bottom": "4px",
          }}
        >
          Find a new server
        </div>
        <div style={{ color: MUTED, "font-size": "13px", "margin-bottom": "16px" }}>
          Every game is a server — pick one to join.
        </div>

        <input
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          placeholder="Search games, creators, genres…"
          style={{
            width: "100%",
            "box-sizing": "border-box",
            padding: "12px 16px",
            "border-radius": "12px",
            border: `1px solid ${BORDER}`,
            background: PANEL,
            color: TEXT,
            outline: "none",
            "font-size": "14px",
            "margin-bottom": "20px",
          }}
        />

        <Show
          when={!loading()}
          fallback={
            <div style={{ color: MUTED, "text-align": "center", "margin-top": "60px" }}>
              Loading games…
            </div>
          }
        >
          <Show
            when={filtered().length > 0}
            fallback={
              <div style={{ color: MUTED, "text-align": "center", "margin-top": "60px" }}>
                No games found.
              </div>
            }
          >
            <div
              style={{
                display: "grid",
                "grid-template-columns": "repeat(auto-fill, minmax(220px, 1fr))",
                gap: "16px",
              }}
            >
              <For each={filtered()}>
                {(game) => (
                  <div
                    onClick={() => navigate(`/game/${game.id}`)}
                    style={{
                      background: PANEL,
                      "border-radius": "14px",
                      overflow: "hidden",
                      cursor: "pointer",
                      border: `1px solid ${BORDER}`,
                      transition: "transform .12s ease, border-color .12s ease",
                    }}
                  >
                    <div
                      style={{
                        "aspect-ratio": "16 / 9",
                        background: PANEL_2,
                        display: "grid",
                        "place-items": "center",
                        overflow: "hidden",
                      }}
                    >
                      <Show
                        when={game.thumbnailUrl}
                        fallback={
                          <span style={{ color: MUTED, "font-weight": "700" }}>
                            {game.title.slice(0, 1).toUpperCase()}
                          </span>
                        }
                      >
                        <img
                          src={game.thumbnailUrl}
                          alt=""
                          style={{
                            width: "100%",
                            height: "100%",
                            objectfit: "cover",
                          }}
                        />
                      </Show>
                    </div>
                    <div style={{ padding: "12px 14px" }}>
                      <div
                        style={{
                          "font-weight": "700",
                          "font-size": "14px",
                          color: TEXT,
                          overflow: "hidden",
                          "text-overflow": "ellipsis",
                          "white-space": "nowrap",
                        }}
                      >
                        {game.title}
                      </div>
                      <div style={{ color: MUTED, "font-size": "12px" }}>
                        {game.creator}
                        {game.genre ? ` · ${game.genre}` : ""}
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}