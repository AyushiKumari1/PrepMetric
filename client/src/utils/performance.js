const validDate = (value) => {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : null;
};

export function getLatestCompletedResume(history = []) {
    return history
        .filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore))
        .sort((a, b) => (validDate(b.analyzedAt || b.createdAt) || 0) - (validDate(a.analyzedAt || a.createdAt) || 0))[0] || null;
}

export async function loadPerformanceData(apiClient) {
    const [historyResult, planResult] = await Promise.allSettled([
        apiClient.get("/api/resume/history"),
        apiClient.get("/api/preparation-plans"),
    ]);
    const resumeHistory = historyResult.status === "fulfilled" && Array.isArray(historyResult.value.data?.resumes)
        ? historyResult.value.data.resumes : [];
    const latestResume = getLatestCompletedResume(resumeHistory);
    let resumeAnalysis = null;
    let resumeDetailError = "";
    if (latestResume) {
        try {
            const response = await apiClient.get(`/api/resume/${encodeURIComponent(latestResume.id)}`, latestResume.versionId ? { params: { versionId: latestResume.versionId } } : undefined);
            resumeAnalysis = response.data?.resume?.analysis || null;
        } catch (error) {
            resumeDetailError = error.response?.data?.message || "Resume score details could not be loaded.";
        }
    }
    const planNotFound = planResult.status === "rejected" && planResult.reason?.response?.status === 404;
    return {
        resumeHistory,
        latestResume,
        resumeAnalysis,
        resumeHistoryError: historyResult.status === "rejected" ? historyResult.reason?.response?.data?.message || "Resume history could not be loaded." : "",
        resumeDetailError,
        plan: planResult.status === "fulfilled" ? planResult.value.data?.plan || null : null,
        planError: planResult.status === "rejected" && !planNotFound ? planResult.reason?.response?.data?.message || "Preparation plan data could not be loaded." : "",
    };
}

export function getSkillGapScore(plan) {
    const summary = plan?.skillGapSummary;
    const total = Number(summary?.total);
    const matched = Number(summary?.matched);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(matched) || matched < 0 || matched > total) return null;
    return matched / total * 100;
}

export function normalizeResumeBreakdown(rows = []) {
    if (!Array.isArray(rows)) return [];
    return rows.filter((item) => item && typeof item.name === "string" && Number.isFinite(item.score) && Number.isFinite(item.maxScore) && item.maxScore > 0)
        .map(({ name, score, maxScore, feedback = "" }) => ({ name, score, maxScore, feedback }));
}

export function buildPerformanceTrend({ history = [], plan = null, days = 56, now = Date.now() }) {
    const start = now - days * 86400000;
    const entries = [];
    history.forEach((item) => {
        const time = validDate(item?.analyzedAt || item?.createdAt);
        if (item?.status === "completed" && Number.isFinite(item.resumeScore) && time != null && time >= start && time <= now) {
            entries.push({ id: `resume-${item.id}-${item.versionId || "current"}`, time, label: "Resume readiness", value: item.resumeScore, series: "resume" });
        }
    });
    const planTime = validDate(plan?.generatedAt || plan?.createdAt);
    const gapScore = getSkillGapScore(plan);
    if (planTime != null && planTime >= start && planTime <= now && gapScore != null) {
        entries.push({ id: `skill-gap-${plan._id || plan.id || planTime}`, time: planTime, label: "Saved plan skill match", value: gapScore, series: "skillGap" });
    }
    return entries.sort((a, b) => a.time - b.time);
}

export function buildPerformanceActivity(history = [], plan = null) {
    const resumeItems = history.filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore)).map((item) => ({
        id: `resume-${item.id}-${item.versionId || "current"}`,
        title: "Resume analysis completed",
        detail: `${item.fileName || "Resume"} · ${item.resumeScore}% readiness`,
        date: item.analyzedAt || item.createdAt,
        to: "/resume-analysis",
    }));
    const planItems = [];
    const planDate = plan?.generatedAt || plan?.createdAt;
    if (plan && getSkillGapScore(plan) != null && planDate) planItems.push({
        id: `plan-${plan._id || plan.id || planDate}`,
        title: "Preparation plan generated",
        detail: `${plan.targetRole || "Target role"} · ${plan.skillGapSummary.matched} of ${plan.skillGapSummary.total} requirements matched`,
        date: planDate,
        to: "/preparation-plan",
    });
    (plan?.tasks || []).filter((task) => task.status === "completed" && task.completedAt).forEach((task) => planItems.push({
        id: `task-${task._id}`,
        title: task.title || task.skill || "Preparation task completed",
        detail: task.skill ? `Preparation plan · ${task.skill}` : "Preparation plan task",
        date: task.completedAt,
        to: "/preparation-plan",
    }));
    return [...resumeItems, ...planItems]
        .filter((item) => validDate(item.date) != null)
        .sort((a, b) => validDate(b.date) - validDate(a.date))
        .slice(0, 10);
}

export function getResumeInsights(breakdown = []) {
    const strengths = [];
    const improvements = [];
    breakdown.filter((item) => Number.isFinite(item?.score) && Number.isFinite(item?.maxScore) && item.maxScore > 0).forEach((item) => {
        const percent = item.score / item.maxScore * 100;
        const insight = { title: item.name, evidence: `${item.score}/${item.maxScore} points (${Math.round(percent)}%). ${item.feedback || ""}`.trim() };
        if (percent >= 75) strengths.push(insight);
        if (percent <= 50) improvements.push(insight);
    });
    return { strengths, improvements };
}
