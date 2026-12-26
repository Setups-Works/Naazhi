import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi widgets";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "Say it once,",
    line2: "see it all day.",
    sub: "Home screen widgets made with a sentence.",
    chips: ["Meetings", "To-dos", "Notes", "Health"],
  });
}
