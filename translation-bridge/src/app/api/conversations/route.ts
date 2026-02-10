import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const conversations = await prisma.conversation.findMany({
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json(conversations);
}

export async function POST(request: Request) {
  const body = (await request.json()) as { title?: string };

  const conversation = await prisma.conversation.create({
    data: {
      title: body.title?.trim() || "Untitled Conversation",
    },
  });

  return NextResponse.json(conversation);
}
