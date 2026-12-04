const test = require("node:test");
const assert = require("node:assert/strict");
const { createTechnicalPracticeController } = require("../controllers/technicalPractice.controller");

const ownerId = "507f1f77bcf86cd799439011";
const sessionId = "507f1f77bcf86cd799439012";

function makeResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

function makeSessionModel() {
    const rows = [];
    return {
        rows,
        async create(data) {
            const row = { ...data, _id: sessionId, status: "in_progress", createdAt: new Date(), questions: data.questions.map((question) => ({ ...question })) };
            row.save = async () => { row.saved = true; };
            rows.push(row);
            return row;
        },
        async findOne(filter) { return rows.find((row) => (!filter._id || row._id === filter._id) && (!filter.clientRequestId || row.clientRequestId === filter.clientRequestId) && String(row.userId) === String(filter.userId)) || null; },
        find(filter) {
            const query = { sort() { return this; }, limit() { return this; }, lean: async () => rows.filter((row) => String(row.userId) === String(filter.userId)) };
            return query;
        }
    };
}

test("session flow generates, evaluates once, persists, completes, and reloads user history", async () => {
    const SessionModel = makeSessionModel();
    let evaluations = 0;
    const controller = createTechnicalPracticeController({
        SessionModel,
        generateQuestions: async ({ topic, difficulty, count }) => Array.from({ length: count }, (_, index) => ({ topic: topic === "All Topics" ? "React" : topic, prompt: `Question ${index + 1} for ${difficulty}` })),
        evaluateAnswer: async () => { evaluations += 1; return { score: 0, assessment: "incorrect", feedback: "Try again", explanation: "Review the concept", strengths: [], improvements: ["Explain the lifecycle"], automated: true, evaluatedAt: new Date() }; }
    });
    const generatedResponse = makeResponse();
    await controller.createSession({ user: { userId: ownerId }, body: { topic: "React", difficulty: "Hard", requestId: "practice-test-0001" } }, generatedResponse);
    assert.equal(generatedResponse.statusCode, 201);
    assert.equal(SessionModel.rows.length, 1);
    assert.equal(generatedResponse.body.session.questions.length, 5);
    const duplicateStart = makeResponse();
    await controller.createSession({ user: { userId: ownerId }, body: { topic: "React", difficulty: "Hard", requestId: "practice-test-0001" } }, duplicateStart);
    assert.equal(duplicateStart.statusCode, 200);
    assert.equal(SessionModel.rows.length, 1, "retrying a start request must return the existing session");

    const answerRequest = { user: { userId: ownerId }, params: { sessionId, questionId: "q1" }, body: { answer: "A concise answer" } };
    const answerResponse = makeResponse();
    await controller.submitAnswer(answerRequest, answerResponse);
    assert.equal(answerResponse.statusCode, 200);
    assert.equal(answerResponse.body.question.evaluation.score, 0);
    assert.equal(SessionModel.rows[0].saved, true);

    await controller.submitAnswer(answerRequest, makeResponse());
    assert.equal(evaluations, 1, "retrying an already evaluated question must not create another evaluation");

    const completeResponse = makeResponse();
    await controller.completeSession({ user: { userId: ownerId }, params: { sessionId } }, completeResponse);
    assert.equal(completeResponse.body.session.status, "completed");
    const historyResponse = makeResponse();
    await controller.getHistory({ user: { userId: ownerId } }, historyResponse);
    assert.equal(historyResponse.body.sessions.length, 1);
    assert.equal(historyResponse.body.sessions[0].questions[0].answer, "A concise answer");

    const otherOwnerResponse = makeResponse();
    await controller.submitAnswer({ user: { userId: "507f1f77bcf86cd799439099" }, params: { sessionId, questionId: "q1" }, body: { answer: "cross-account" } }, otherOwnerResponse);
    assert.equal(otherOwnerResponse.statusCode, 404);
});

test("failed question generation does not create a pretend session", async () => {
    const SessionModel = makeSessionModel();
    const controller = createTechnicalPracticeController({ SessionModel, generateQuestions: async () => { throw new Error("provider unavailable"); } });
    const response = makeResponse();
    await controller.createSession({ user: { userId: ownerId }, body: { topic: "MongoDB", difficulty: "Medium", requestId: "practice-test-0002" } }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(SessionModel.rows.length, 0);
});

test("failed answer evaluation leaves the answer unrecorded so it can be retried", async () => {
    const SessionModel = makeSessionModel();
    await SessionModel.create({ userId: ownerId, clientRequestId: "practice-test-0003", topic: "React", difficulty: "Easy", questions: [{ questionId: "q1", topic: "React", prompt: "Explain component state" }] });
    const controller = createTechnicalPracticeController({ SessionModel, evaluateAnswer: async () => { throw new Error("provider unavailable"); } });
    const response = makeResponse();
    await controller.submitAnswer({ user: { userId: ownerId }, params: { sessionId, questionId: "q1" }, body: { answer: "An answer" } }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(SessionModel.rows[0].questions[0].answer || "", "");
    assert.equal(SessionModel.rows[0].questions[0].evaluation, undefined);
});
