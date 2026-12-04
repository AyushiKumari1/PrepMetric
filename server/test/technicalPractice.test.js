const test = require("node:test");
const assert = require("node:assert/strict");
const { validateSessionOptions, normalizeTechnicalEvaluation, TOPICS, DIFFICULTIES } = require("../services/technicalPractice.helpers");
const { generateTechnicalQuestions, evaluateTechnicalAnswer } = require("../services/gemini.service");
const TechnicalPracticeSession = require("../models/TechnicalPracticeSession");

test("session options accept supported topics and difficulty values", () => {
    for (const topic of TOPICS) for (const difficulty of DIFFICULTIES) assert.equal(validateSessionOptions({ topic, difficulty }), null);
});

test("invalid session filters are rejected", () => {
    assert.match(validateSessionOptions({ topic: "Unlisted Topic", difficulty: "Medium" }), /topic/i);
    assert.match(validateSessionOptions({ topic: "React", difficulty: "Expert" }), /difficulty/i);
});

test("evaluation accepts a real zero and requires a bounded score and assessment", () => {
    const evaluation = normalizeTechnicalEvaluation({ score: 0, assessment: "incorrect", feedback: "Needs work", explanation: "Review this concept", strengths: [], improvements: ["Explain why"] }, new Date("2026-12-04T00:00:00Z"));
    assert.equal(evaluation.score, 0);
    assert.equal(evaluation.automated, true);
    assert.throws(() => normalizeTechnicalEvaluation({ score: 101, assessment: "correct", feedback: "ok", explanation: "ok", strengths: [], improvements: [] }), /incomplete/i);
    assert.throws(() => normalizeTechnicalEvaluation({ score: 90, assessment: "uncertain", feedback: "ok", explanation: "ok", strengths: [], improvements: [] }), /incomplete/i);
});

test("question generation and evaluation fail explicitly when Gemini is not configured", async () => {
    const originalKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
        await assert.rejects(generateTechnicalQuestions({ topic: "React", difficulty: "Medium" }), (error) => error.code === "AI_NOT_CONFIGURED");
        await assert.rejects(evaluateTechnicalAnswer({ topic: "React", difficulty: "Medium", question: "Explain state", answer: "State is data" }), (error) => error.code === "AI_NOT_CONFIGURED");
    } finally {
        if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = originalKey;
    }
});

test("persistence model requires an owning user and stores evaluated answer records", async () => {
    const valid = new TechnicalPracticeSession({
        userId: "507f1f77bcf86cd799439011", topic: "React", difficulty: "Medium",
        questions: [{ questionId: "q1", topic: "React", prompt: "Explain component state", answer: "State is local data", submittedAt: new Date(), evaluation: { score: 76, assessment: "partially_correct", feedback: "Good start", explanation: "Include component updates", automated: true, evaluatedAt: new Date() } }]
    });
    await valid.validate();
    const missingOwner = new TechnicalPracticeSession({ topic: "React", difficulty: "Medium", questions: [{ questionId: "q1", topic: "React", prompt: "Explain component state" }] });
    await assert.rejects(missingOwner.validate(), (error) => Boolean(error.errors.userId));
    assert.equal(TechnicalPracticeSession.schema.indexes().some(([index]) => index.userId === 1 && index.createdAt === -1), true);
    assert.equal(TechnicalPracticeSession.schema.indexes().some(([index, options]) => index.userId === 1 && index.clientRequestId === 1 && options.unique === true), true);
});
