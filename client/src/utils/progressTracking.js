export function getLatestResumeResult(history = []) {
    return history
        .filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore))
        .sort((a, b) => new Date(b.analyzedAt || b.createdAt || 0) - new Date(a.analyzedAt || a.createdAt || 0))[0] || null;
}

export async function fetchProgressData(apiClient) {
    const [historyResult, planResult] = await Promise.allSettled([
        apiClient.get("/api/resume/history"),
        apiClient.get("/api/preparation-plans"),
    ]);
    const historyFailed = historyResult.status === "rejected";
    const planFailed = planResult.status === "rejected";
    const planMissing = planFailed && planResult.reason?.response?.status === 404;
    return {
        resumeHistory: historyFailed ? [] : Array.isArray(historyResult.value.data?.resumes) ? historyResult.value.data.resumes : [],
        historyError: historyFailed ? historyResult.reason?.response?.data?.message || "Resume history could not be loaded." : "",
        plan: planFailed ? null : planResult.value.data?.plan || null,
        planError: planFailed && !planMissing ? planResult.reason?.response?.data?.message || "Preparation plan data could not be loaded." : "",
    };
}

export function getPlanTaskProgress(tasks = []) {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.status === "completed").length;
    // A zero-task plan has no meaningful percentage; a populated plan with no completions is a real 0%.
    return { total, completed, percentage: total ? (completed / total) * 100 : null };
}

export function buildProgressTimeline({ history = [], tasks = [], totalTasks = tasks.length, rangeEnd, days }) {
    const cutoff = rangeEnd - days * 86400000;
    const events = [];
    // Include only completed server results; pending analyses and missing scores are not progress points.
    history.filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore)).forEach((item) => {
        const time = new Date(item.analyzedAt || item.createdAt).getTime();
        if (Number.isFinite(time) && time >= cutoff && time <= rangeEnd) events.push({ time, resumeScore: item.resumeScore });
    });

    const completed = tasks
        .filter((task) => task.status === "completed" && task.completedAt)
        .map((task) => ({ time: new Date(task.completedAt).getTime() }))
        .filter((item) => Number.isFinite(item.time))
        .sort((a, b) => a.time - b.time);
    const beforeRange = completed.filter((item) => item.time < cutoff).length;
    const inRange = completed.filter((item) => item.time >= cutoff && item.time <= rangeEnd);
    // Plan series uses completed task timestamps divided by the current plan task count.
    inRange.forEach((item, index) => events.push({
        time: item.time,
        planTasks: totalTasks ? ((beforeRange + index + 1) / totalTasks) * 100 : null,
    }));

    const byDay = new Map();
    events.sort((a, b) => a.time - b.time).forEach((item) => {
        const date = new Date(item.time);
        const key = date.toISOString().slice(0, 10);
        const point = byDay.get(key) || { time: item.time };
        point.time = Math.max(point.time, item.time);
        if (item.resumeScore != null) point.resumeScore = item.resumeScore;
        if (item.planTasks != null) point.planTasks = item.planTasks;
        byDay.set(key, point);
    });
    return [...byDay.values()].sort((a, b) => a.time - b.time);
}

export function buildRecordedActivity(history = [], tasks = []) {
    const resumeItems = history
        .filter((item) => item?.status === "completed" && Number.isFinite(item.resumeScore))
        .map((item) => ({
            id: `resume-${item.id}-${item.versionId || "current"}`,
            title: "Resume analysis completed",
            detail: `${item.fileName || "Resume"} · score ${item.resumeScore}%`,
            date: item.analyzedAt || item.createdAt,
            to: "/resume-analysis",
            icon: "resume",
        }));
    const taskItems = tasks
        .filter((task) => task.status === "completed" && task.completedAt)
        .map((task) => ({
            id: `task-${task._id}`,
            title: task.title || task.skill || "Preparation task completed",
            detail: task.skill ? `Preparation plan · ${task.skill}` : "Preparation plan task",
            date: task.completedAt,
            to: "/preparation-plan",
            icon: "task",
        }));
    return [...resumeItems, ...taskItems]
        .filter((item) => item.date && Number.isFinite(new Date(item.date).getTime()))
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 10);
}

export function readProgressGoals(storage) {
    try {
        const currentStorage = storage || globalThis.localStorage;
        const value = JSON.parse(currentStorage?.getItem("prepmetric-progress-goals-v1") || "[]");
        return {
            goals: Array.isArray(value) ? value.filter((goal) => goal && typeof goal.id === "string") : [],
            error: "",
        };
    } catch {
        return { goals: [], error: "Saved goals could not be read from this browser. You can retry by refreshing the page." };
    }
}

export function writeProgressGoals(goals, storage) {
    try {
        const currentStorage = storage || globalThis.localStorage;
        if (!currentStorage) throw new Error("Storage is unavailable");
        currentStorage.setItem("prepmetric-progress-goals-v1", JSON.stringify(goals));
        return { ok: true, error: "" };
    } catch {
        return { ok: false, error: "Goal changes could not be saved in this browser. Check available storage and try again." };
    }
}
