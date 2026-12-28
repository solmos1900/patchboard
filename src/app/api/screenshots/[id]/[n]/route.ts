import { isAuthenticated } from "@/lib/auth";
import { readScreenshot } from "@/lib/notes-github";
import { errorResponse } from "@/lib/task";

type Params = { params: Promise<{ id: string; n: string }> };

/**
 * Screenshots live in a private repo. Checked here too: middleware skips any
 * path that ends in an image extension.
 */
export async function GET(_request: Request, { params }: Params) {
  if (!(await isAuthenticated())) return new Response(null, { status: 401 });
  const { id, n } = await params;
  if (!/^[0-9a-f]{8}$/.test(id) || !/^[1-4]$/.test(n)) {
    return new Response(null, { status: 404 });
  }
  try {
    return new Response(new Uint8Array(await readScreenshot(id, n)), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
