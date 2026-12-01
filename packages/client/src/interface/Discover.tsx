import { For, createSignal, onMount } from "solid-js";

import { useNavigate } from "@revolt/routing";

import { type Game, listGames } from "../fortz/api";

/**
 * THEFORTZ — Discover: shows published games (Appwrite) in a grid.
 * Clicking a game joins the thefortz server (its community lobby).
 */
export function Discover() {
  const navigate = useNavigate();
  const [games, setGames] = createSignal<Game[]>([]);
  const [loading, setLoading] = createSignal(true);

  onMount(() => {
    listGames(24).then((g) => {
      setGames(g);
      setLoading(false);
    });
  });

  const join = () => navigate("/server/thefortz/channel/global");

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
          margin: "0 0 20px",
          fontSize: "14px",
          color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
        }}
      >
        Pick a game to jump into its community.
      </p>

      <For
        fallback={
          <div
            style={{
              color: "var(--md-sys-color-on-surface-variant, #9a9ab0)",
              fontSize: "14px",
            }}
          >
            {loading() ? "Loading games…" : "No live games yet."}
          </div>
        }
      >
        {(game) => (
          <div
            onClick={join}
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
              (e.currentTarget as HTMLDivElement).style.transform =
                "translateY(-2px)";
              (e.currentTarget as HTMLDivElement).style.boxShadow =
                "0 6px 18px #a855f733";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLDivElement).style.transform = "";
              (e.currentTarget as HTMLDivElement).style.boxShadow =
                "0 2px 8px #0006";
            }}
          >
            <div
              style={{
                width: "100%",
                height: "124px",
                background:
                  "linear-gradient(135deg, #a855f7 0%, #6d28d9 100%)",
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
              }}
            >
              <For
                fallback={
                  <span style={{ fontSize: "40px", opacity: 0.6 }}>◆</span>
                }
              >
                {(url) => (
                  <img
                    src={url}
                    alt={game.title}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />
                )}
              </For>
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
            </div>
          </div>
        )}
      </For>
    </div>
  );
}