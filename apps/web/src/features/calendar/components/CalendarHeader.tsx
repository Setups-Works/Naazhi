"use client";

import { Icon as FA } from "@/components/ui/Icon";
import { faChevronLeft, faChevronRight, faListCheck, faPlus } from "@fortawesome/free-solid-svg-icons";
import { Tabs, TabsList, TabsTrigger } from "../../../components/ui/Tabs";
import PageHeader from "../../../components/app/PageHeader";
import { CALENDAR_VIEWS, type CalendarViewMode } from "../types";

export default function CalendarHeader({
  title,
  viewMode,
  showTasks,
  onViewChange,
  onToggleTasks,
  onToday,
  onPrev,
  onNext,
  onNewEvent,
}: {
  title: string;
  viewMode: CalendarViewMode;
  showTasks: boolean;
  onViewChange: (mode: CalendarViewMode) => void;
  onToggleTasks: () => void;
  onToday: () => void;
  onPrev: () => void;
  onNext: () => void;
  onNewEvent: () => void;
}) {
  const step = "grid size-9 shrink-0 cursor-pointer place-items-center rounded-ctl text-[13px] text-fg-muted transition-colors duration-(--control) hover:bg-hover hover:text-fg";
  return (
    <div className="mb-4">
      <PageHeader
        title={title}
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={onNewEvent}>
            <FA icon={faPlus} />
            <span>New event</span>
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-0.5">
          <button type="button" className={step} aria-label="Previous period" onClick={onPrev}>
            <FA icon={faChevronLeft} />
          </button>
          <button
            type="button"
            className="h-9 cursor-pointer rounded-ctl border border-line px-3.5 text-[13.5px] font-medium transition-colors duration-(--control) hover:bg-hover"
            onClick={onToday}
          >
            Today
          </button>
          <button type="button" className={step} aria-label="Next period" onClick={onNext}>
            <FA icon={faChevronRight} />
          </button>
        </div>

        <Tabs value={viewMode} onValueChange={(v) => onViewChange(v as CalendarViewMode)} className="ml-auto max-[560px]:order-last max-[560px]:ml-0 max-[560px]:w-full">
          <TabsList aria-label="Calendar view" className="inline-flex gap-0.5 rounded-ctl bg-hover p-0.5 max-[560px]:flex">
            {CALENDAR_VIEWS.map((v) => (
              <TabsTrigger
                key={v.id}
                value={v.id}
                className="h-8 cursor-pointer rounded-tab px-3 max-[560px]:flex-1 text-[13px] font-medium text-fg-muted transition-colors duration-(--control) hover:text-fg data-[state=active]:bg-raised data-[state=active]:text-fg data-[state=active]:shadow-e1"
              >
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <button
          type="button"
          onClick={onToggleTasks}
          title="To-dos that have a due date"
          className="inline-flex h-9 cursor-pointer max-[560px]:ml-auto items-center gap-2 rounded-ctl border border-line px-3 text-[13px] font-medium text-fg-muted transition-colors duration-(--control) hover:bg-hover"
        >
          <FA icon={faListCheck} className="text-[12px]" />
          <span className="max-[700px]:sr-only">{showTasks ? "Hide to-dos" : "Show to-dos"}</span>
        </button>
      </div>
    </div>
  );
}
