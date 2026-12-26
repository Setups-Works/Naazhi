import { Suspense } from "react";
import ClientOnly from "../../../components/app/ClientOnly";
import NotesView from "../../../components/app/NotesView";

export default function Page() {
  return (
    <ClientOnly>
      <Suspense>
        <NotesView />
      </Suspense>
    </ClientOnly>
  );
}
