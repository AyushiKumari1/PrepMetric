const TOPICS = ["All Topics", "JavaScript", "React", "Node.js", "MongoDB", "Data Structures", "System Design"];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];

const validateSessionOptions = ({ topic, difficulty }) => {
    if (!TOPICS.includes(topic)) return "Choose a supported technical topic.";
    if (!DIFFICULTIES.includes(difficulty)) return "Choose Easy, Medium, or Hard difficulty.";
    return null;
};

const normalizeTechnicalEvaluation = (parsed, evaluatedAt = new Date()) => {
    const validAssessments = ["correct", "partially_correct", "incorrect"];
    if (!parsed || !Number.isInteger(parsed.score) || parsed.score < 0 || parsed.score > 100 || !validAssessments.includes(parsed.assessment) || typeof parsed.feedback !== "string" || typeof parsed.explanation !== "string" || !Array.isArray(parsed.strengths) || !Array.isArray(parsed.improvements)) {
        throw new Error("Evaluation service returned an incomplete result");
    }
    return {
        score: parsed.score,
        assessment: parsed.assessment,
        feedback: parsed.feedback.slice(0, 1200),
        explanation: parsed.explanation.slice(0, 1800),
        strengths: parsed.strengths.filter((item) => typeof item === "string").slice(0, 5),
        improvements: parsed.improvements.filter((item) => typeof item === "string").slice(0, 5),
        automated: true,
        evaluatedAt
    };
};

module.exports = { TOPICS, DIFFICULTIES, validateSessionOptions, normalizeTechnicalEvaluation };
