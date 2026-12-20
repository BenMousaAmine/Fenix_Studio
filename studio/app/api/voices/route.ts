import { listVoices } from "@/lib/voice";

export async function GET(): Promise<Response> {
  return Response.json(await listVoices());
}
