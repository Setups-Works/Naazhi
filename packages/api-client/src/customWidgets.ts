import type { CustomWidgetInput, WidgetFeed } from "@untitled/logic/customWidgets";
import type { Http } from "./index";

type Data<T> = { data: T };
const base = "/api/v1/widgets";
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** Widgets a person puts together, shared by the web and the phone app. */
export function createWidgetsApi(http: Http) {
  const unwrap = async <T>(p: Promise<Data<T>>) => (await p).data;
  return {
    /** Every widget with what it shows now. The time zone decides what "today" is. */
    list: (timeZone: string) => unwrap(http.get<Data<WidgetFeed[]>>(`${base}?zone=${encodeURIComponent(timeZone)}`)),
    /** The same, with the phone's ready-made home-screen widgets first. */
    home: (timeZone: string) => unwrap(http.get<Data<WidgetFeed[]>>(`${base}?home=1&zone=${encodeURIComponent(timeZone)}`)),
    /** A sentence, turned into a filled-in widget. Nothing is saved. */
    describe: (text: string) => unwrap(http.post<Data<CustomWidgetInput>>(`${base}/describe`, { text })),
    preview: (input: CustomWidgetInput, timeZone: string) => unwrap(http.post<Data<WidgetFeed>>(`${base}/preview`, { ...input, time_zone: timeZone })),
    create: (input: CustomWidgetInput) => unwrap(http.post<Data<{ id: string }>>(base, input)),
    change: (id: string, input: CustomWidgetInput) => unwrap(http.patch<Data<null>>(one(id), input)),
    remove: (id: string) => unwrap(http.delete<Data<null>>(one(id))),
  };
}
