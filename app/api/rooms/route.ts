import { z } from "zod";
import { endpoint, input } from "../../../lib/api";
import { createLiveRoom, roomModeInfo } from "../../../lib/rooms";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => roomModeInfo(), 30);

export const POST = endpoint(async (req) => {
  const { label } = await input(
    req,
    z.object({ label: z.string().trim().max(120).default("Shared Agreement") }),
  );
  return createLiveRoom(label);
}, 10);
