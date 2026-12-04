import { loadReadinessData, getReadinessCategories, assessReadiness } from "./readinessReport.js";

const errorText = (error, fallback) => error?.response?.data?.message || fallback;
const validTime = (value) => {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : null;
};

export async function loadDashboardData(apiClient) {
    const [readinessResult, jobsResult, practiceResult, profileResult] = await Promise.allSettled([
        loadReadinessData(apiClient),
        apiClient.get("/api/job-descriptions"),
        apiClient.get("/api/technical-practice/sessions"),
        apiClient.get("/api/auth/profile"),
    ]);
    const readiness = readinessResult.status === "fulfilled" ? readinessResult.value : {
        history: [], latestResume: null, resume: null, plan: null,
        errors: { history: errorText(readinessResult.reason, "Resume and plan data could not be loaded."), resume: "", plan: "" },
    };
    const jobsFailed = jobsResult.status === "rejected" || !Array.isArray(jobsResult.value?.data?.jobDescriptions);
    const practiceFailed = practiceResult.status === "rejected" || !Array.isArray(practiceResult.value?.data?.sessions);
    const profileFailed = profileResult.status === "rejected";
    return {
        readiness,
        jobDescriptions: jobsFailed ? [] : jobsResult.value.data.jobDescriptions,
        technicalSessions: practiceFailed ? [] : practiceResult.value.data.sessions,
        profile: profileFailed ? null : profileResult.value.data?.user || null,
        errors: {
            resumeHistory: readiness.errors?.history || "",
            resumeDetails: readiness.errors?.resume || "",
            plan: readiness.errors?.plan || "",
            jobDescriptions: jobsFailed ? errorText(jobsResult.reason, "Saved job descriptions returned an invalid response.") : "",
            technicalPractice: practiceFailed ? errorText(practiceResult.reason, "Technical practice history returned an invalid response.") : "",
            profile: profileFailed ? errorText(profileResult.reason, "Profile details could not be loaded.") : "",
        },
    };
}

