import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi health";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "Your day,",
    line2: "in two rings.",
    sub: "Steps, sleep and heart rate, compared with your usual.",
    chips: ["Steps", "Sleep", "Heart rate"],
  });
}
