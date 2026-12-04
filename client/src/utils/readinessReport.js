const dateValue = (value) => {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : null;
};

// PrepMetric report levels: Beginner 0–39, Developing 40–59, Good 60–79, Excellent 80–100.
export const READINESS_LEVELS = [
    { name: "Beginner", min: 0, next: 40 },
    { name: "Developing", min: 40, next: 60 },
    { name: "Good", min: 60, next: 80 },
    { name: "Excellent", min: 80, next: 101 },
];

export async function loadReadinessData(apiClient) {
    const [historyResult, planResult] = await Promise.allSettled([
        apiClient.get("/api/resume/history"),
        apiClient.get("/api/preparation-plans"),
    ]);
    const history = historyResult.status === "fulfilled" && Array.isArray(historyResult.value.data?.resumes)
        ? historyResult.value.data.resumes : [];
    const latestResume = history
        .filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore))
        .sort((a, b) => (dateValue(b.analyzedAt || b.createdAt) || 0) - (dateValue(a.analyzedAt || a.createdAt) || 0))[0] || null;
    let resume = null;
    let resumeDetailError = "";
    if (latestResume) {
        try {
            const response = await apiClient.get(`/api/resume/${encodeURIComponent(latestResume.id)}`, latestResume.versionId ? { params: { versionId: latestResume.versionId } } : undefined);
            resume = response.data?.resume || null;
        } catch (error) {
            resumeDetailError = error.response?.data?.message || "Resume assessment details could not be loaded.";
        }
    }
    const planMissing = planResult.status === "rejected" && planResult.reason?.response?.status === 404;
    return {
        history,
        latestResume,
        resume,
        plan: planResult.status === "fulfilled" ? planResult.value.data?.plan || null : null,
        errors: {
            history: historyResult.status === "rejected" ? historyResult.reason?.response?.data?.message || "Resume assessment history could not be loaded." : "",
            resume: resumeDetailError,
            plan: planResult.status === "rejected" && !planMissing ? planResult.reason?.response?.data?.message || "Saved skill-gap plan could not be loaded." : "",
        },
    };
}

export function getReadinessCategories({ resume, latestResume, plan }) {
    const analysis = resume?.analysis;
    const resumeScore = analysis?.status === "completed" && Number.isFinite(analysis.resumeScore)
        ? analysis.resumeScore : Number.isFinite(latestResume?.resumeScore) ? latestResume.resumeScore : null;
    const summary = plan?.skillGapSummary;
    const total = Number(summary?.total);
    const matched = Number(summary?.matched);
    const skillGapScore = Number.isFinite(total) && total > 0 && Number.isFinite(matched) && matched >= 0 && matched <= total
        ? matched / total * 100 : null;
    return [
        { id: "resume", label: "Resume & Profile", score: resumeScore, updatedAt: latestResume?.analyzedAt || latestResume?.createdAt || null, source: "Latest completed PrepMetric resume-readiness rubric", to: "/resume-analysis", action: "Analyze resume" },
        { id: "technical", label: "Technical Skills", score: null, updatedAt: null, source: "Evaluation results are not stored. The page currently provides topic guidance only.", to: "/technical-question", action: "Open topic guidance" },
        { id: "behavioral", label: "Behavioral Skills", score: null, updatedAt: null, source: "Evaluation results are not stored. The page currently provides STAR guidance only.", to: "/behavioral-question", action: "Open STAR guidance" },
        { id: "skillGap", label: "Skill Gap Analysis", score: skillGapScore, updatedAt: plan?.generatedAt || plan?.createdAt || null, source: "Matched requirements divided by classified requirements in the saved preparation plan.", to: "/skill-gap-analysis", action: "Analyze a target role" },
    ];
}

export function assessReadiness(categories = []) {
    // Equal-weight available categories only. Missing measurements never contribute as zero.
    const available = categories.filter((item) => Number.isFinite(item.score));
    if (!available.length) return { score: null, level: null, nextLevelAt: null, categoryCount: 0, categoryTotal: categories.length, assessmentDate: null, sources: [] };
    const score = Math.round(available.reduce((sum, item) => sum + item.score, 0) / available.length);
    const level = READINESS_LEVELS.find((item) => score >= item.min && score < item.next) || READINESS_LEVELS.at(-1);
    const dates = available.map((item) => dateValue(item.updatedAt)).filter((time) => time != null);
    return {
        score,
        level: level.name,
        nextLevelAt: level.next <= 100 ? level.next : null,
        categoryCount: available.length,
        categoryTotal: categories.length,
        assessmentDate: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
        sources: available.map((item) => item.label),
    };
}

export function buildReadinessInsights({ resume, plan }) {
    const analysis = resume?.analysis || {};
    const strengths = (Array.isArray(analysis.keyStrengths) ? analysis.keyStrengths : []).filter((item) => item?.title).map((item) => ({
        title: item.title,
        evidence: [item.explanation, item.evidence ? `Evidence: “${item.evidence}”` : "", item.section ? `Section: ${item.section}` : ""].filter(Boolean).join(" "),
        to: "/resume-analysis",
        source: "Resume analysis",
    }));
    const improvements = (Array.isArray(analysis.areasForImprovement) ? analysis.areasForImprovement : []).filter((item) => item?.title).map((item) => ({
        title: item.title,
        evidence: [item.why, item.evidence ? `Resume evidence: “${item.evidence}”` : "", item.action, item.section ? `Section: ${item.section}` : ""].filter(Boolean).join(" "),
        priority: item.priority || "medium",
        to: "/resume-analysis",
        source: "Resume analysis",
    }));
    (Array.isArray(plan?.tasks) ? plan.tasks : []).filter((task) => task?.status !== "completed" && task?.skill && task.classification).forEach((task) => improvements.push({
        title: task.title || `Review ${task.skill}`,
        evidence: [task.reason, task.requirement, task.description].filter(Boolean).join(" "),
        priority: task.priority || "medium",
        to: "/preparation-plan",
        source: `Saved plan · ${task.skill}`,
    }));
    return { strengths: strengths.slice(0, 6), improvements: improvements.slice(0, 8) };
}

