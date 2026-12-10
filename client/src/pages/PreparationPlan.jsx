
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle, ArrowRight, BookOpenCheck, CalendarDays,
    CheckCircle2, Clock3, Code2, FileCheck2, Flame,
    Goal, Map, MessageSquareText, Target, UsersRound,
    RefreshCw, CircleCheck, LoaderCircle,
} from "lucide-react";

import api from "../services/api";
import "../styles/preparationPlan.css";

const modules = [
    {
        title: "Resume Analysis",
        description: "Review your resume and explore supported feedback.",
        to: "/resume-analysis",
        Icon: FileCheck2,
        color: "purple",
    },
    {
        title: "Technical Questions",
        description: "Choose a topic and difficulty for technical practice.",
        to: "/technical-question",
        Icon: Code2,
        color: "blue",
    },
    {
        title: "Behavioral Questions",
        description: "Explore behavioral question focus areas.",
        to: "/behavioral-question",
        Icon: UsersRound,
        color: "green",
    },
    {
        title: "Mock Interviews",
        description: "View the mock interview practice options.",
        to: "/mock-interviews",
        Icon: MessageSquareText,
        color: "amber",
    },
];

const roadmap = [
    {
        title: "Resume Preparation",
        description: "Analyze and improve your resume.",
        to: "/resume-analysis",
        Icon: FileCheck2,
    },
    {
        title: "Job & Skill Analysis",
        description: "Review job requirements and skill matches.",
        to: "/skill-gap-analysis",
        Icon: Target,
    },
    {
        title: "Technical Preparation",
        description: "Practice technical concepts and questions.",
        to: "/technical-question",
        Icon: Code2,
    },
    {
        title: "Behavioral Preparation",
        description: "Practice behavioral questions and STAR responses.",
        to: "/behavioral-question",
        Icon: UsersRound,
    },
    {
        title: "Mock Interviews",
        description: "Explore realistic interview practice.",
        to: "/mock-interviews",
        Icon: MessageSquareText,
    },
    {
        title: "Company Preparation",
        description: "Review general tracks and saved task progress.",
        to: "/company-preparation",
        Icon: Target,
        color: "blue",
    },
];

const dateFormat = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
});

const today = dateFormat.format(new Date());

const weekStartDate = new Date();
weekStartDate.setDate(
    weekStartDate.getDate() -
    ((weekStartDate.getDay() + 6) % 7)
);

const weekEndDate = new Date(weekStartDate);
weekEndDate.setDate(weekEndDate.getDate() + 6);

const weekRange = `${dateFormat.format(weekStartDate)} – ${dateFormat.format(weekEndDate)}`;

const formatMinutes = (minutes = 0) => {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    if (hours === 0) return `${remainingMinutes} min`;
    if (remainingMinutes === 0) return `${hours} hr`;

    return `${hours} hr ${remainingMinutes} min`;
};

const getErrorMessage = (error) =>
    error.response?.data?.message ||
    error.message ||
    "Something went wrong. Please try again.";

async function loadPreparationData() {
    const [planResponse, progressResponse] = await Promise.all([
        api.get("/api/preparation-plans"),
        api.get("/api/preparation-plans/progress"),
    ]);

    const plan = planResponse.data?.plan ||
        (Array.isArray(planResponse.data?.plans) ? planResponse.data.plans[0] : null) ||
        (Array.isArray(planResponse.data) ? planResponse.data[0] : null) ||
        null;

    return { plan, progress: progressResponse.data?.progress || null };
}

function EmptyState({ title, description }) {
    return (
        <div className="plan-empty-state">
            <span><AlertCircle size={18} /></span>
            <strong>{title}</strong>
            <p>{description}</p>
        </div>
    );
}

function MetricCard({
    label,
    value,
    note,
    Icon,
    color,
    percentage = 0,
}) {
    return (
        <article className="plan-metric-card">
            <div className="plan-metric-heading">
                <span className={`plan-icon-tile ${color}`}>
                    <Icon size={17} />
                </span>
                <span>{label}</span>
            </div>

            <strong className="plan-metric-value">{value}</strong>

            <small>{note}</small>

            <div
                className="plan-metric-track"
                role="progressbar"
                aria-label={label}
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={percentage}
            >
                <span style={{ width: `${percentage}%` }} />
            </div>
        </article>
    );
}

