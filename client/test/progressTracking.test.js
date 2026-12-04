import assert from "node:assert/strict";
import test from "node:test";
import {
    buildProgressTimeline,
    buildRecordedActivity,
    fetchProgressData,
    getLatestResumeResult,
    getPlanTaskProgress,
    readProgressGoals,
    writeProgressGoals,
} from "../src/utils/progressTracking.js";

test("latest resume result uses the newest completed analysis and preserves a zero score", () => {
    const result = getLatestResumeResult([
        { id: "new", status: "completed", resumeScore: 0, analyzedAt: "2026-12-03T12:00:00Z" },
        { id: "pending", status: "pending", resumeScore: 85, analyzedAt: "2026-12-04T12:00:00Z" },
        { id: "old", status: "completed", resumeScore: 73, analyzedAt: "2026-12-01T12:00:00Z" },
    ]);
    assert.equal(result.id, "new");
    assert.equal(result.resumeScore, 0);
});

test("plan task progress distinguishes no tasks from zero completed tasks", () => {
    assert.deepEqual(getPlanTaskProgress([]), { total: 0, completed: 0, percentage: null });
    assert.deepEqual(getPlanTaskProgress([{ status: "pending" }, { status: "pending" }]), { total: 2, completed: 0, percentage: 0 });
});

test("timeline contains only recorded resume and task events within selected range", () => {
    const rangeEnd = new Date("2026-12-04T00:00:00Z").getTime();
    const points = buildProgressTimeline({
        rangeEnd,
        days: 28,
        totalTasks: 2,
        history: [
            { id: "inside", status: "completed", resumeScore: 80, analyzedAt: "2026-12-02T10:00:00Z" },
            { id: "outside", status: "completed", resumeScore: 99, analyzedAt: "2026-10-01T10:00:00Z" },
            { id: "pending", status: "pending", resumeScore: 91, analyzedAt: "2026-12-03T10:00:00Z" },
        ],
        tasks: [
            { _id: "done", status: "completed", completedAt: "2026-12-03T11:00:00Z" },
            { _id: "todo", status: "pending", completedAt: null },
        ],
    });
    assert.equal(points.length, 2);
    assert.equal(points[0].resumeScore, 80);
    assert.equal(points[1].planTasks, 50);
    assert.ok(points.every((point) => point.time >= rangeEnd - 28 * 86400000));
});

test("activity contains only completed analyses and dated completed plan tasks", () => {
    const items = buildRecordedActivity([
        { id: "done", status: "completed", resumeScore: 72, fileName: "cv.pdf", analyzedAt: "2026-12-02" },
        { id: "pending", status: "pending", createdAt: "2026-12-03" },
    ], [
        { _id: "task-done", status: "completed", title: "Review skills", completedAt: "2026-12-03" },
        { _id: "task-open", status: "pending", title: "Practice", completedAt: null },
    ]);
    assert.equal(items.length, 2);
    assert.equal(items[0].id, "task-task-done");
    assert.equal(items[1].id, "resume-done-current");
});

test("goal storage round-trips data and reports malformed or unavailable storage", () => {
    const backing = new Map();
    const storage = {
        getItem: (key) => backing.get(key) || null,
        setItem: (key, value) => backing.set(key, value),
    };
    const goals = [{ id: "g1", title: "Finish tasks", target: 4 }];
    assert.deepEqual(writeProgressGoals(goals, storage), { ok: true, error: "" });
    assert.deepEqual(readProgressGoals(storage), { goals, error: "" });
    assert.match(readProgressGoals({ getItem: () => "{" }).error, /could not be read/i);
    assert.equal(writeProgressGoals(goals, { setItem: () => { throw new Error("quota"); } }).ok, false);
});

test("progress loading calls real endpoints and reports independent partial failures", async () => {
    const requested = [];
    const result = await fetchProgressData({
        get: async (path) => {
            requested.push(path);
            if (path === "/api/resume/history") throw { response: { status: 500, data: { message: "Resume service unavailable" } } };
            return { data: { plan: { tasks: [{ status: "completed" }] } } };
        },
    });
    assert.deepEqual(requested.sort(), ["/api/preparation-plans", "/api/resume/history"]);
    assert.deepEqual(result.resumeHistory, []);
    assert.equal(result.historyError, "Resume service unavailable");
    assert.equal(result.plan.tasks.length, 1);
    assert.equal(result.planError, "");
});

test("a missing preparation plan is an empty state, not a load failure", async () => {
    const result = await fetchProgressData({
        get: async (path) => {
            if (path === "/api/preparation-plans") throw { response: { status: 404 } };
            return { data: { resumes: [] } };
        },
    });
    assert.equal(result.plan, null);
    assert.equal(result.planError, "");
});
