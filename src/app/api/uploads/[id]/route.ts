import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const up = await prisma.upload.findUnique({ where: { id } });
  if (!up) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(up.data), {
    headers: {
      "Content-Type": up.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
