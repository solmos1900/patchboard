import { isAuthenticated } from "@/lib/auth";
import { readDrawing } from "@/lib/notes-github";
import { errorResponse } from "@/lib/task";

type Params = { params: Promise<{ id: string; n: string }> };

/**
 * A feature review's drawing. An SVG can carry scripts, so the headers block
 * them and any outside loading, even when it's opened on its own.
 */
export async function GET(_request: Request, { params }: Params) {
  if (!(await isAuthenticated())) return new Response(null, { status: 401 });
  const { id, n } = await params;
  if (!/^[0-9a-f]{8}$/.test(id) || !/^[12]$/.test(n)) {
    return new Response(null, { status: 404 });
  }
  try {
    return new Response(new Uint8Array(await readDrawing(id, n)), {
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
