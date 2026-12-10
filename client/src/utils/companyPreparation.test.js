import test from "node:test";
import assert from "node:assert/strict";
import { companyTracks, getCompanyTrackProgress, matchesPreparationFocus } from "./companyPreparation.js";

test("company tracks are general guidance without claims about active openings", () => {
    assert.equal(companyTracks.length, 9);
    assert.ok(companyTracks.every((track) => track.focus.length >= 3 && track.role));
});

test("company progress uses matching saved plan tasks only", () => {
    const result = getCompanyTrackProgress([
        { title: "Practice algorithms", skill: "DSA", status: "completed" },
        { title: "Review SQL queries", skill: "SQL", status: "pending" },
    ], ["Algorithms and data structures"]);
    assert.equal(result.relevant.length, 1);
    assert.equal(result.done, 1);
    assert.equal(result.percent, 100);
    assert.equal(result.trackedAreas, 1);
    assert.equal(result.totalAreas, 1);
    assert.deepEqual(result.untrackedAreas, []);
});

test("company task completion and focus area coverage are reported separately", () => {
    const result = getCompanyTrackProgress([
        { title: "Practice algorithms", status: "completed" },
        { title: "Practice data structures", status: "completed" },
    ], ["Algorithms and data structures", "System design fundamentals"]);
    assert.equal(result.percent, 100);
    assert.equal(result.done, 2);
    assert.equal(result.relevant.length, 2);
    assert.equal(result.trackedAreas, 1);
    assert.equal(result.totalAreas, 2);
    assert.deepEqual(result.untrackedAreas, ["System design fundamentals"]);
});

test("company progress remains unscored without matching saved tasks", () => {
    assert.equal(getCompanyTrackProgress([], ["System design fundamentals"]).percent, null);
    assert.equal(matchesPreparationFocus("SQL practice", "System design fundamentals"), false);
});
