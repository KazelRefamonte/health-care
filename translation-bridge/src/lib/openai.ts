const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!OPENAI_API_KEY) {
  console.warn("OPENAI_API_KEY is not set. Translation and summary will fail.");
}

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

async function openAIChat(messages: ChatMessage[]) {
  if (!OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages,
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI error: ${errorText}`);
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
  };

  return data.choices[0]?.message?.content?.trim() ?? "";
}

export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string
) {
  const systemPrompt =
    "You are a medical translation assistant. Translate the text accurately, preserving clinical meaning and medical terms.";
  const userPrompt = `Translate from ${sourceLang} to ${targetLang}:\n\n${text}`;

  return openAIChat([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]);
}

export async function summarizeConversation(conversationText: string) {
  const systemPrompt =
    "You are a clinical summarization assistant. Produce a concise summary and explicitly list symptoms, diagnoses, medications, and follow-up actions.";
  const userPrompt = `Conversation log:\n\n${conversationText}\n\nReturn a structured summary with short bullets.`;

  return openAIChat([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]);
}
