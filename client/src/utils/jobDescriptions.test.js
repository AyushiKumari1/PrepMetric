import test from "node:test";
import assert from "node:assert/strict";
import { filterAndSortJobDescriptions, getSkillGapAnalysisUrl, loadSavedJobDescriptions, MAX_JOB_DESCRIPTION_LENGTH, persistJobDescription, removeSavedJobDescription, validateJobDescriptionInput } from "./jobDescriptions.js";

test("validates required fields and backend limits without normalizing pasted text", () => {
    assert.deepEqual(validateJobDescriptionInput({ title: " ", description: " " }).errors, {
        title: "Enter a job title.",
        description: "Paste the job description before saving.",
    });
    assert.equal(validateJobDescriptionInput({ title: "x".repeat(201), company: "y".repeat(201), description: "Role" }).valid, false);
    assert.match(validateJobDescriptionInput({ title: "Role", description: "x".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1) }).errors.description, /50,000/);
    assert.equal(validateJobDescriptionInput({ title: "  Engineer  ", description: "\n  Lead a team\n and build APIs.  " }).valid, true);
});

test("search matches title, company, or description and sort modes are stable and useful", () => {
    const jobs = [
        { _id: "older", title: "Frontend Developer", company: "North", description: "React and CSS", createdAt: "2025-01-01" },
        { _id: "newer", title: "Backend Engineer", company: "South", description: "Node and PostgreSQL", createdAt: "2026-01-01" },
        { _id: "middle", title: "Data Analyst", company: "West", description: "SQL reporting", createdAt: "2025-06-01" },
    ];
    assert.deepEqual(filterAndSortJobDescriptions(jobs, "postgresql").map((job) => job._id), ["newer"]);
    assert.deepEqual(filterAndSortJobDescriptions(jobs, "SOUTH").map((job) => job._id), ["newer"]);
    assert.deepEqual(filterAndSortJobDescriptions(jobs, "", "newest").map((job) => job._id), ["newer", "middle", "older"]);
    assert.deepEqual(filterAndSortJobDescriptions(jobs, "", "oldest").map((job) => job._id), ["older", "middle", "newer"]);
    assert.deepEqual(filterAndSortJobDescriptions(jobs, "", "title").map((job) => job._id), ["newer", "middle", "older"]);
});

test("load and save call the existing persistence API and preserve description bytes", async () => {
    const calls = [];
    const api = {
        get: async (path) => { calls.push(["get", path]); return { data: { jobDescriptions: [{ _id: "job-1" }] } }; },
        post: async (path, payload) => { calls.push(["post", path, payload]); return { data: { jobDescription: { _id: "job-2", ...payload } } }; },
        put: async (path, payload) => { calls.push(["put", path, payload]); return { data: { jobDescription: { _id: "job-1", ...payload } } }; },
        delete: async (path) => { calls.push(["delete", path]); return { data: { message: "deleted" } }; },
    };
    assert.equal((await loadSavedJobDescriptions(api))[0]._id, "job-1");
    const description = "\n  Responsibilities:\n- Build tools  \n\n";
    await persistJobDescription(api, { title: " Engineer ", company: " Example ", description });
    await persistJobDescription(api, { id: "job-1", title: " Engineer ", company: " Example ", description });
    await removeSavedJobDescription(api, "job-1");
    assert.deepEqual(calls.map((call) => call.slice(0, 2)), [
        ["get", "/api/job-descriptions"],
        ["post", "/api/job-descriptions"],
        ["put", "/api/job-descriptions/job-1"],
        ["delete", "/api/job-descriptions/job-1"],
    ]);
    assert.equal(calls[1][2].description, description);
    assert.equal(calls[2][2].description, description);
    assert.equal(calls[1][2].title, "Engineer");
});

test("malformed saved-role responses are not mistaken for an empty account", async () => {
    await assert.rejects(loadSavedJobDescriptions({ get: async () => ({ data: {} }) }), /invalid response/i);
});

test("analysis navigation carries the selected saved role in the query string", () => {
    assert.equal(getSkillGapAnalysisUrl("role /?1"), "/skill-gap-analysis?jobId=role%20%2F%3F1");
});
