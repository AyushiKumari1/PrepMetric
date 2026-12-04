import test from "node:test";
import assert from "node:assert/strict";
import { getDashboardActivity, getDashboardIssues, getDashboardNextAction, getDashboardSummary, hasDashboardHistory, loadDashboardData } from "./dashboard.js";

const base = { readiness: { history: [], latestResume: null, resume: null, plan: null, errors: {} }, jobDescriptions: [], technicalSessions: [], errors: {} };

test("summary only calculates readiness from recorded supported scores", () => {
    const summary = getDashboardSummary({
        ...base,
        readiness: {
            ...base.readiness,
            latestResume: { status: "completed", resumeScore: 80 },
            resume: { analysis: { status: "completed", resumeScore: 80 } },
            plan: { skillGapSummary: { total: 4, matched: 2 }, tasks: [{ status: "completed" }, { status: "pending" }] },
        },
        technicalSessions: [{ questions: [{ topic: "React", evaluation: { score: 0 } }, { topic: "React", evaluation: { score: 70 } }, { topic: "SQL" }] }],
    });
    assert.equal(summary.readiness, 65); // equal-weight mean of resume 80 and skill gap 50
    assert.equal(summary.taskProgress, 50);
    assert.equal(summary.completedTasks, 1);
    assert.equal(summary.topicsPracticed, 1); // distinct topics with an evaluated answer; zero is a real score
    assert.equal(summary.interviewCount, null);
});

test("missing scores remain unavailable, distinct from zero", () => {
    assert.equal(getDashboardSummary(base).readiness, null);
    const zero = getDashboardSummary({ ...base, readiness: { ...base.readiness, latestResume: { status: "completed", resumeScore: 0 } } });
    assert.equal(zero.readiness, 0);
    assert.equal(zero.topicsPracticed, null);
    assert.equal(zero.taskProgress, null);
});

test("next action follows saved preparation state and retries uncertain data", () => {
    assert.equal(getDashboardNextAction(base).to, "/resume-analysis");
    const hasResume = { ...base, readiness: { ...base.readiness, latestResume: { status: "completed", resumeScore: 77 } } };
    assert.equal(getDashboardNextAction(hasResume).to, "/job-description");
    const hasRole = { ...hasResume, jobDescriptions: [{ title: "Engineer" }] };
    assert.equal(getDashboardNextAction(hasRole).to, "/skill-gap-analysis");
    const hasPlan = { ...hasRole, readiness: { ...hasRole.readiness, plan: { tasks: [{ status: "pending" }] } } };
    assert.equal(getDashboardNextAction(hasPlan).to, "/preparation-plan");
    const completedPlan = { ...hasPlan, readiness: { ...hasPlan.readiness, plan: { tasks: [{ status: "completed" }] } } };
    assert.equal(getDashboardNextAction(completedPlan).to, "/technical-question");
    assert.equal(getDashboardNextAction({ ...base, errors: { technicalPractice: "Unavailable" } }).type, "retry");
});

test("activity is built from dated saved records, sorted newest first", () => {
    const data = {
        ...base,
        readiness: {
            ...base.readiness,
            history: [{ id: "r1", status: "completed", resumeScore: 74, createdAt: "2026-01-01", fileName: "resume.pdf" }],
            plan: { _id: "p1", targetRole: "Engineer", createdAt: "2026-01-02", tasks: [{ _id: "t1", title: "Review arrays", status: "completed", completedAt: "2026-01-04" }, { _id: "t2", title: "Pending task", status: "pending" }] },
        },
        jobDescriptions: [{ _id: "j1", title: "Frontend Developer", company: "Example Co", createdAt: "2026-01-03" }],
        technicalSessions: [{ _id: "s1", topic: "React", difficulty: "Easy", status: "completed", completedAt: "2026-01-05", questions: [{ evaluation: { score: 0 } }] }],
    };
    const activity = getDashboardActivity(data);
    assert.deepEqual(activity.map(({ kind }) => kind), ["practice", "task", "job", "plan", "resume"]);
    assert.equal(activity.at(-1).detail, "resume.pdf · readiness 74%");
    assert.equal(activity.some((item) => item.title === "Pending task"), false);
    const started = getDashboardActivity({ ...base, technicalSessions: [{ _id: "s2", topic: "Java", difficulty: "Medium", status: "in_progress", createdAt: "2026-01-06", questions: [] }] });
    assert.equal(started[0].title, "Technical practice started");
});

test("first use and source failures are distinguished", () => {
    assert.equal(hasDashboardHistory(base), false);
    assert.equal(hasDashboardHistory({ ...base, technicalSessions: [{ status: "in_progress" }] }), true);
    assert.equal(getDashboardIssues({ technicalPractice: "Server unavailable" })[0].source, "Technical practice");
});

test("loader keeps successful sources and reports failed sources as partial data", async () => {
    const client = { get: async (path) => {
        if (path === "/api/resume/history") return { data: { resumes: [] } };
        if (path === "/api/preparation-plans") throw { response: { status: 404, data: { message: "No plan" } } };
        if (path === "/api/job-descriptions") return { data: { jobDescriptions: [{ _id: "j1", title: "Engineer" }] } };
        if (path === "/api/technical-practice/sessions") throw { response: { data: { message: "Practice API unavailable" } } };
        if (path === "/api/auth/profile") return { data: { user: { username: "Ayushi" } } };
        throw new Error(`Unexpected path ${path}`);
    } };
    const data = await loadDashboardData(client);
    assert.equal(data.jobDescriptions.length, 1);
    assert.equal(data.profile.username, "Ayushi");
    assert.equal(data.errors.plan, ""); // no plan is a valid first-use state
    assert.equal(data.errors.technicalPractice, "Practice API unavailable");
    assert.equal(getDashboardNextAction(data).type, "retry");
});
