import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";

/** The session as a Cookie header, for pictures that come from our own signed-in routes. Null until it is read, or when signed out. */
export function useSessionCookie(): string | null {
  const [cookie, setCookie] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.resolve(authClient?.getCookie())
      .then((c) => live && setCookie(c || null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return cookie;
}
