import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { translateText } from "@/lib/openai";

export const runtime = "nodejs";

type MessagePayload = {
  conversationId: string;
  role: "doctor" | "patient";
  senderLang: string;
  targetLang: string;
  text: string;
  audioUrl?: string | null;
};

export async function POST(request: Request) {
  const body = (await request.json()) as MessagePayload;
  const trimmed = body.text?.trim() ?? "";

  if (!body.conversationId || !body.role || !body.senderLang || !body.targetLang) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  let translatedText = "";
  let warning: string | undefined;
  try {
    translatedText = trimmed
      ? await translateText(trimmed, body.senderLang, body.targetLang)
      : "";
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Missing OPENAI_API_KEY")) {
      warning = "Translation unavailable: missing OPENAI_API_KEY";
      translatedText = trimmed || "";
    } else {
      return NextResponse.json({ error: "Translation failed" }, { status: 500 });
    }
  }

  const message = await prisma.message.create({
    data: {
      conversationId: body.conversationId,
      role: body.role,
      senderLang: body.senderLang,
      targetLang: body.targetLang,
      originalText: trimmed || "(audio clip)",
      translatedText,
      audioUrl: body.audioUrl ?? null,
    },
  });

  await prisma.conversation.update({
    where: { id: body.conversationId },
    data: { updatedAt: new Date() },
  });

  return NextResponse.json({ ...message, warning });
}