export function buildReadinessRecommendations({ categories = [], resume, plan }) {
    const recommendations = [];
    const resumeAnalysis = resume?.analysis || {};
    (Array.isArray(resumeAnalysis.recommendations) ? resumeAnalysis.recommendations : []).forEach((item) => {
        if (!item?.title) return;
        recommendations.push({
            title: item.title,
            description: [item.why, item.action, item.evidence ? `Evidence: ${item.evidence}` : ""].filter(Boolean).join(" "),
            priority: item.priority || "medium",
            section: item.section || "Resume",
            to: "/resume-analysis",
            source: "Resume analysis",
        });
    });
    (Array.isArray(plan?.tasks) ? plan.tasks : []).filter((task) => task?.status !== "completed" && task?.title).forEach((task) => recommendations.push({
        title: task.title,
        description: [task.reason, task.description].filter(Boolean).join(" "),
        priority: task.priority || "medium",
        section: task.skill || "Preparation plan",
        to: "/preparation-plan",
        source: "Saved preparation plan",
    }));
    const resumeCategory = categories.find((item) => item.id === "resume");
    if (!Number.isFinite(resumeCategory?.score)) recommendations.push({
        title: "Complete a resume analysis",
        description: "Upload and analyze a resume to add a scored resume-readiness result to this report.",
        priority: "high", section: "Resume & Profile", to: "/resume-analysis", source: "Data coverage",
    });
    const gapCategory = categories.find((item) => item.id === "skillGap");
    if (!Number.isFinite(gapCategory?.score)) recommendations.push({
        title: "Compare your resume with a target role",
        description: "Save a job description, run Skill Gap Analysis, then generate a preparation plan to record requirement results.",
        priority: "medium", section: "Skill Gap Analysis", to: "/skill-gap-analysis", source: "Data coverage",
    });
    if (!Number.isFinite(categories.find((item) => item.id === "technical")?.score)) recommendations.push({
        title: "Technical evaluations are not tracked yet",
        description: "The technical practice page offers topic guidance, but this app does not currently save evaluated sessions for readiness scoring.",
        priority: "low", section: "Technical Skills", to: "/technical-question", source: "Feature limitation",
    });
    if (!Number.isFinite(categories.find((item) => item.id === "behavioral")?.score)) recommendations.push({
        title: "Behavioral evaluations are not tracked yet",
        description: "The behavioral page offers STAR guidance, but this app does not currently save evaluated sessions for readiness scoring.",
        priority: "low", section: "Behavioral Skills", to: "/behavioral-question", source: "Feature limitation",
    });
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return recommendations
        .filter((item, index, all) => all.findIndex((candidate) => candidate.title === item.title) === index)
        .sort((a, b) => (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1))
        .slice(0, 6);
}

export function buildReadinessReportText({ readiness, categories, insights, recommendations, plan, resume }) {
    const lines = [
        "PREPMETRIC — READINESS REPORT",
        `Assessment data date: ${readiness.assessmentDate ? new Date(readiness.assessmentDate).toLocaleString() : "Unavailable"}`,
        `Overall readiness: ${readiness.score == null ? "Not available" : `${readiness.score}% (${readiness.level}${readiness.categoryCount < readiness.categoryTotal ? ", partial data" : ""})`}`,
        `Coverage: ${readiness.categoryCount} of ${readiness.categoryTotal} displayed categories have a recorded score.`,
        "",
        "METHOD",
        "Overall readiness is the equal-weight arithmetic mean of available Resume & Profile and saved Skill Gap Analysis scores. Missing categories are excluded, not treated as zero. Skill Gap Analysis is matched requirements / classified requirements. Technical and behavioral results are not currently persisted.",
        `Resume scoring method: ${resume?.analysis?.scoringMethod || "Uses the saved PrepMetric resume-readiness score and rubric breakdown."}`,
        "",
        "CATEGORY SCORES",
        ...categories.map((item) => `${item.label}: ${Number.isFinite(item.score) ? `${Math.round(item.score)}%` : "Not available"} — ${item.source}`),
        "",
        "RESUME RUBRIC BREAKDOWN",
        ...(Array.isArray(resume?.analysis?.scoreBreakdown) && resume.analysis.scoreBreakdown.length
            ? resume.analysis.scoreBreakdown.map((item) => `- ${item.name}: ${item.score}/${item.maxScore} — ${item.feedback || ""}`)
            : ["- No saved resume rubric breakdown"]),
        "",
        "DATA SOURCES",
        ...(readiness.sources.length ? readiness.sources : ["No scored data available"]),
        "",
        "STRENGTHS",
        ...(insights.strengths.length ? insights.strengths.map((item) => `- ${item.title}: ${item.evidence}`) : ["- No evidence-based strengths recorded"]),
        "",
        "AREAS TO IMPROVE",
        ...(insights.improvements.length ? insights.improvements.map((item) => `- [${item.priority}] ${item.title}: ${item.evidence}`) : ["- No recorded improvement items"]),
        "",
        "RECOMMENDATIONS",
        ...(recommendations.length ? recommendations.map((item) => `- [${item.priority}] ${item.title}: ${item.description}`) : ["- No recommendations available"]),
        "",
        `Saved preparation plan: ${plan?.targetRole || "No saved plan"}`,
        "This report summarizes records saved in PrepMetric. It is not a hiring prediction.",
    ];
    return lines.join("\n");
}
