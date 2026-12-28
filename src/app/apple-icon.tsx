import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// The logo in docs/logo.svg, square because iOS rounds the corners itself.
const ART = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="180" height="180">',
  '<rect width="1024" height="1024" fill="#0f766e"/>',
  '<rect x="200" y="216" width="288" height="580" rx="64" fill="#eef3f7" opacity=".42"/>',
  '<rect x="536" y="216" width="288" height="256" rx="64" fill="#eef3f7" opacity=".42"/>',
  '<g transform="rotate(8 684 660)">',
  '<rect x="532" y="520" width="312" height="290" rx="64" fill="#eef3f7"/>',
  '<path d="M606 668 L664 724 L772 612" fill="none" stroke="#0f766e" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"/>',
  '</g>',
  "</svg>",
].join("");

export default function AppleIcon() {
  return new ImageResponse(
    (
      <img alt="" width={180} height={180} src={`data:image/svg+xml,${encodeURIComponent(ART)}`} />
    ),
    size,
  );
}
