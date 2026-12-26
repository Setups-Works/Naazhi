import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi automations";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "Ask once.",
    line2: "It runs on time.",
    sub: "YouDo automations, written in plain words.",
    chips: ["Morning brief", "Weekly review", "Email"],
  });
}