export function getDashboardSummary(data) {
    const readiness = data?.readiness || {};
    const categories = getReadinessCategories({ resume: readiness.resume, latestResume: readiness.latestResume, plan: readiness.plan });
    const readinessScore = assessReadiness(categories);
    const evaluatedQuestions = (data?.technicalSessions || []).flatMap((session) => session.questions || [])
        .filter((question) => Number.isFinite(question.evaluation?.score));
    const topicCount = new Set(evaluatedQuestions.map((question) => question.topic).filter(Boolean)).size;
    const completedInterviews = null; // The application has no completed mock-interview record source.
    const tasks = Array.isArray(readiness.plan?.tasks) ? readiness.plan.tasks : [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((task) => task.status === "completed").length;
    return {
        readiness: readinessScore.score,
        readinessUpdatedAt: readinessScore.assessmentDate,
        readinessNote: readinessScore.score == null
            ? "Analyze a resume or save a role plan to establish a baseline."
            : `${readinessScore.categoryCount} of ${readinessScore.categoryTotal} readiness categories available; scores are averaged equally and missing categories are excluded.`,
        interviewCount: completedInterviews,
        interviewNote: "Completed interview sessions are not recorded by this version yet.",
        topicsPracticed: topicCount || null,
        topicsNote: topicCount ? "Distinct technical topics with evaluated answers" : "No evaluated technical topics recorded yet.",
        completedTasks,
        totalTasks,
        taskProgress: totalTasks ? completedTasks / totalTasks * 100 : null,
    };
}

export function getDashboardNextAction(data) {
    const errors = data?.errors || {};
    const retrySources = [errors.resumeHistory, errors.plan, errors.jobDescriptions, errors.technicalPractice].filter(Boolean);
    if (retrySources.length) return {
        type: "retry", title: "Refresh your preparation data", description: "Some saved records could not be checked, so the next step may be incomplete.", label: "Retry dashboard data", reason: retrySources[0],
    };
    const readiness = data?.readiness || {};
    if (!readiness.latestResume) return {
        type: "link", title: "Start with your resume", description: "Upload and analyze your resume to get your first evidence-based readiness feedback.", label: "Analyze your resume", to: "/resume-analysis", reason: "No completed resume analysis is recorded yet.",
    };
    if (!(data.jobDescriptions || []).length) return {
        type: "link", title: "Add a target role", description: "Save a job description so PrepMetric can compare its requirements with your resume.", label: "Save a job description", to: "/job-description", reason: "Your resume analysis is ready; a saved role is the next input for skill-gap analysis.",
    };
    if (!readiness.plan) return {
        type: "link", title: "Compare your skills with a role", description: "Choose one of your saved job descriptions and review the requirements supported by your resume.", label: "Run Skill Gap Analysis", to: "/skill-gap-analysis", reason: "A target role is saved, but no preparation plan is recorded yet.",
    };
    const pendingTasks = (readiness.plan.tasks || []).filter((task) => task.status !== "completed");
    if (pendingTasks.length) return {
        type: "link", title: "Work on your preparation plan", description: `${pendingTasks.length} plan ${pendingTasks.length === 1 ? "task is" : "tasks are"} still open. Continue with the next recorded action.`, label: "Open preparation plan", to: "/preparation-plan", reason: "Your saved plan has pending tasks.",
    };
    return {
        type: "link", title: "Practice a technical topic", description: "Start a real question session and save evaluated answers to build your practice history.", label: "Start technical practice", to: "/technical-question", reason: "Your saved plan is complete; technical practice is the next available recorded activity.",
    };
}

export function hasDashboardHistory(data) {
    const readiness = data?.readiness || {};
    const sessions = data?.technicalSessions || [];
    return Boolean(readiness.latestResume || (readiness.history || []).length || readiness.plan || (data?.jobDescriptions || []).length || sessions.length);
}

export function getDashboardActivity(data) {
    const items = [];
    const readiness = data?.readiness || {};
    (readiness.history || []).filter((item) => item?.status === "completed" && validTime(item.analyzedAt || item.createdAt) != null).forEach((item) => {
        items.push({
            id: `resume-${item.id}-${item.versionId || "current"}`,
            title: "Resume analysis completed",
            detail: Number.isFinite(item.resumeScore) ? `${item.fileName || "Resume"} · readiness ${item.resumeScore}%` : (item.fileName || "Resume analysis result saved"),
            date: item.analyzedAt || item.createdAt, to: "/resume-analysis", kind: "resume",
        });
    });
    (data?.jobDescriptions || []).forEach((job) => {
        if (validTime(job.createdAt) == null) return;
        items.push({ id: `job-${job._id}`, title: "Target role saved", detail: [job.title, job.company].filter(Boolean).join(" · "), date: job.createdAt, to: "/job-description", kind: "job" });
    });
    const plan = readiness.plan;
    if (plan && validTime(plan.generatedAt || plan.createdAt) != null) items.push({
        id: `plan-${plan._id || plan.id}`, title: "Preparation plan created", detail: plan.targetRole || "Saved role plan", date: plan.generatedAt || plan.createdAt, to: "/preparation-plan", kind: "plan",
    });
    (plan?.tasks || []).filter((task) => task.status === "completed" && validTime(task.completedAt) != null).forEach((task) => items.push({
        id: `task-${task._id}`, title: task.title || task.skill || "Plan task completed", detail: task.skill ? `Preparation plan · ${task.skill}` : "Preparation plan task", date: task.completedAt, to: "/preparation-plan", kind: "task",
    }));
    (data?.technicalSessions || []).filter((session) => validTime(session.completedAt || session.createdAt) != null).forEach((session) => {
        const evaluated = (session.questions || []).filter((question) => Number.isFinite(question.evaluation?.score)).length;
        const completed = session.status === "completed";
        items.push({ id: `practice-${session._id}`, title: completed ? "Technical practice completed" : "Technical practice started", detail: `${session.topic} · ${session.difficulty} · ${evaluated} evaluated answers`, date: completed ? session.completedAt : session.createdAt, to: "/technical-question", kind: "practice" });
    });
    return items.sort((a, b) => validTime(b.date) - validTime(a.date)).slice(0, 5);
}

export function getDashboardIssues(errors = {}) {
    return [
        ["Resume results", errors.resumeHistory],
        ["Resume details", errors.resumeDetails],
        ["Preparation plan", errors.plan],
        ["Saved roles", errors.jobDescriptions],
        ["Technical practice", errors.technicalPractice],
        ["Profile", errors.profile],
    ].filter(([, message]) => Boolean(message)).map(([source, message]) => ({ source, message }));
}
