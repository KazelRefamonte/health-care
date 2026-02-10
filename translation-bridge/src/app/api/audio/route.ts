import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const safeName = file.name?.replace(/[^a-zA-Z0-9_.-]/g, "_") || "audio.webm";
  const filename = `${crypto.randomUUID()}-${safeName}`;
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  const outputPath = path.join(uploadsDir, filename);

  await mkdir(uploadsDir, { recursive: true });
  await writeFile(outputPath, buffer);

  return NextResponse.json({
    url: `/uploads/${filename}`,
    mimeType: file.type || "audio/webm",
    size: file.size,
  });
}
