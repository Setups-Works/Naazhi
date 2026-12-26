"use client";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";
import { Icon as FA } from "@/components/ui/Icon";
import DragHandle from "./DragHandle";
import { HOME_COLUMNS, type HomeColumn, type useHomeLayout } from "./useHomeLayout";

const NAMES: Record<string, string> = { today: "Your day", recent: "Jump back in", journal: "Journal", health: "Health", reader: "Reader", insights: "Personality insights" };

/** Home while it is being arranged: every section as one short row to drag, or to hide. Kept on this device. */
export default function EditHome({ home }: { home: ReturnType<typeof useHomeLayout> }) {
  const { layout, hidden, dragging, handleProps, toggleHidden } = home;
  return (
    <section aria-label="Edit Home" className="mt-6">
      <p className="m-0 mb-3 text-[14px] text-fg-muted">Drag a section to move it, or hide what you don’t use. This is saved on this device.</p>
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-[18px] max-[900px]:grid-cols-1 max-[900px]:gap-2">
        {(Object.keys(HOME_COLUMNS) as HomeColumn[]).map((col) => (
          <div key={col} data-home-col={col} className="flex min-w-0 flex-col gap-2">
            {layout[col].map((id) => {
              const off = hidden.includes(id);
              return (
                <div key={id} data-drag-id={id} data-dragging={dragging === id} className="flex min-h-13 items-center gap-2 rounded-r3 border bg-raised px-2.5 data-[dragging=true]:relative data-[dragging=true]:z-10 data-[dragging=true]:shadow-e3">
                  <DragHandle label={NAMES[id] ?? id} {...handleProps(id)} />
                  <span className={`flex-1 text-[14.5px] font-medium ${off ? "text-fg-faint" : "text-fg"}`}>{NAMES[id] ?? id}</span>
                  <button type="button" aria-pressed={!off} aria-label={`Show ${NAMES[id] ?? id}`} onClick={() => toggleHidden(id)} className="chip cursor-pointer">
                    <FA icon={off ? faEyeSlash : faEye} className="text-[12px]" /> {off ? "Hidden" : "Shown"}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
