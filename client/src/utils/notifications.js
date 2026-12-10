const timestamp = (value) => {
    const date = new Date(value).getTime();
    return Number.isFinite(date) ? date : null;
};

export function buildAccountNotifications(readiness, sessions = []) {
    const items = [];
    const plan = readiness?.plan;
    const pending = (plan?.tasks || []).filter((task) => task.status !== "completed");
    if (pending.length) items.push({
        id: `plan-pending-${plan._id || plan.id || "current"}-${pending.length}`,
        title: "Preparation plan has open tasks",
        message: `${pending.length} ${pending.length === 1 ? "task is" : "tasks are"} still pending${plan.targetRole ? ` for ${plan.targetRole}` : ""}.`,
        to: "/preparation-plan",
        kind: "plan",
        date: plan.updatedAt || plan.generatedAt || plan.createdAt || null,
    });

    const latestResume = (readiness?.history || [])
        .filter((item) => item.status === "completed")
        .sort((left, right) => (timestamp(right.analyzedAt || right.createdAt) || 0) - (timestamp(left.analyzedAt || left.createdAt) || 0))[0];
    if (latestResume) items.push({
        id: `resume-${latestResume.id}-${latestResume.versionId || "current"}`,
        title: "Resume analysis is ready",
        message: Number.isFinite(latestResume.resumeScore) ? `Your saved readiness rubric is ${latestResume.resumeScore}/100.` : "View the feedback from your latest completed analysis.",
        to: "/resume-analysis",
        kind: "resume",
        date: latestResume.analyzedAt || latestResume.createdAt || null,
    });

    const recentSession = [...sessions].sort((left, right) => (timestamp(right.completedAt || right.createdAt) || 0) - (timestamp(left.completedAt || left.createdAt) || 0))[0];
    if (recentSession) {
        const evaluated = (recentSession.questions || []).filter((question) => Number.isFinite(question.evaluation?.score)).length;
        items.push({
            id: `practice-${recentSession._id}-${recentSession.status || "started"}-${evaluated}`,
            title: recentSession.status === "completed" ? "Technical practice completed" : "Technical practice in progress",
            message: `${recentSession.topic || "Practice"} · ${evaluated} evaluated ${evaluated === 1 ? "answer" : "answers"}.`,
            to: "/technical-question",
            kind: "practice",
            date: recentSession.completedAt || recentSession.createdAt || null,
        });
    }

    if (!items.length && readiness && !readiness.errors?.history && !readiness.errors?.plan) items.push({
        id: "getting-started",
        title: "Build your preparation baseline",
        message: "Analyze a resume or create a target role to start tracking your progress.",
        to: "/resume-analysis",
        kind: "suggestion",
        date: null,
    });

    return items.sort((left, right) => (timestamp(right.date) || 0) - (timestamp(left.date) || 0)).slice(0, 6);
}

export function readNotificationIds() {
    try {
        const value = JSON.parse(localStorage.getItem("prepmetric-read-notifications") || "[]");
        return new Set(Array.isArray(value) ? value.filter((id) => typeof id === "string") : []);
    } catch {
        return new Set();
    }
}

export function persistReadNotificationIds(ids) {
    try { localStorage.setItem("prepmetric-read-notifications", JSON.stringify([...ids].slice(-100))); } catch { /* Keep read state in memory for this session. */ }
}
