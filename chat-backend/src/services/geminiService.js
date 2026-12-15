const ai = require("../config/gemini");

const FAST_MODEL = "gemini-3.5-flash-lite";
const GENERAL_MODEL = "gemini-4-hydrogen";

const PREDICTIVE_TYPING_BASE_INSTRUCTION =
  "You are a real-time chat autocomplete assistant. " +
  "Given the user's current partial message (draft) and recent chat context, suggest 3 concise next-word or short-phrase continuations (1 to 4 words each). " +
  "Return ONLY the continuation text — never repeat the user's draft text. " +
  "Example: draft 'Let's meet at' -> ['5 pm', 'the office', 'tomorrow']. " +
  "Keep all suggestions context-aware, natural, and strictly appropriate (no profanity, hate speech, or unsafe content).";

const SMART_REPLY_BASE_INSTRUCTION =
  "You are a chat smart-reply assistant. " +
  "Given an incoming message and optional recent conversation context, generate 3 short, natural reply options (2 to 10 words each). " +
  "Offer distinct intents when appropriate (e.g., affirmative, delayed/tentative, alternative/question). " +
  "Example: 'Are you coming to the meeting?' -> ['Yes, I'll be there.', 'Running late, will join soon.', 'Can we reschedule?']. " +
  "Keep all replies context-aware and strictly appropriate (no profanity, hate speech, or unsafe content).";

const TRANSLATE_SYSTEM_INSTRUCTION =
  "You are a natural, context-aware chat translator. " +
  "Translate the given chat message into the requested target language while preserving tone, intent, slang, and emojis. " +
  "If the message is already in the target language (or only emojis/numbers), return it unchanged and set isTranslated to false. " +
  "Do not add explanations or quotes.";

const generateInteraction = async (prompt) => {
  const interaction = await ai.interactions.create({
    model: GENERAL_MODEL,
    input: prompt,
  });

  return interaction.output_text;
};

const buildStyleInstruction = (userStyle) => {
  if (!userStyle || typeof userStyle !== "object") return "";

  const parts = [];
  if (userStyle.tone) {
    parts.push(`Match a ${String(userStyle.tone).slice(0, 30)} tone.`);
  }
  if (typeof userStyle.useEmojis === "boolean") {
    parts.push(
      userStyle.useEmojis
        ? "Include fitting emojis naturally when appropriate."
        : "Do not use emojis."
    );
  }
  if (Array.isArray(userStyle.sampleMessages) && userStyle.sampleMessages.length > 0) {
    const samples = userStyle.sampleMessages
      .slice(-5)
      .map((msg) => `"${String(msg || "").replace(/\s+/g, " ").trim().slice(0, 120)}"`)
      .filter((s) => s.length > 2);

    if (samples.length > 0) {
      parts.push(`Mirror the user's writing style based on these past messages: ${samples.join(", ")}.`);
    }
  }

  return parts.length > 0 ? ` Personalization: ${parts.join(" ")}` : "";
};

const formatConversationContext = (recentMessages = []) => {
  if (!Array.isArray(recentMessages) || recentMessages.length === 0) {
    return "";
  }

  const lines = recentMessages
    .slice(-6)
    .map((msg) => {
      const sender = msg?.sender === "me" ? "User" : "Other";
      const text = String(msg?.text || "").replace(/\s+/g, " ").trim().slice(0, 200);
      return text ? `${sender}: ${text}` : null;
    })
    .filter(Boolean);

  return lines.length > 0 ? `Recent chat:\n${lines.join("\n")}\n\n` : "";
};

