/**
 * THEFORTZ — route pages for the main server and per-game servers.
 */
import { Show, createSignal, onMount } from "solid-js";
import { useParams } from "@revolt/routing";
import GameChat from "./GameChat";
import { type Game, GLOBAL_ROOM_ID, gameRoomId, listGames } from "./api";

export function ThefortzPage() {
  return (
    <GameChat
      roomId={GLOBAL_ROOM_ID}
      title="thefortz"
      subtitle="The home of the THEFORTZ community"
    />
  );
}

export function GamePage() {
  const params = useParams<{ id: string }>();
  const [game, setGame] = createSignal<Game | null>(null);

  onMount(() => {
    listGames().then((games) => {
      setGame(games.find((g) => g.id === params.id) || null);
    });
  });

  return (
    <Show
      when={game()}
      fallback={
        <GameChat
          roomId={gameRoomId(params.id)}
          title="Game"
          subtitle="Loading game…"
        />
      }
    >
      {(g) => (
        <GameChat
          roomId={gameRoomId(g().id)}
          title={g().title}
          subtitle={g().creator ? `by ${g().creator}` : "Game server"}
        />
      )}
    </Show>
  );
}