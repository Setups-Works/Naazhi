"use client";
import { Icon as FA } from "@/components/ui/Icon";
import { faStop } from "@fortawesome/free-solid-svg-icons";

/** Above the composer while an answer is being written. */
export default function StopReply({ onStop }: { onStop: () => void }) {
  return (
    <div className="flex justify-center pb-2">
      <button type="button" className="btn btn-secondary btn-sm" onClick={onStop}>
        <FA icon={faStop} /> Stop
      </button>
    </div>
  );
}
