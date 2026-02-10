import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const conversationId = searchParams.get("conversationId") ?? undefined;

  if (!query) {
    return NextResponse.json([]);
  }

  const results = await prisma.message.findMany({
    where: {
      conversationId,
      OR: [
        { originalText: { contains: query, mode: "insensitive" } },
        { translatedText: { contains: query, mode: "insensitive" } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json(results);
}
