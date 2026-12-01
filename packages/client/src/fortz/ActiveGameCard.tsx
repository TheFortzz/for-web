/**
 * THEFORTZ — compact Active Lobby Game card (Join / Spectate).
 * Shown at the top of Stoat's real MemberSidebar.
 */
import { Show, createSignal, onMount } from "solid-js";
import { type Game, listGames } from "./api";

function launch(gameId: string, mode: "JOIN_GAME" | "SPECTATE_GAME") {
  try {
    window.parent.postMessage({ type: mode, gameId }, "*");
  } catch {
    /* noop */
  }
}

export function ActiveGameCard() {
  const [game, setGame] = createSignal<Game | null>(null);

  onMount(() => {
    listGames(1).then((g) => setGame(g[0] || null));
  });

  return (
    <Show when={game()}>
      {(g) => (
        <div
          style={{
            margin: "8px 10px",
            padding: "10px",
            "border-radius": "10px",
            background: "var(--md-sys-color-surface-container-highest, #19162c)",
            "border-bottom": "1px solid var(--md-sys-color-outline-variant, #2a1a4a)",
          }}
        >
          <div style={{ "font-weight": "700", "font-size": "12px", "margin-bottom": "2px" }}>
            Active Game
          </div>
          <div
            style={{
              "font-weight": "600",
              "font-size": "13px",
              overflow: "hidden",
              "text-overflow": "ellipsis",
              "white-space": "nowrap",
            }}
          >
            {g().title}
          </div>
          <div style={{ display: "flex", gap: "6px", "margin-top": "8px" }}>
            <button
              onClick={() => launch(g().id, "JOIN_GAME")}
              style={{
                flex: 1,
                padding: "6px",
                "border-radius": "8px",
                border: "none",
                cursor: "pointer",
                "font-weight": "700",
                "font-size": "12px",
                color: "#fff",
                background: "#a855f7",
              }}
            >
              Join
            </button>
            <button
              onClick={() => launch(g().id, "SPECTATE_GAME")}
              style={{
                flex: 1,
                padding: "6px",
                "border-radius": "8px",
                border: "1px solid var(--md-sys-color-outline-variant, #2a1a4a)",
                cursor: "pointer",
                "font-weight": "600",
                "font-size": "12px",
                color: "inherit",
                background: "transparent",
              }}
            >
              Spectate
            </button>
          </div>
        </div>
      )}
    </Show>
  );
}