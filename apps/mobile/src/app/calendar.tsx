import { Redirect } from "expo-router";

/** Calendar lives next to To-do in one tab; links to `/calendar` land on its page. */
export default function CalendarRoute() {
  return <Redirect href={{ pathname: "/todo", params: { view: "calendar" } }} />;
}
