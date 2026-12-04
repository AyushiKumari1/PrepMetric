import test from "node:test";
import assert from "node:assert/strict";
import { buildPerformanceActivity, buildPerformanceTrend, getLatestCompletedResume, getResumeInsights, getSkillGapScore, loadPerformanceData, normalizeResumeBreakdown } from "../src/utils/performance.js";

test("latest resume result preserves a genuine zero and ignores pending analyses", () => {
    const result = getLatestCompletedResume([
        { id: "pending", status: "pending", resumeScore: 99, createdAt: "2026-01-02" },
        { id: "zero", status: "completed", resumeScore: 0, analyzedAt: "2026-01-01" },
        { id: "old", status: "completed", resumeScore: 80, analyzedAt: "2025-12-01" },
    ]);
    assert.equal(result.id, "zero");
});

test("saved plan skill match uses matched divided by classified requirements", () => {
    assert.equal(getSkillGapScore({ skillGapSummary: { total: 4, matched: 3 } }), 75);
    assert.equal(getSkillGapScore({ skillGapSummary: { total: 0, matched: 0 } }), null);
    assert.equal(getSkillGapScore(null), null);
    assert.equal(getSkillGapScore({ skillGapSummary: { total: 2, matched: 3 } }), null);
});

test("resume breakdown keeps real zero scores and drops malformed rows", () => {
    assert.deepEqual(normalizeResumeBreakdown([
        { name: "Formatting", score: 0, maxScore: 20, feedback: "No points" },
        { name: "Bad max", score: 2, maxScore: 0 },
        { score: 2, maxScore: 4 },
    ]), [{ name: "Formatting", score: 0, maxScore: 20, feedback: "No points" }]);
});

test("trend includes only dated recorded resume and saved-plan results in range", () => {
    const now = Date.parse("2026-03-01T00:00:00Z");
    const trend = buildPerformanceTrend({
        now,
        days: 28,
        history: [
            { id: "in", status: "completed", resumeScore: 0, analyzedAt: "2026-02-20T00:00:00Z" },
            { id: "pending", status: "pending", resumeScore: 90, analyzedAt: "2026-02-22T00:00:00Z" },
            { id: "outside", status: "completed", resumeScore: 80, analyzedAt: "2026-01-01T00:00:00Z" },
            { id: "bad", status: "completed", resumeScore: 60, analyzedAt: "invalid" },
        ],
        plan: { _id: "p1", generatedAt: "2026-02-25T00:00:00Z", skillGapSummary: { total: 2, matched: 1 } },
    });
    assert.deepEqual(trend.map(({ series, value }) => [series, value]), [["resume", 0], ["skillGap", 50]]);
});

test("recorded activity is sorted and excludes incomplete or undated entries", () => {
    const activity = buildPerformanceActivity([
        { id: "a", fileName: "Resume.pdf", status: "completed", resumeScore: 70, analyzedAt: "2026-01-02" },
        { id: "b", status: "pending", resumeScore: 90, createdAt: "2026-01-04" },
    ], {
        _id: "plan", targetRole: "Developer", generatedAt: "2026-01-01", skillGapSummary: { total: 4, matched: 2 },
        tasks: [{ _id: "t1", title: "Practice", status: "completed", completedAt: "2026-01-03" }, { _id: "t2", status: "pending" }],
    });
    assert.deepEqual(activity.map((item) => item.id), ["task-t1", "resume-a-current", "plan-plan"]);
});

test("resume insights apply documented normalized thresholds", () => {
    const result = getResumeInsights([
        { name: "Strong", score: 8, maxScore: 10, feedback: "Good evidence" },
        { name: "Weak", score: 5, maxScore: 10, feedback: "Needs detail" },
        { name: "Middle", score: 6, maxScore: 10 },
        { name: "Invalid", score: 2, maxScore: 0 },
    ]);
    assert.deepEqual(result.strengths.map((item) => item.title), ["Strong"]);
    assert.deepEqual(result.improvements.map((item) => item.title), ["Weak"]);
});

test("loader keeps partial source failures separate and fetches the latest detail", async () => {
    const calls = [];
    const api = { get: async (path, config) => {
        calls.push([path, config]);
        if (path === "/api/resume/history") return { data: { resumes: [{ id: "r1", status: "completed", resumeScore: 76, analyzedAt: "2026-01-01" }] } };
        if (path === "/api/preparation-plans") throw { response: { status: 404 } };
        return { data: { resume: { analysis: { scoreBreakdown: [{ name: "Sections", score: 10, maxScore: 20 }] } } } };
    } };
    const result = await loadPerformanceData(api);
    assert.equal(result.latestResume.id, "r1");
    assert.equal(result.resumeAnalysis.scoreBreakdown[0].name, "Sections");
    assert.equal(result.plan, null);
    assert.equal(result.planError, "");
    assert.equal(calls.length, 3);
});

test("loader exposes history and detail failures for retry UI", async () => {
    const api = { get: async (path) => {
        if (path === "/api/resume/history") throw { response: { data: { message: "History offline" } } };
        if (path === "/api/preparation-plans") return { data: { plan: null } };
        throw new Error("unexpected request");
    } };
    const result = await loadPerformanceData(api);
    assert.equal(result.resumeHistoryError, "History offline");
    assert.equal(result.planError, "");
    assert.deepEqual(result.resumeHistory, []);
});

test("detail failure is distinct from a successfully loaded resume history", async () => {
    const api = { get: async (path) => {
        if (path === "/api/resume/history") return { data: { resumes: [{ id: "r1", status: "completed", resumeScore: 0, createdAt: "2026-01-01" }] } };
        if (path === "/api/preparation-plans") return { data: { plan: null } };
        throw { response: { data: { message: "Details unavailable" } } };
    } };
    const result = await loadPerformanceData(api);
    assert.equal(result.resumeHistoryError, "");
    assert.equal(result.resumeDetailError, "Details unavailable");
    assert.equal(result.latestResume.resumeScore, 0);
    assert.equal(result.resumeAnalysis, null);
});
