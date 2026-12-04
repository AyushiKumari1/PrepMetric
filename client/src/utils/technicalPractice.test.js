import test from "node:test";
import assert from "node:assert/strict";
import { calculateTechnicalMetrics, filterTechnicalSessions } from "./technicalPractice.js";

const sessions = [
    { _id: "one", difficulty: "Easy", questions: [
        { topic: "JavaScript", answer: "0 is a valid answer", submittedAt: "2026-12-01", evaluation: { score: 0, assessment: "incorrect", evaluatedAt: "2026-12-01" } },
        { topic: "React", answer: "use state", submittedAt: "2026-12-02", evaluation: { score: 80, assessment: "correct", evaluatedAt: "2026-12-02" } },
        { topic: "React", answer: "unscored", submittedAt: "2026-12-02" },
    ] },
    { _id: "two", difficulty: "Hard", questions: [{ topic: "Node.js", answer: "", submittedAt: null }] },
];

test("metrics include actual attempted answers and preserve score zero", () => {
    const result = calculateTechnicalMetrics(sessions);
    assert.equal(result.questionsAttempted, 3);
    assert.equal(result.evaluatedAnswers, 2);
    assert.equal(result.averageScore, 40);
    assert.equal(result.aiRatedCorrectAnswers, 1);
    assert.equal(result.topicAccuracy.find((topic) => topic.topic === "JavaScript").averageScore, 0);
});

test("missing evaluations stay missing, not a zero score", () => {
    const result = calculateTechnicalMetrics([{ questions: [{ topic: "React", answer: "", submittedAt: null }] }]);
    assert.equal(result.questionsAttempted, 0);
    assert.equal(result.averageScore, null);
    assert.deepEqual(result.topicAccuracy, []);
});

test("an empty history contains no score or topic result", () => {
    const result = calculateTechnicalMetrics([]);
    assert.equal(result.questionsAttempted, 0);
    assert.equal(result.averageScore, null);
    assert.deepEqual(result.topicAccuracy, []);
});

test("topic and difficulty filters narrow saved session history", () => {
    assert.deepEqual(filterTechnicalSessions(sessions, { topic: "JavaScript", difficulty: "Easy" }).map((item) => item._id), ["one"]);
    assert.deepEqual(filterTechnicalSessions(sessions, { topic: "React", difficulty: "Hard" }), []);
    assert.equal(filterTechnicalSessions(sessions).length, 2);
});
