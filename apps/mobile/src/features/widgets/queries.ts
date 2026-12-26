import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { completeTask, createWidgetsApi } from "@untitled/api-client";
import type { CustomWidgetInput } from "@untitled/logic/customWidgets";
import { useEffect, useState } from "react";

import { requestReplan } from "@/features/notifications/useNotificationSync";
import { syncWidgets } from "./sync";
import { api, errorMessage } from "@/lib/api";
import { isoDate, timeOf } from "@/lib/dates";
import { qk } from "@/lib/queryKeys";

/** The same widget client the web uses (packages/api-client); only the HTTP adapter differs. */
const widgetsApi = createWidgetsApi(api);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** How a widget writes a clock time: the person's 12 or 24 hour choice. */
export const WIDGET_WORDS = { time: (d: Date) => timeOf(d.toISOString()) };

/** The time, renewed every half minute, so a meeting that is over leaves the board by itself. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export const useWidgets = () => useQuery({ queryKey: qk.widgets, queryFn: () => widgetsApi.list(zone()), refetchInterval: 5 * 60_000 });

/** What a widget would show, before it is saved. Null until the form is complete. */
export const useWidgetPreview = (input: CustomWidgetInput | null) =>
  useQuery({ queryKey: qk.widgetPreview(input), queryFn: () => widgetsApi.preview(input!, zone()), enabled: input !== null, placeholderData: keepPreviousData, staleTime: 60_000, retry: false });

export function useWidgetActions(onError: (message: string) => void) {
  const qc = useQueryClient();
  /** The home screen shows the same widgets: hand them over as soon as one changed. */
  const refresh = () => {
    void syncWidgets({ force: true }).catch(() => undefined);
    return qc.invalidateQueries({ queryKey: qk.widgets });
  };
  const failed = (e: unknown) => onError(errorMessage(e, "That didn’t work. Try again."));
  return {
    describe: useMutation({ mutationFn: (text: string) => widgetsApi.describe(text), onError: failed }),
    save: useMutation({ mutationFn: ({ id, input }: { id?: string; input: CustomWidgetInput }): Promise<unknown> => (id ? widgetsApi.change(id, input) : widgetsApi.create(input)), onError: failed, onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => widgetsApi.remove(id), onError: failed, onSettled: refresh }),
    /** The ticked to-do stays on the board, crossed out, until its next refresh: so it can be put back. */
    tick: useMutation({
      mutationFn: ({ id, done }: { id: string; done: boolean }) => completeTask(api, id, { done, today: isoDate() }),
      onError: failed,
      onSettled: () => {
        requestReplan();
        void syncWidgets({ force: true }).catch(() => undefined);
        return qc.invalidateQueries({ queryKey: qk.tasks });
      },
    }),
  };
}
