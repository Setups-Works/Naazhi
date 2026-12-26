import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi sub chats";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "Ask on the side.",
    line2: "Keep your place.",
    sub: "Branch an AI conversation from any answer.",
    chips: ["Branch", "Follow", "Return"],
  });
}
