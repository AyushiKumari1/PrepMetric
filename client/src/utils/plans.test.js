import test from "node:test";
import assert from "node:assert/strict";
import { BILLING_STATE, PLANS, getAnnualMonthlyEquivalent, getBillingNotice, getCurrentPlan } from "./plans.js";

test("plan display defines Free, Pro, and Ultimate with transparent periods", () => {
    assert.deepEqual(PLANS.map(({ id }) => id), ["free", "pro", "ultimate"]);
    assert.equal(PLANS[0].monthlyPrice, 0);
    assert.equal(PLANS[1].monthlyPrice, 12);
    assert.equal(PLANS[1].annualTotal, 120);
    assert.equal(PLANS[2].annualTotal, 290);
    assert.equal(getAnnualMonthlyEquivalent(PLANS[2]), 290 / 12);
});

test("no offered monthly price exceeds the requested $99 maximum", () => {
    assert.ok(PLANS.every((plan) => plan.monthlyPrice <= 99));
});

test("paid plans remain unavailable until billing is configured", () => {
    assert.equal(BILLING_STATE, "unavailable");
    assert.equal(PLANS.filter((plan) => plan.availability === "planned").length, 2);
    assert.match(getBillingNotice().description, /nothing is charged/i);
    assert.match(getBillingNotice().description, /remains Free/i);
});

test("billing notice distinguishes loading, error, and ready confirmation states", () => {
    assert.equal(getBillingNotice("loading").state, "loading");
    assert.match(getBillingNotice("loading").description, /no payment/i);
    assert.equal(getBillingNotice("error").state, "error");
    assert.match(getBillingNotice("error").description, /no payment or plan change/i);
    assert.equal(getBillingNotice("ready").state, "ready");
    assert.match(getBillingNotice("ready").description, /provider confirms/i);
});

test("account plan changes only for a provider-confirmed active subscription", () => {
    assert.equal(getCurrentPlan(null), "free");
    assert.equal(getCurrentPlan({ subscription: { plan: "pro", status: "pending" } }), "free");
    assert.equal(getCurrentPlan({ subscription: { plan: "ultimate", status: "active" } }), "ultimate");
    assert.equal(getCurrentPlan({ subscription: { plan: "unknown", status: "active" } }), "free");
});