function PreparationPlan() {
    const [plan, setPlan] = useState(null);
    const [progress, setProgress] = useState(null);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [updatingTaskId, setUpdatingTaskId] = useState(null);

    const [error, setError] = useState("");
    const [taskError, setTaskError] = useState("");

    const fetchData = useCallback(async (showLoader = true) => {
        try {
            if (!showLoader) {
                setRefreshing(true);
            }

            const { plan: fetchedPlan, progress: fetchedProgress } = await loadPreparationData();
            setError("");
            setPlan(fetchedPlan || null);
            setProgress(fetchedProgress || null);

        } catch (err) {
            console.error("Preparation plan fetch error:", err);
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        loadPreparationData()
            .then(({ plan: fetchedPlan, progress: fetchedProgress }) => {
                if (!active) return;
                setError("");
                setPlan(fetchedPlan || null);
                setProgress(fetchedProgress || null);
            })
            .catch((err) => {
                if (!active) return;
                console.error("Preparation plan fetch error:", err);
                setError(getErrorMessage(err));
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => { active = false; };
    }, []);

    const handleCompleteTask = async (taskId) => {
        try {
            setUpdatingTaskId(taskId);
            setTaskError("");

            await api.patch(
                `/api/preparation-plans/tasks/${taskId}`,
                { status: "completed" }
            );

            // Fetch the latest plan and progress after updating.
            await fetchData(false);

        } catch (err) {
            console.error("Task update error:", err);
            setTaskError(getErrorMessage(err));
        } finally {
            setUpdatingTaskId(null);
        }
    };

    const tasks = plan?.tasks || [];

    const totalTasks = progress?.totalTasks ?? tasks.length;

    const completedTasks =
        progress?.completedTasks ??
        tasks.filter((task) => task.status === "completed").length;

    const remainingTasks =
        progress?.remainingTasks ??
        Math.max(totalTasks - completedTasks, 0);

    const completionPercentage =
        progress?.completionPercentage ??
        (totalTasks
            ? Math.round((completedTasks / totalTasks) * 100)
            : null);

    const estimatedTotalMinutes =
        progress?.estimatedTotalMinutes ??
        tasks.reduce(
            (total, task) => total + (task.estimatedMinutes || 0),
            0
        );

    const completedMinutes =
        progress?.completedMinutes ??
        tasks
            .filter((task) => task.status === "completed")
            .reduce(
                (total, task) => total + (task.estimatedMinutes || 0),
                0
            );

    const remainingMinutes = Math.max(
        estimatedTotalMinutes - completedMinutes,
        0
    );

    const metrics = [
        {
            label: "Tasks Completed",
            value: totalTasks ? completedTasks : "—",
            note: totalTasks ? `Out of ${totalTasks} total tasks` : "No tasks in this plan yet",
            Icon: CheckCircle2,
            color: "purple",
            percentage: completionPercentage ?? 0,
        },
        {
            label: "Tasks Remaining",
            value: totalTasks ? remainingTasks : "—",
            note: totalTasks ? "Tasks still to complete" : "No tasks in this plan yet",
            Icon: BookOpenCheck,
            color: "blue",
            percentage: totalTasks ? (remainingTasks / totalTasks) * 100 : 0,
        },
        {
            label: "Preparation Time",
            value: estimatedTotalMinutes ? formatMinutes(estimatedTotalMinutes) : "—",
            note: estimatedTotalMinutes ? `${formatMinutes(completedMinutes)} estimated completed` : "Task time is not available",
            Icon: Clock3,
            color: "green",
            percentage: estimatedTotalMinutes
                ? (completedMinutes / estimatedTotalMinutes) * 100
                : 0,
        },
        {
            label: "Current Streak",
            value: "—",
            note: "Streak tracking not available",
            Icon: Flame,
            color: "amber",
            percentage: 0,
        },
    ];

    if (loading) {
        return (
            <div className="page-container preparation-plan-page">
                <div className="plan-loading-state">
                    <LoaderCircle size={30} className="plan-spin" />
                    <p>Loading your preparation plan...</p>
                </div>
            </div>
        );
    }

    if (error && !plan) {
        return (
            <div className="page-container preparation-plan-page">
                <div className="plan-error-state">
                    <AlertCircle size={28} />
                    <h2>Unable to load preparation plan</h2>
                    <p>{error}</p>
                    <button
                        className="plan-retry-button"
                        onClick={() => fetchData()}
                    >
                        <RefreshCw size={15} />
                        Try Again
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container preparation-plan-page">

            <header className="page-header plan-page-header">
                <h1>Preparation Plan</h1>
                <p>
                    Follow your personalized preparation roadmap and stay
                    on track for your target interview.
                </p>
            </header>

            {/* Preparation Overview */}

            <section className="plan-overview-card">
                <div className="plan-overview-main">
                    <span className="plan-overview-icon">
                        <Map size={20} />
                    </span>

                    <div className="plan-overview-copy">
                        <span className="plan-eyebrow">
                            YOUR PREPARATION PLAN
                        </span>

                        <h2>
                            {plan?.targetRole || "Target role not set"}
                        </h2>

                        <span className="plan-personalized-badge">
                            Personalized Plan
                        </span>

                        <p>
                            {plan?.company
                                ? `Preparing for ${plan.company}`
                                : "Your personalized preparation roadmap"}
                        </p>
                    </div>
                </div>

                <div className="plan-completion-summary">
                    <strong>{completionPercentage == null ? "—" : `${completionPercentage}%`}</strong>
                    <span>Plan Completed</span>
                </div>

                <div
                    className="plan-completion-track"
                    role={completionPercentage == null ? undefined : "progressbar"}
                    aria-label={completionPercentage == null ? undefined : "Plan completion"}
                    aria-valuemin={completionPercentage == null ? undefined : "0"}
                    aria-valuemax={completionPercentage == null ? undefined : "100"}
                    aria-valuenow={completionPercentage ?? undefined}
                >
                    <span style={{ width: `${completionPercentage ?? 0}%` }} />
                </div>
            </section>

            {/* Dynamic Metrics */}

            <section
                className="plan-metrics-grid"
                aria-label="Preparation plan metrics"
            >
                {metrics.map((metric) => (
                    <MetricCard key={metric.label} {...metric} />
                ))}
            </section>

            {/* Main Content */}

            <div className="plan-content-grid">

                {/* Preparation Tasks */}

                <section className="plan-panel">
                    <div className="plan-panel-heading">
                        <span className="plan-panel-icon">
                            <CalendarDays size={17} />
                        </span>

                        <div>
                            <h2>Preparation Tasks</h2>
                            <p>
                                Complete your personalized preparation tasks.
                            </p>
                        </div>

                        <span className="plan-date-label">
                            {today}
                        </span>
                    </div>

                    {taskError && (
                        <div className="plan-task-error">
                            <AlertCircle size={15} />
                            {taskError}
                        </div>
                    )}

                    {error && plan && (
                        <div className="plan-task-error">
                            <AlertCircle size={15} />
                            {error}
                        </div>
                    )}

                    {tasks.length === 0 ? (
                        <EmptyState
                            title="No preparation tasks available"
                            description="Generate a preparation plan to see your personalized tasks here."
                        />
                    ) : (
                        <div className="plan-task-list">
                            {tasks.map((task) => {
                                const isCompleted =
                                    task.status === "completed";

                                const isUpdating =
                                    updatingTaskId === task._id;

                                return (
                                    <article
                                        className={`plan-task-card ${
                                            isCompleted ? "completed" : ""
                                        }`}
                                        key={task._id}
                                    >
                                        <div className="plan-task-top">
                                            <div className="plan-task-title">
                                                <span className="plan-task-check">
                                                    {isCompleted ? (
                                                        <CircleCheck
                                                            size={19}
                                                        />
                                                    ) : (
                                                        <CheckCircle2
                                                            size={19}
                                                        />
                                                    )}
                                                </span>

                                                <div>
                                                    <h3>{task.title}</h3>
                                                    <span className="plan-task-skill">
                                                        {task.skill}
                                                    </span>
                                                </div>
                                            </div>

                                            <span
                                                className={`plan-task-status ${
                                                    isCompleted
                                                        ? "completed"
                                                        : "pending"
                                                }`}
                                            >
                                                {isCompleted
                                                    ? "Completed"
                                                    : "Pending"}
                                            </span>
                                        </div>

                                        <p className="plan-task-description">
                                            {task.description}
                                        </p>

                                        <div className="plan-task-tags">
                                            <span>
                                                {task.classification?.replace(
                                                    /_/g,
                                                    " "
                                                )}
                                            </span>

                                            <span
                                                className={`priority-${task.priority}`}
                                            >
                                                {task.priority} priority
                                            </span>

                                            <span>
                                                <Clock3 size={12} />
                                                {formatMinutes(
                                                    task.estimatedMinutes
                                                )}
                                            </span>
                                        </div>

                                        {task.reason && (
                                            <div className="plan-task-reason">
                                                <strong>AI explanation:</strong>
                                                <p>{task.reason}</p>
                                            </div>
                                        )}

                                        {!isCompleted && (
                                            <button
                                                className="plan-complete-button"
                                                onClick={() =>
                                                    handleCompleteTask(
                                                        task._id
                                                    )
                                                }
                                                disabled={
                                                    updatingTaskId !== null
                                                }
                                            >
                                                {isUpdating ? (
                                                    <>
                                                        <LoaderCircle
                                                            size={14}
                                                            className="plan-spin"
                                                        />
                                                        Updating...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2
                                                            size={14}
                                                        />
                                                        Mark as Completed
                                                    </>
                                                )}
                                            </button>
                                        )}

                                        {isCompleted && (
                                            <div className="plan-completed-label">
                                                <CheckCircle2 size={14} />
                                                Task completed successfully
                                            </div>
                                        )}
                                    </article>
                                );
                            })}
                        </div>
                    )}

                    <div className="plan-module-links">
                        {modules.map(
                            ({ title, description, to, Icon, color }) => (
                                <Link
                                    to={to}
                                    className="plan-module-link"
                                    key={title}
                                >
                                    <span className={`plan-icon-tile ${color}`}>
                                        <Icon size={15} />
                                    </span>

                                    <span className="plan-module-copy">
                                        <strong>{title}</strong>
                                        <small>{description}</small>
                                    </span>

                                    <ArrowRight size={14} />
                                </Link>
                            )
                        )}
                    </div>
                </section>

                {/* Weekly Goals */}

                <section className="plan-panel">
                    <div className="plan-panel-heading">
                        <span className="plan-panel-icon">
                            <Goal size={17} />
                        </span>

                        <div>
                            <h2>Weekly Goals</h2>
                            <p>Your preparation targets for this week.</p>
                        </div>
                    </div>

                    <p className="plan-week-label">
                        Current week · {weekRange}
                    </p>

                    <EmptyState
                        title="Weekly goals not configured"
                        description="Your preparation tasks are available in the checklist. Weekly goal tracking can be added separately."
                    />

                    <div className="plan-time-summary">
                        <div>
                            <span>Estimated preparation time</span>
                            <strong>
                                {formatMinutes(estimatedTotalMinutes)}
                            </strong>
                        </div>

                        <div>
                            <span>Remaining estimated time</span>
                            <strong>
                                {formatMinutes(remainingMinutes)}
                            </strong>
                        </div>
                    </div>
                </section>
            </div>

            {/* Preparation Roadmap */}

            <section className="plan-panel plan-roadmap-panel">
                <div className="plan-panel-heading">
                    <span className="plan-panel-icon">
                        <Map size={17} />
                    </span>

                    <div>
                        <h2>Preparation Roadmap</h2>
                        <p>
                            Suggested module order for your interview preparation.
                        </p>
                    </div>

                    <span className="plan-role-placeholder">
                        {plan?.targetRole || "Target role not set"}
                    </span>
                </div>

                <div className="plan-roadmap-grid">
                    {roadmap.map(
                        ({ title, description, to, Icon }, index) => (
                            <article
                                className="plan-roadmap-stage"
                                key={title}
                            >
                                <div className="plan-roadmap-marker">
                                    {index + 1}
                                </div>

                                <span className="plan-roadmap-icon">
                                    <Icon size={16} />
                                </span>

                                <h3>{title}</h3>
                                <p>{description}</p>

                                <span className="plan-stage-status">
                                    Explore module
                                </span>

                                <Link to={to}>
                                    Open module <ArrowRight size={12} />
                                </Link>
                            </article>
                        )
                    )}
                </div>
            </section>

            {/* Refresh */}

            <div className="plan-refresh-row">
                <button
                    className="plan-refresh-button"
                    onClick={() => fetchData(false)}
                    disabled={refreshing || updatingTaskId !== null}
                >
                    <RefreshCw
                        size={14}
                        className={refreshing ? "plan-spin" : ""}
                    />
                    {refreshing ? "Refreshing..." : "Refresh Progress"}
                </button>
            </div>
        </div>
    );
}

export default PreparationPlan;
