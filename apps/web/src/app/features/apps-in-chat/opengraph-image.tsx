import { ogCard, OG_SIZE } from "../../../lib/ogCard";

export const alt = "Naazhi apps in chat";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogCard({
    line1: "Your apps,",
    line2: "beside the message box.",
    sub: "Google and Zoho, right in the chat.",
    chips: ["Gmail", "Calendar", "Drive", "Zoho"],
  });
}
