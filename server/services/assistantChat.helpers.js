const MAX_MESSAGES = 8;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_TOTAL_LENGTH = 8000;
const ALLOWED_PAGES = new Set([
    "Dashboard", "Resume Analysis", "Job Description", "Skill Gap Analysis",
    "Preparation Plan", "Company Preparation", "Technical Question",
    "Mock Interviews", "Behavioral Question", "Performance", "Readiness Report",
]);

const validateAssistantChat = (body) => {
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
        return { error: `Send between 1 and ${MAX_MESSAGES} recent messages.` };
    }
    let totalLength = 0;
    const messages = [];
    for (const item of body.messages) {
        if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
            return { error: "The conversation contains an invalid message." };
        }
        const content = item.content.trim();
        if (!content || content.length > MAX_MESSAGE_LENGTH) {
            return { error: `Each message must contain 1 to ${MAX_MESSAGE_LENGTH} characters.` };
        }
        totalLength += content.length;
        messages.push({ role: item.role, content });
    }
    if (totalLength > MAX_TOTAL_LENGTH) return { error: "The recent conversation is too long. Start a new chat and try again." };
    if (messages[messages.length - 1].role !== "user") return { error: "The latest conversation message must be from you." };
    const requestedPage = typeof body.page === "string" ? body.page : "";
    return { messages, page: ALLOWED_PAGES.has(requestedPage) ? requestedPage : "the PrepMetric app" };
};

module.exports = { validateAssistantChat };
