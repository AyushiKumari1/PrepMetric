export const companyTracks = [
    { company: "Google", focus: ["Algorithms and data structures", "Problem decomposition", "System design fundamentals", "Behavioral stories using specific examples"], role: "Software Development Engineer" },
    { company: "Microsoft", focus: ["Data structures and algorithms", "Object-oriented design", "Distributed systems fundamentals", "Collaboration and growth mindset examples"], role: "Software Engineer" },
    { company: "Amazon", focus: ["Coding fundamentals", "Scalable service design", "Operational ownership", "Behavioral examples organized around leadership principles"], role: "Software Development Engineer" },
    { company: "Salesforce", focus: ["Role-specific coding practice", "Object-oriented programming", "Cloud and API fundamentals", "Customer-focused behavioral examples"], role: "Software Engineer" },
    { company: "Atlassian", focus: ["Data structures and algorithms", "Practical software design", "Team collaboration", "Examples of delivering customer value"], role: "Software Engineer" },
    { company: "JPMorgan Chase", focus: ["Core Java or selected language", "SQL and data handling", "Networking and operating systems", "Clear communication and risk awareness"], role: "Technology Analyst" },
    { company: "Oracle", focus: ["Language fundamentals", "Database and SQL concepts", "Algorithms and complexity", "Project ownership and collaboration"], role: "Software Developer" },
    { company: "Adobe", focus: ["Algorithms and problem solving", "Core computer science", "Design tradeoffs", "Product and user focused examples"], role: "Software Development Engineer" },
    { company: "Zomato", focus: ["Practical coding and data structures", "Backend or frontend role fundamentals", "Scalable product systems", "Customer and execution focused examples"], role: "Software Engineer" },
];

export function matchesPreparationFocus(task, focus) {
    const text = typeof task === "string" ? task.toLowerCase() : "";
    const words = focus.toLowerCase().split(/[^a-z0-9+#.]+/).filter((word) => word.length > 3);
    return words.some((word) => text.includes(word));
}

export function getCompanyTrackProgress(tasks, focusAreas) {
    const savedTasks = Array.isArray(tasks) ? tasks : [];
    const tasksForFocus = (focus) => savedTasks.filter((task) => {
        const text = `${task.skill || ""} ${task.title || ""} ${task.description || ""}`;
        return matchesPreparationFocus(text, focus);
    });
    const areas = focusAreas.map((focus) => ({ focus, tasks: tasksForFocus(focus) }));
    const relevantTasks = new Set(areas.flatMap((area) => area.tasks));
    const relevant = savedTasks.filter((task) => relevantTasks.has(task));
    const done = relevant.filter((task) => task.status === "completed").length;
    const trackedAreas = areas.filter((area) => area.tasks.length > 0);
    const untrackedAreas = areas.filter((area) => area.tasks.length === 0).map((area) => area.focus);
    return {
        relevant,
        done,
        percent: relevant.length ? Math.round(done / relevant.length * 100) : null,
        trackedAreas: trackedAreas.length,
        totalAreas: focusAreas.length,
        untrackedAreas,
    };
}
