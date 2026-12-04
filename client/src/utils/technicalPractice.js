export const TECHNICAL_TOPICS = ["JavaScript", "React", "Node.js", "MongoDB", "Data Structures", "System Design"];

export function filterTechnicalSessions(sessions, { topic = "All Topics", difficulty = "All Difficulties" } = {}) {
    return (sessions || []).filter((session) =>
        (difficulty === "All Difficulties" || session.difficulty === difficulty) &&
        (topic === "All Topics" || (session.questions || []).some((question) => question.topic === topic))
    );
}

export function calculateTechnicalMetrics(sessions = []) {
    // Attempted = saved non-empty answers. Average = rounded arithmetic mean
    // of evaluated scores only; no evaluations means null, not zero.
    const questions = sessions.flatMap((session) => session.questions || []);
    const attempted = questions.filter((question) => Boolean(question.submittedAt && question.answer?.trim()));
    const evaluated = attempted.filter((question) => Number.isFinite(question.evaluation?.score));
    const averageScore = evaluated.length
        ? Math.round(evaluated.reduce((sum, question) => sum + question.evaluation.score, 0) / evaluated.length)
        : null;
    const topicMap = new Map();
    evaluated.forEach((question) => {
        const current = topicMap.get(question.topic) || { topic: question.topic, count: 0, total: 0, correct: 0, lastPracticedAt: null };
        current.count += 1;
        current.total += question.evaluation.score;
        if (question.evaluation.assessment === "correct") current.correct += 1;
        const date = question.evaluation.evaluatedAt || question.submittedAt;
        if (date && (!current.lastPracticedAt || new Date(date) > new Date(current.lastPracticedAt))) current.lastPracticedAt = date;
        topicMap.set(question.topic, current);
    });
    return {
        questionsAttempted: attempted.length,
        evaluatedAnswers: evaluated.length,
        averageScore,
        aiRatedCorrectAnswers: evaluated.filter((question) => question.evaluation.assessment === "correct").length,
        topicAccuracy: [...topicMap.values()].map((item) => ({ ...item, averageScore: Math.round(item.total / item.count) }))
    };
}
