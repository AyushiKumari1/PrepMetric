const mongoose = require("mongoose");
const TechnicalPracticeSession = require("../models/TechnicalPracticeSession");
const { generateTechnicalQuestions, evaluateTechnicalAnswer } = require("../services/gemini.service");
const { validateSessionOptions } = require("../services/technicalPractice.helpers");

const getUserId = (user) => user && (user.userId || user.id || user._id);

const createTechnicalPracticeController = ({
    SessionModel = TechnicalPracticeSession,
    generateQuestions = generateTechnicalQuestions,
    evaluateAnswer = evaluateTechnicalAnswer
} = {}) => {
const ownedSession = (id, userId) => SessionModel.findOne({ _id: id, userId });

const createSession = async (req, res) => {
    const userId = getUserId(req.user);
    const { topic, difficulty, requestId } = req.body || {};
    const validation = validateSessionOptions({ topic, difficulty });
    if (validation) return res.status(400).json({ message: validation });
    if (!mongoose.isValidObjectId(userId)) return res.status(401).json({ message: "Valid authentication is required." });
    if (typeof requestId !== "string" || requestId.length < 8 || requestId.length > 80) return res.status(400).json({ message: "A valid session request ID is required." });
    try {
        const priorSession = await SessionModel.findOne({ userId, clientRequestId: requestId });
        if (priorSession) return res.status(200).json({ session: priorSession });
        const generated = await generateQuestions({ topic, difficulty, count: 5 });
        const session = await SessionModel.create({
            userId,
            clientRequestId: requestId,
            topic,
            difficulty,
            questions: generated.map((item, index) => ({ questionId: `q${index + 1}`, topic: item.topic, prompt: item.prompt }))
        });
        return res.status(201).json({ session });
    } catch (error) {
        if (error.code === 11000) {
            const priorSession = await SessionModel.findOne({ userId, clientRequestId: requestId });
            if (priorSession) return res.status(200).json({ session: priorSession });
        }
        const notConfigured = error.code === "AI_NOT_CONFIGURED";
        console.error("Technical practice question generation failed.");
        return res.status(notConfigured ? 503 : 502).json({ message: notConfigured ? "Technical question generation is unavailable until the server Gemini key is configured." : "Could not load a reliable question set. Please retry." });
    }
};

const getHistory = async (req, res) => {
    const userId = getUserId(req.user);
    if (!mongoose.isValidObjectId(userId)) return res.status(401).json({ message: "Valid authentication is required." });
    try {
        const sessions = await SessionModel.find({ userId }).sort({ createdAt: -1 }).limit(100).lean();
        return res.json({ sessions });
    } catch {
        return res.status(500).json({ message: "Could not load technical practice history." });
    }
};

const submitAnswer = async (req, res) => {
    const userId = getUserId(req.user);
    const { sessionId, questionId } = req.params;
    const answer = typeof req.body?.answer === "string" ? req.body.answer.trim() : "";
    if (!mongoose.isValidObjectId(userId)) return res.status(401).json({ message: "Valid authentication is required." });
    if (!mongoose.isValidObjectId(sessionId) || !questionId || !answer || answer.length > 10000) return res.status(400).json({ message: "Enter an answer under 10,000 characters." });
    try {
        const session = await ownedSession(sessionId, userId);
        if (!session) return res.status(404).json({ message: "Practice session not found." });
        if (session.status === "completed") return res.status(409).json({ message: "This session is already complete." });
        const question = session.questions.find((item) => item.questionId === questionId);
        if (!question) return res.status(404).json({ message: "Question not found in this session." });
        if (question.evaluation?.evaluatedAt) return res.json({ question });

        const evaluation = await evaluateAnswer({ topic: question.topic, difficulty: session.difficulty, question: question.prompt, answer });
        question.answer = answer;
        question.submittedAt = new Date();
        question.evaluation = evaluation;
        await session.save();
        return res.json({ question });
    } catch (error) {
        const notConfigured = error.code === "AI_NOT_CONFIGURED";
        console.error("Technical answer evaluation failed.");
        return res.status(notConfigured ? 503 : 502).json({ message: notConfigured ? "Answer evaluation is unavailable until the server Gemini key is configured." : "The answer could not be evaluated. Your answer was not saved; please retry." });
    }
};

const completeSession = async (req, res) => {
    const userId = getUserId(req.user);
    const { sessionId } = req.params;
    if (!mongoose.isValidObjectId(userId)) return res.status(401).json({ message: "Valid authentication is required." });
    if (!mongoose.isValidObjectId(sessionId)) return res.status(400).json({ message: "Invalid session." });
    try {
        const session = await ownedSession(sessionId, userId);
        if (!session) return res.status(404).json({ message: "Practice session not found." });
        session.status = "completed";
        session.completedAt = session.completedAt || new Date();
        await session.save();
        return res.json({ session });
    } catch {
        return res.status(500).json({ message: "Could not finish the practice session." });
    }
};

return { createSession, getHistory, submitAnswer, completeSession };
};

module.exports = { ...createTechnicalPracticeController(), createTechnicalPracticeController };
