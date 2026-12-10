const { replyToPrepMetricAssistant } = require("../services/gemini.service");
const { validateAssistantChat } = require("../services/assistantChat.helpers");

const chat = async(req, res) => {
    const validation = validateAssistantChat(req.body);
    if (validation.error) return res.status(400).json({ message: validation.error });
    try {
        const reply = await replyToPrepMetricAssistant(validation);
        return res.json({ reply });
    } catch (error) {
        const notConfigured = error.code === "AI_NOT_CONFIGURED";
        console.error("PrepMetric assistant request failed.");
        return res.status(notConfigured ? 503 : 502).json({ message: notConfigured ? "The PrepMetric assistant is unavailable until the server Gemini key is configured." : "The assistant could not respond right now. Please try again." });
    }
};

module.exports = { chat };
