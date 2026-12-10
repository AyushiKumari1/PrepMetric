const test = require("node:test");
const assert = require("node:assert/strict");
const { readJobDescriptionInput } = require("../services/jobDescription.helpers");

test("job input requires non-whitespace title and description", () => {
    assert.equal(readJobDescriptionInput({ title: "  ", description: "Role" }).error, "Job title and description are required");
    assert.equal(readJobDescriptionInput({ title: "Engineer", description: " \n " }).error, "Job title and description are required");
});

test("job title and company limits are enforced", () => {
    assert.equal(readJobDescriptionInput({ title: "x".repeat(201), description: "Role" }).error, "Title or company name is too long");
    assert.equal(readJobDescriptionInput({ title: "Engineer", company: "x".repeat(201), description: "Role" }).error, "Title or company name is too long");
});

test("description limit is checked without mutating the original listing text", () => {
    const original = "\n  Responsibilities:\n- Build useful software  \n\n";
    const parsed = readJobDescriptionInput({ title: " Engineer ", company: " Example ", description: original });
    assert.deepEqual(parsed, { value: { title: "Engineer", company: "Example", description: original } });
    assert.equal(readJobDescriptionInput({ title: "Engineer", description: "x".repeat(50001) }).error, "Job description must be 50,000 characters or fewer");
});
