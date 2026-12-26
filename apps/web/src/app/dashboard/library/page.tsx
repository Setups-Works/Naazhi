import { Suspense } from "react";
import ClientOnly from "../../../components/app/ClientOnly";
import LibraryView from "../../../components/app/LibraryView";

export const metadata = { title: "Library" };

export default function Page() {
  return (
    <ClientOnly>
      <Suspense>
        <LibraryView />
      </Suspense>
    </ClientOnly>
  );
}
