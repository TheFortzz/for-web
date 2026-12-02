import { Component, Match, Switch, createMemo } from "solid-js";

import { useClient } from "@revolt/client";
import { Navigate, useParams } from "@revolt/routing";

/**
 * Server home component
 */
export const ServerHome: Component = () => {
  const params = useParams();
  const client = useClient();
  const server = createMemo(() => {
    const c = client();
    if (!c) return undefined;
    let s = c.servers.get(params.server!);
    if (!s && params.server) {
      s = c.getOrCreateServer(params.server);
    }
    return s;
  });

  return (
    // TODO: port the nice fallback
    <Switch fallback="No channels!">
      <Match when={!server()}>
        <Navigate href={"/"} />
      </Match>
      <Match when={server().defaultChannel}>
        <Navigate href={`channel/${server().defaultChannel!.id}`} />
      </Match>
    </Switch>
  );
};
