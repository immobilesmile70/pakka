import { endpoint } from "../../../../lib/api";
import {
  extractRoomToken,
  loadRoom,
  removeLiveRoom,
  requireAuthRole,
  serializeRoomForRole,
} from "../../../../lib/rooms";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  return endpoint(async () => {
    const { id } = await ctx.params;
    const url = new URL(req.url);
    const room = await loadRoom(id);
    if (url.searchParams.get("preview") === "1") {
      return {
        exists: true,
        id: room.id,
        label: room.label,
        phase: room.phase,
        version: room.version,
        seatBJoined: !!room.tokenHashB,
        locked: {
          a: !!room.submissionA,
          b: !!room.submissionB,
          aAt: room.submissionA?.lockedAt ?? null,
          bAt: room.submissionB?.lockedAt ?? null,
        },
      };
    }
    const role = requireAuthRole(room, extractRoomToken(req));
    return serializeRoomForRole(room, role);
  },
  { tier: "poll" },
  )(req);
}

export async function DELETE(req: Request, ctx: Ctx) {
  return endpoint(
    async () => {
      const { id } = await ctx.params;
      return removeLiveRoom(id, extractRoomToken(req));
    },
    { tier: "room" },
  )(req);
}
