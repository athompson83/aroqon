import { acceptPartnership } from "@/lib/hq";
import { intakePartnership } from "@/lib/partnership-intake";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return intakePartnership(request, process.env.HQ_PARTNERSHIP_INGEST_TOKEN, acceptPartnership);
}
