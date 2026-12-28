import { MAX_SCREENSHOT_BYTES } from "./notes";

/** Browser only: downscale to a small JPEG (cheaper to store and to read). */
export async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  for (const [edge, quality] of [
    [1600, 0.85],
    [1400, 0.7],
    [1000, 0.6],
  ]) {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if ((data.length * 3) / 4 <= MAX_SCREENSHOT_BYTES) return data;
  }
  throw new Error("That image is too large.");
}
