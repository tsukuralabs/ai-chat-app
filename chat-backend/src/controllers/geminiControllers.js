const {
  generateInteraction,
  getPredictiveSuggestions,
  getSmartReplies,
} = require("../services/geminiService");

const askGemini = async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();

    if (!prompt) {
      return res.status(400).json({
        success: false,
        message: "Prompt is required",
      });
    }

    const reply = await generateInteraction(prompt);

    return res.status(200).json({
      success: true,
      reply,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to generate Gemini response",
      error: error.message,
    });
  }
};

const predictTyping = async (req, res) => {
  try {
    const draftText = String(req.body?.draftText || "");
    const recentMessages = Array.isArray(req.body?.recentMessages)
      ? req.body.recentMessages
      : [];
    const userStyle =
      req.body?.userStyle && typeof req.body.userStyle === "object"
        ? req.body.userStyle
        : null;

    // Return empty array cleanly while the user has typed fewer than 2 characters
    if (draftText.trim().length < 2) {
      return res.status(200).json({
        success: true,
        suggestions: [],
      });
    }

    const suggestions = await getPredictiveSuggestions({
      draftText,
      recentMessages,
      userStyle,
    });

    return res.status(200).json({
      success: true,
      suggestions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to generate predictive typing suggestions",
      error: error.message,
    });
  }
};

const smartReplies = async (req, res) => {
  try {
    const incomingMessage = String(req.body?.incomingMessage || "").trim();
    const recentMessages = Array.isArray(req.body?.recentMessages)
      ? req.body.recentMessages
      : [];
    const userStyle =
      req.body?.userStyle && typeof req.body.userStyle === "object"
        ? req.body.userStyle
        : null;

    if (!incomingMessage) {
      return res.status(400).json({
        success: false,
        message: "incomingMessage is required",
      });
    }

    const replies = await getSmartReplies({
      incomingMessage,
      recentMessages,
      userStyle,
    });

    return res.status(200).json({
      success: true,
      replies,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to generate smart replies",
      error: error.message,
    });
  }
};

const translateChatMessage = async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    const targetLanguage = String(req.body?.targetLanguage || "").trim();

    if (!text || !targetLanguage) {
      return res.status(400).json({
        success: false,
        message: "Both text and targetLanguage are required",
      });
    }

    const result = await translateMessage({ text, targetLanguage });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to translate message",
      error: error.message,
    });
  }
};

module.exports = {
  askGemini,
  predictTyping,
  smartReplies,
  translateChatMessage,
};