/**
 * THEFORTZ — auto-authentication.
 * Removes the Stoat login page: when thefortz.me sends its session via
 * postMessage, we provision (once) a real Stoat account for that thefortz user
 * (username = thefortz username), persist the Stoat session, and boot straight
 * into the app. Falls back to the normal login page if provisioning fails.
 */
import { JSX, Show, createSignal, onCleanup, onMount } from "solid-js";

import { useClient } from "@revolt/client";
import { LoadingScreen } from "@revolt/ui";

type FortzAuth = {
  userId: string | null;
  username: string | null;
  avatar: string | null;
  loggedIn: boolean;
};

type StoatSession = {
  _id: string;
  token: string;
  userId: string;
  cachedName?: string;
  cachedAvatar?: string;
  valid: true;
};

const KEY = "thefortz_stoat_account"; // { userId, email, password, session }

type Stored = {
  userId: string;
  email: string;
  password: string;
  session: StoatSession;
};

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function writeStored(v: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* noop */
  }
}

function authHasSession(userId: string): boolean {
  try {
    const raw = localStorage.getItem("auth");
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      session?: { userId?: string; valid?: boolean };
    };
    return (
      parsed.session?.valid === true && parsed.session?.userId === userId
    );
  } catch {
    return false;
  }
}

function writeAuthSession(session: StoatSession) {
  try {
    localStorage.setItem(
      "auth",
      JSON.stringify({ session, saved: [] }),
    );
  } catch {
    /* noop */
  }
}

function randomPassword(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return (
    "Tf-" +
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  );
}

async function provision(
  client: ReturnType<typeof useClient> extends () => infer C ? C : never,
  fortz: FortzAuth,
): Promise<Stored> {
  const userId = fortz.userId!;
  const email = `${userId}@thefortz.me`;

  // reuse an existing account if we made one before
  const existing = readStored();
  const password =
    existing && existing.userId === userId ? existing.password : randomPassword();

  // create the account (ignore "already exists")
  try {
    await client.account.create({ email, password } as never);
  } catch {
    /* may already exist — continue to login */
  }

  const data = (await client.api.post("/auth/session/login", {
    email,
    password,
  })) as {
    _id: string;
    token: string;
    userId?: string;
    user_id?: string;
  };

  const session: StoatSession = {
    _id: data._id,
    token: data.token,
    userId: data.userId ?? data.user_id ?? userId,
    cachedName: fortz.username ?? undefined,
    cachedAvatar: fortz.avatar ?? undefined,
    valid: true,
  };

  const stored: Stored = { userId, email, password, session };
  writeStored(stored);
  writeAuthSession(session);
  return stored;
}

export function AutoAuthGate(props: { children?: JSX.Element }) {
  const client = useClient();
  const [ready, setReady] = createSignal(false);

  onMount(() => {
    // Standalone (not embedded) — no thefortz.me parent, use normal flow.
    if (window.parent === window) {
      setReady(true);
      return;
    }

    let handled = false;

    const finish = () => {
      if (handled) return;
      handled = true;
      setReady(true);
    };

    const onMessage = async (event: MessageEvent) => {
      const data = event.data as
        | ({ type?: string } & Partial<FortzAuth>)
        | null;
      if (!data || data.type !== "thefortz-auth") return;
      if (!data.loggedIn || !data.userId) {
        finish();
        return;
      }

      const fortz: FortzAuth = {
        userId: data.userId,
        username: data.username ?? null,
        avatar: data.avatar ?? null,
        loggedIn: true,
      };

      // Already provisioned and booted with this session?
      const stored = readStored();
      if (stored && stored.userId === fortz.userId) {
        if (authHasSession(fortz.userId)) {
          finish();
        } else {
          writeAuthSession(stored.session);
          location.reload();
        }
        return;
      }

      try {
        await provision(client, fortz);
        location.reload();
      } catch {
        // provisioning failed (captcha/verification) — fall back to login
        finish();
      }
    };

    window.addEventListener("message", onMessage);
    onCleanup(() => window.removeEventListener("message", onMessage));

    // Ask the parent for the session.
    try {
      window.parent.postMessage({ type: "thefortz-request-auth" }, "*");
    } catch {
      /* noop */
    }

    // If the parent never answers, fall back to the normal flow.
    setTimeout(finish, 4000);
  });

  return (
    <Show when={ready()} fallback={<LoadingScreen isStoat />}>
      {props.children}
    </Show>
  );
}