"use client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createWidgetsApi } from "@untitled/api-client";
import type { CustomWidgetInput } from "@untitled/logic/customWidgets";
import { http, restMessage } from "../../lib/api/rest";
import { isoDate } from "../../lib/dates";
import { qk } from "../../lib/query/keys";

/** Data layer for a person's own widgets: the board in Workspace and the card in chat read the same cache. */
const api = createWidgetsApi(http);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const useWidgets = () => useQuery({ queryKey: qk.widgets.all, queryFn: () => api.list(zone()), refetchInterval: 5 * 60_000 });

/** What a widget would show, while it is being put together. Null until the form is complete. */
export const useWidgetPreview = (input: CustomWidgetInput | null) =>
  useQuery({ queryKey: qk.widgets.preview(input), queryFn: () => api.preview(input!, zone()), enabled: input !== null, placeholderData: keepPreviousData, staleTime: 60_000, retry: false });

export function useWidgetActions(onError: (message: string) => void) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.widgets.all });
  const failed = (e: unknown) => onError(restMessage(e, "That didn’t work. Try again."));
  return {
    describe: useMutation({ mutationFn: (text: string) => api.describe(text), onError: failed }),
    save: useMutation({ mutationFn: ({ id, input }: { id?: string; input: CustomWidgetInput }): Promise<unknown> => (id ? api.change(id, input) : api.create(input)), onError: failed, onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api.remove(id), onError: failed, onSettled: refresh }),
    /** The ticked to-do stays on the widget, crossed out, until its next refresh: so it can be put back. */
    tick: useMutation({
      mutationFn: ({ id, done }: { id: string; done: boolean }) => http.post(`/api/v1/tasks/${encodeURIComponent(id)}/complete`, { done, today: isoDate() }),
      onError: failed,
      onSettled: () => qc.invalidateQueries({ queryKey: qk.tasks.all }),
    }),
  };
}
