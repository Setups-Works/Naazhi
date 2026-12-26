import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi ai research";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "It thinks",
    line2: "before it answers.",
    sub: "Think longer, web search and sources you can check.",
    chips: ["Quick", "Think longer", "Research"],
  });
}
