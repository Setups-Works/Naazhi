"use client";
import { createYouDoApi } from "@untitled/api-client";
import type { YouDo, YouDoInput, YouDoOverview } from "@untitled/logic/youdo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http, restMessage } from "../../lib/api/rest";
import { qk } from "../../lib/query/keys";

/** Data layer for YouDo: the settings page and the card in chat read the same cache. */
const api = createYouDoApi(http);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Re-read now and then while it is on screen: they run by themselves. */
export const useYouDos = () => useQuery({ queryKey: qk.youdo.all, queryFn: api.overview, refetchInterval: 60_000 });
export const useYouDoRuns = (id: string, enabled: boolean) => useQuery({ queryKey: qk.youdo.runs(id), queryFn: () => api.runs(id), enabled });

export function useYouDoActions(onError: (message: string) => void) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.youdo.all });
  const failed = (e: unknown) => onError(restMessage(e, "That didn’t work. Try again."));
  const describe = useMutation({ mutationFn: (text: string) => api.describe(text), onError: failed });
  const save = useMutation({
    mutationFn: ({ id, input }: { id?: string; input: YouDoInput }): Promise<{ enabled: boolean } | null> => (id ? api.change(id, input, zone()) : api.create(input, zone())),
    onError: failed,
    onSettled: refresh,
  });
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api.setEnabled(id, on),
    onMutate: ({ id, on }) =>
      qc.setQueryData<YouDoOverview>(qk.youdo.all, (o) => o && { ...o, items: o.items.map((y): YouDo => (y.id === id ? { ...y, enabled: on, problem: "" } : y)) }),
    onError: failed,
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.remove(id), onError: failed, onSettled: refresh });
  const run = useMutation({
    mutationFn: (id: string) => api.run(id),
    onError: failed,
    onSettled: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: qk.chats.all }), qc.invalidateQueries({ queryKey: qk.notes.all })]),
  });
  return { describe, save, toggle, remove, run };
}
