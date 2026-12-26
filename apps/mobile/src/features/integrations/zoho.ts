import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { mobileEnv } from "@/config/env";
import { api } from "@/lib/api";
import { openWeb } from "@/lib/webSheet";

/** Zoho for the phone: Settings and the list in chat share the status and the way to sign in. Tokens stay on our server. */
export type ZohoStatus = { configured: boolean; connected: boolean; label: string | null; services: string[] };
export const ZOHO_KEY = ["zoho", "status"] as const;

/** What a first sign-in from chat asks for: the services tried on live accounts. Settings has the full choice. */
export const ZOHO_START = ["mail", "calendar", "cliq", "crm", "books", "expense", "desk"];

export function useZohoStatus() {
  const qc = useQueryClient();
  // Coming back from Zoho's page, the status is read again.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && void qc.invalidateQueries({ queryKey: ZOHO_KEY }));
    return () => sub.remove();
  }, [qc]);
  return useQuery({ queryKey: ZOHO_KEY, queryFn: async () => (await api.get<{ data: ZohoStatus }>("/api/v1/integrations/zoho")).data });
}

/** Opens Zoho's own page in a sheet; when it sends the person back to Naazhi's Settings the sheet closes and the status is read again. */
export function useConnectZoho() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (services: string[]) => {
      const { data } = await api.post<{ data: { url: string } }>("/api/v1/integrations/zoho/start", { services });
      openWeb(data.url, {
        title: "Zoho",
        closeOn: (u) => !!mobileEnv.apiBaseUrl && u.startsWith(mobileEnv.apiBaseUrl) && /\/settings\/zoho/.test(u),
        onClose: () => void qc.invalidateQueries({ queryKey: ZOHO_KEY }),
      });
    },
  });
}
