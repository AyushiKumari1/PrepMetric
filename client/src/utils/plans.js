export const BILLING_STATE = "unavailable";

export const PLANS = [
    {
        id: "free",
        name: "Free",
        monthlyPrice: 0,
        annualTotal: 0,
        audience: "Build an interview-prep routine with the features available in PrepMetric today.",
        features: [
            "Resume analysis and resume uploads up to 5 MB",
            "Saved job descriptions and Skill Gap Analysis",
            "Preparation plans and progress tracking",
            "Technical practice when server AI and database services are available",
        ],
        limits: ["5 MB maximum resume upload", "No monthly quota is defined or enforced by the current application"],
        availability: "available",
    },
    {
        id: "pro",
        name: "Pro",
        monthlyPrice: 12,
        annualTotal: 120,
        audience: "A planned option for individuals seeking more practice and analysis.",
        features: ["Paid features have not been defined or enabled. Current access remains Free."],
        limits: ["Pro usage limits are not defined or enforced."],
        availability: "planned",
    },
    {
        id: "ultimate",
        name: "Ultimate",
        monthlyPrice: 29,
        annualTotal: 290,
        audience: "A planned option for learners with a high-volume preparation routine.",
        features: ["Ultimate features have not been defined or enabled. Current access remains Free."],
        limits: ["Ultimate usage limits are not defined or enforced."],
        availability: "planned",
    },
];

// Only a provider-confirmed active subscription may change the account plan.
// The current User API has no subscription field, so accounts resolve to Free.
export function getCurrentPlan(account) {
    const subscription = account?.subscription;
    if (subscription?.status !== "active") return "free";
    return PLANS.some((plan) => plan.id === subscription.plan) ? subscription.plan : "free";
}

export function getPlanById(planId) {
    return PLANS.find((plan) => plan.id === planId) || PLANS[0];
}

export function getAnnualMonthlyEquivalent(plan) {
    return plan.annualTotal > 0 ? plan.annualTotal / 12 : 0;
}

export function getBillingNotice(state = BILLING_STATE) {
    if (state === "loading") return { state, title: "Checking plan availability", description: "Billing details are being checked. No payment or plan change is made during this step." };
    if (state === "error") return { state, title: "Billing status could not be verified", description: "No payment or plan change was made. Billing actions remain unavailable until the status can be confirmed." };
    if (state === "ready") return { state, title: "Billing provider connected", description: "A plan change is shown only after the provider confirms the subscription." };
    return { state: "unavailable", title: "Billing is not configured", description: "There is no checkout provider, paid entitlement, renewal, trial, or cancellation flow in this version. Pro and Ultimate prices are estimates only. Nothing is charged and your current access remains Free." };
}
