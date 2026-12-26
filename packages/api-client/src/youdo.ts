import type { YouDoInput, YouDoOverview, YouDoRun } from "@untitled/logic/youdo";
import type { Http } from "./index";

type Data<T> = { data: T };
const base = "/api/v1/youdo";
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** YouDo (automations), shared by the web and the phone app. */
export function createYouDoApi(http: Http) {
  const unwrap = async <T>(p: Promise<Data<T>>) => (await p).data;
  return {
    overview: () => unwrap(http.get<Data<YouDoOverview>>(base)),
    /** A sentence, turned into a filled-in form. Nothing is saved. */
    describe: (text: string) => unwrap(http.post<Data<YouDoInput>>(`${base}/describe`, { text })),
    /** `enabled` is false when it was saved paused because three are running already. */
    create: (input: YouDoInput, timeZone: string) => unwrap(http.post<Data<{ id: string; enabled: boolean }>>(base, { ...input, time_zone: timeZone })),
    change: (id: string, input: YouDoInput, timeZone: string) => unwrap(http.patch<Data<null>>(one(id), { change: input, time_zone: timeZone })),
    setEnabled: (id: string, enabled: boolean) => unwrap(http.patch<Data<null>>(one(id), { enabled })),
    remove: (id: string) => unwrap(http.delete<Data<null>>(one(id))),
    run: (id: string) => unwrap(http.post<Data<YouDoRun>>(`${one(id)}/run`, {})),
    runs: (id: string) => unwrap(http.get<Data<YouDoRun[]>>(`${one(id)}/runs`)),
  };
}
