import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createYouDoApi } from "@untitled/api-client";
import type { YouDoInput, YouDoOverview, YouDoRun } from "@untitled/logic/youdo";
import { router } from "expo-router";

import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

/** The same YouDo client the web uses (packages/api-client); only the HTTP adapter differs. */
const youDoApi = createYouDoApi(api);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Re-read now and then while it is on screen: they run by themselves. */
export const useYouDos = () => useQuery({ queryKey: qk.youdo, queryFn: youDoApi.overview, refetchInterval: 60_000 });
export const useYouDoRuns = (id: string) => useQuery({ queryKey: qk.youdoRuns(id), queryFn: () => youDoApi.runs(id) });

export const hasResult = (r: Pick<YouDoRun, "chat_id" | "note_id"> | null): r is YouDoRun => Boolean(r && (r.chat_id || r.note_id));
/** Opens the chat or note a run wrote into. */
export function openResult(r: Pick<YouDoRun, "chat_id" | "note_id">) {
  if (r.chat_id) router.navigate({ pathname: "/chat", params: { chat: r.chat_id } });
  else if (r.note_id) router.push({ pathname: "/note/[id]", params: { id: r.note_id } });
}

export function useYouDoActions(onError: (message: string) => void) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.youdo });
  const failed = (e: unknown) => onError(errorMessage(e, "That didn’t work. Try again."));
  return {
    describe: useMutation({ mutationFn: (text: string) => youDoApi.describe(text), onError: failed }),
    save: useMutation({
      mutationFn: ({ id, input }: { id?: string; input: YouDoInput }): Promise<{ enabled: boolean } | null> => (id ? youDoApi.change(id, input, zone()) : youDoApi.create(input, zone())),
      onError: failed,
      onSettled: refresh,
    }),
    toggle: useMutation({
      mutationFn: ({ id, on }: { id: string; on: boolean }) => youDoApi.setEnabled(id, on),
      onMutate: ({ id, on }) => qc.setQueryData<YouDoOverview>(qk.youdo, (o) => o && { ...o, items: o.items.map((y) => (y.id === id ? { ...y, enabled: on, problem: "" } : y)) }),
      onError: failed,
      onSettled: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => youDoApi.remove(id), onError: failed, onSettled: refresh }),
    run: useMutation({
      mutationFn: (id: string) => youDoApi.run(id),
      onError: failed,
      onSettled: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: ["chats"] }), qc.invalidateQueries({ queryKey: ["chat-messages"] }), qc.invalidateQueries({ queryKey: qk.notes })]),
    }),
  };
}