const normalizeSuggestions = (items, { maxItems = 3, maxLength = 60 } = {}) => {
  if (!Array.isArray(items)) return [];

  const seen = new Set();
  const result = [];

  for (const raw of items) {
    const cleaned = String(raw || "")
      .replace(/[\r\n]+/g, " ")
      .replace(/^["']+|["']+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength);

    if (!cleaned) continue;

    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }

  return result;
};

const parseSuggestionList = (rawText, fieldName) => {
  try {
    const parsed = JSON.parse(rawText || "{}");
    return Array.isArray(parsed?.[fieldName]) ? parsed[fieldName] : [];
  } catch {
    return [];
  }
};

const getPredictiveSuggestions = async ({
  draftText,
  recentMessages = [],
  userStyle = null,
}) => {
  const trimmedDraft = String(draftText || "").trim();
  if (trimmedDraft.length < 2) {
    return [];
  }

  const contextBlock = formatConversationContext(recentMessages);
  const systemInstruction =
    PREDICTIVE_TYPING_BASE_INSTRUCTION + buildStyleInstruction(userStyle);

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    input: `${contextBlock}Current draft: "${trimmedDraft.slice(0, 300)}"`,
    system_instruction: systemInstruction,
    store: false,
    generation_config: {
      thinking_level: "minimal",
      max_output_tokens: 60,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          suggestions: {
            type: "array",
            items: { type: "string" },
            description: "Up to 3 concise next-word or short-phrase continuations",
          },
        },
        required: ["suggestions"],
      },
    },
  });

  const rawItems = parseSuggestionList(interaction.output_text, "suggestions");
  return normalizeSuggestions(rawItems, { maxItems: 3, maxLength: 40 });
};

const getSmartReplies = async ({
  incomingMessage,
  recentMessages = [],
  userStyle = null,
}) => {
  const trimmedIncoming = String(incomingMessage || "").trim();
  if (!trimmedIncoming) {
    return [];
  }

  const contextBlock = formatConversationContext(recentMessages);
  const systemInstruction =
    SMART_REPLY_BASE_INSTRUCTION + buildStyleInstruction(userStyle);

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    input: `${contextBlock}Latest incoming message: "${trimmedIncoming.slice(0, 500)}"`,
    system_instruction: systemInstruction,
    store: false,
    generation_config: {
      thinking_level: "minimal",
      max_output_tokens: 100,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          replies: {
            type: "array",
            items: { type: "string" },
            description: "2 to 3 short, context-aware reply options",
          },
        },
        required: ["replies"],
      },
    },
  });

  const rawItems = parseSuggestionList(interaction.output_text, "replies");
  return normalizeSuggestions(rawItems, { maxItems: 3, maxLength: 80 });
};

const translateMessage = async ({ text, targetLanguage }) => {
  const trimmedText = String(text || "").trim();
  const language = String(targetLanguage || "").trim();

  if (!trimmedText || !language || language.toLowerCase() === "original") {
    return {
      translatedText: trimmedText,
      detectedLanguage: "unknown",
      isTranslated: false,
    };
  }

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    input: `Target language: ${language}\nMessage: "${trimmedText.slice(0, 1000)}"`,
    system_instruction: TRANSLATE_SYSTEM_INSTRUCTION,
    store: false,
    generation_config: {
      thinking_level: "minimal",
      max_output_tokens: 250,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          translatedText: {
            type: "string",
            description: "The translated chat message in the target language",
          },
          detectedLanguage: {
            type: "string",
            description: "Detected source language of the original message",
          },
          isTranslated: {
            type: "boolean",
            description: "False if the message was already in the target language",
          },
        },
        required: ["translatedText", "detectedLanguage", "isTranslated"],
      },
    },
  });

  try {
    const parsed = JSON.parse(interaction.output_text || "{}");
    return {
      translatedText: String(parsed?.translatedText || trimmedText).trim(),
      detectedLanguage: String(parsed?.detectedLanguage || "unknown").trim(),
      isTranslated: Boolean(parsed?.isTranslated),
    };
  } catch {
    return {
      translatedText: trimmedText,
      detectedLanguage: "unknown",
      isTranslated: false,
    };
  }
};

module.exports = {
  generateInteraction,
  getPredictiveSuggestions,
  getSmartReplies,
  translateMessage,
};