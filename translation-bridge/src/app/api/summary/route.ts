import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { summarizeConversation } from "@/lib/openai";

export const runtime = "nodejs";

type SummaryPayload = {
  conversationId: string;
};

export async function POST(request: Request) {
  const body = (await request.json()) as SummaryPayload;

  if (!body.conversationId) {
    return NextResponse.json({ error: "Missing conversationId" }, { status: 400 });
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: body.conversationId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (!conversation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const logText = conversation.messages
    .map(
      (message: {
        role: string;
        senderLang: string;
        targetLang: string;
        originalText: string;
        translatedText: string;
      }) =>
        `[${message.role.toUpperCase()}] (${message.senderLang} -> ${message.targetLang}) ${message.originalText} || ${message.translatedText}`
    )
    .join("\n");

  let summary = "";
  let warning: string | undefined;
  try {
    summary = await summarizeConversation(logText);
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Missing OPENAI_API_KEY")) {
      warning = "Summary unavailable: missing OPENAI_API_KEY";
      summary = "Summary unavailable. Add OPENAI_API_KEY to enable clinical summaries.";
    } else {
      return NextResponse.json({ error: "Summary failed" }, { status: 500 });
    }
  }

  const updated = await prisma.conversation.update({
    where: { id: body.conversationId },
    data: { summary },
  });

  return NextResponse.json({ ...updated, warning });
}
