import { savePlaybackProgress } from "@/lib/viewing-progress/actions";
import { validProgressSave, type ProgressSaveInput } from "@/lib/viewing-progress/model";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const input = body as ProgressSaveInput;
  if (!validProgressSave(input)) return Response.json({ ok: false }, { status: 400 });

  const result = await savePlaybackProgress(input);
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
