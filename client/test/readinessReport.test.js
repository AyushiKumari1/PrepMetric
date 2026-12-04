import test from "node:test";
import assert from "node:assert/strict";
import { assessReadiness, buildReadinessInsights, buildReadinessRecommendations, buildReadinessReportText, getReadinessCategories, loadReadinessData } from "../src/utils/readinessReport.js";

const makeCategories = (scores = {}) => [
    { id: "resume", label: "Resume & Profile", score: scores.resume ?? null, updatedAt: "2026-02-01", source: "Resume" },
    { id: "technical", label: "Technical Skills", score: scores.technical ?? null, source: "Unavailable" },
    { id: "behavioral", label: "Behavioral Skills", score: scores.behavioral ?? null, source: "Unavailable" },
    { id: "skillGap", label: "Skill Gap Analysis", score: scores.skillGap ?? null, updatedAt: "2026-02-02", source: "Saved plan" },
];

test("category readiness uses only valid completed resume and saved skill-gap data", () => {
    const categories = getReadinessCategories({
        latestResume: { status: "completed", resumeScore: 0, analyzedAt: "2026-01-01" },
        resume: { analysis: { status: "pending", resumeScore: 99 } },
        plan: { generatedAt: "2026-02-01", skillGapSummary: { total: 4, matched: 3 } },
    });
    assert.deepEqual(categories.map((item) => item.score), [0, null, null, 75]);
});

test("overall score averages available categories only and records data coverage", () => {
    const readiness = assessReadiness(makeCategories({ resume: 81, skillGap: 61 }));
    assert.equal(readiness.score, 71);
    assert.equal(readiness.level, "Good");
    assert.equal(readiness.categoryCount, 2);
    assert.equal(readiness.categoryTotal, 4);
    assert.deepEqual(readiness.sources, ["Resume & Profile", "Skill Gap Analysis"]);
    assert.equal(readiness.assessmentDate, "2026-02-02T00:00:00.000Z");
});

test("no supported results is not treated as zero", () => {
    const readiness = assessReadiness(makeCategories());
    assert.equal(readiness.score, null);
    assert.equal(readiness.level, null);
    assert.equal(readiness.assessmentDate, null);
    assert.equal(readiness.categoryCount, 0);
});

test("readiness level thresholds cover boundaries consistently", () => {
    assert.equal(assessReadiness(makeCategories({ resume: 0 })).level, "Beginner");
    assert.equal(assessReadiness(makeCategories({ resume: 40 })).level, "Developing");
    assert.equal(assessReadiness(makeCategories({ resume: 60 })).level, "Good");
    assert.equal(assessReadiness(makeCategories({ resume: 80 })).level, "Excellent");
    assert.equal(assessReadiness(makeCategories({ resume: 100 })).nextLevelAt, null);
});

test("strengths and improvement areas use stored evidence only", () => {
    const result = buildReadinessInsights({
        resume: { analysis: { keyStrengths: [{ title: "Project evidence", explanation: "Clear result", evidence: "Built API", section: "Projects" }], areasForImprovement: [{ title: "Clarify impact", why: "Impact is vague", action: "Add measured outcomes", priority: "high", section: "Experience" }] } },
        plan: { tasks: [{ skill: "System design", classification: "partial", reason: "Some evidence was found", title: "Review system design", priority: "medium" }] },
    });
    assert.equal(result.strengths[0].evidence.includes("Built API"), true);
    assert.equal(result.improvements.length, 2);
    assert.equal(result.improvements[1].to, "/preparation-plan");
});

test("recommendations link saved evidence and disclose unsupported practice history", () => {
    const categories = makeCategories({ resume: 0 });
    const results = buildReadinessRecommendations({
        categories,
        resume: { analysis: { recommendations: [{ title: "Add project outcomes", action: "Use measured results", priority: "high", section: "Projects" }] } },
        plan: { tasks: [{ title: "Practice API design", skill: "API design", reason: "Plan gap", priority: "high", status: "pending" }, { title: "Completed gap", skill: "Old gap", status: "completed" }] },
    });
    assert.equal(results.some((item) => item.title === "Add project outcomes" && item.to === "/resume-analysis"), true);
    assert.equal(results.some((item) => item.title === "Practice API design" && item.to === "/preparation-plan"), true);
    assert.equal(results.some((item) => item.title === "Completed gap"), false);
    assert.equal(results.some((item) => item.title === "Technical evaluations are not tracked yet"), true);
});

test("download report text reflects the visible score, category coverage, evidence, and limitations", () => {
    const categories = makeCategories({ resume: 70 });
    const readiness = assessReadiness(categories);
    const insights = buildReadinessInsights({ resume: { analysis: { scoreBreakdown: [{ name: "Sections", score: 17, maxScore: 25, feedback: "One core section missing" }] } }, plan: null });
    const recommendations = buildReadinessRecommendations({ categories, resume: null, plan: null });
    const report = buildReadinessReportText({ readiness, categories, insights, recommendations, resume: { analysis: { scoreBreakdown: [{ name: "Sections", score: 17, maxScore: 25, feedback: "One core section missing" }] } } });
    assert.match(report, /Overall readiness: 70%/);
    assert.match(report, /1 of 4 displayed categories/);
    assert.match(report, /Sections: 17\/25/);
    assert.match(report, /Technical and behavioral results are not currently persisted/);
    assert.match(report, /Not available/);
});

test("data loading distinguishes empty plan from actual failures and preserves partial data", async () => {
    const api = { get: async (path) => {
        if (path === "/api/resume/history") return { data: { resumes: [{ id: "r1", status: "completed", resumeScore: 65, analyzedAt: "2026-01-01" }] } };
        if (path === "/api/preparation-plans") throw { response: { status: 404 } };
        return { data: { resume: { analysis: { status: "completed", resumeScore: 65 } } } };
    } };
    const result = await loadReadinessData(api);
    assert.equal(result.latestResume.id, "r1");
    assert.equal(result.plan, null);
    assert.deepEqual(result.errors, { history: "", resume: "", plan: "" });
});

test("loader reports source errors independently", async () => {
    const api = { get: async (path) => {
        if (path === "/api/resume/history") throw { response: { data: { message: "History unavailable" } } };
        throw { response: { status: 503, data: { message: "Plan service offline" } } };
    } };
    const result = await loadReadinessData(api);
    assert.deepEqual(result.errors, { history: "History unavailable", resume: "", plan: "Plan service offline" });
});
