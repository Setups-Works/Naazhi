import ClientOnly from "../../../components/app/ClientOnly";
import WorkspaceSwitch from "../../../components/app/WorkspaceSwitch";
import WidgetsBoard from "../../../features/widgets/WidgetsBoard";

export const metadata = {
  title: "Workspace — Naazhi",
  description: "Your own widgets, for this page and your phone’s home screen.",
};

export default function WorkspacePage() {
  return (
    <>
      <WorkspaceSwitch />
      <ClientOnly>
        <WidgetsBoard />
      </ClientOnly>
    </>
  );
}
