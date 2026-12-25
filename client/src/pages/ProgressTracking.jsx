import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle, ArrowRight, BarChart3, Brain, CalendarClock, Check, CheckCircle2,
    Code2, Edit3, FileText, Goal, LoaderCircle, PieChart, Plus, Target,
    Trash2, X,
} from "lucide-react";
import api from "../services/api";
import { buildProgressTimeline, buildRecordedActivity, fetchProgressData, getLatestResumeResult, getPlanTaskProgress, readProgressGoals, writeProgressGoals } from "../utils/progressTracking";
import "../styles/progressTracking.css";

const ranges = { "Last 4 Weeks": 28, "Last 8 Weeks": 56, "Last 12 Weeks": 84 };

function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function SummaryCard({ label, Icon, color, value, note, updated, to, formula }) {
    const available = Number.isFinite(value);
    return <article className="tracking-summary-card">
        <div className="tracking-summary-top"><span className={`tracking-icon ${color}`}><Icon size={17}/></span><span>{label}</span></div>
        <strong className="tracking-summary-value">{available ? `${Math.round(value)}%` : "—"}</strong>
        {available ? <div className="tracking-progress-track" role="progressbar" aria-label={`${label} ${Math.round(value)} percent`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(value)}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }}/></div> : <div className="tracking-progress-track unavailable" aria-hidden="true"/>}
        <small>{note}</small>
        <small className="tracking-updated">{updated ? `Updated ${formatDate(updated)}` : "No recorded result yet"}</small>
        <details className="tracking-formula"><summary>How this is calculated</summary><p>{formula}</p></details>
        {!available && to && <Link className="tracking-card-link" to={to}>Get started <ArrowRight size={13}/></Link>}
    </article>;
}

function PanelHeading({ Icon, title, description, action }) {
    return <div className="tracking-panel-heading">
        <span className="tracking-panel-icon"><Icon size={17}/></span>
        <div className="tracking-heading-copy"><h2>{title}</h2><p>{description}</p></div>
        {action}
    </div>;
}

function EmptyState({ title, description, to, action, onAction }) {
    return <div className="tracking-empty-state">
        <span><AlertCircle size={19}/></span><strong>{title}</strong><p>{description}</p>
        {to && <Link to={to}>{action || "Open module"}<ArrowRight size={14}/></Link>}
        {onAction && <button className="tracking-inline-action" type="button" onClick={onAction}>{action || "Retry"}<ArrowRight size={14}/></button>}
    </div>;
}

function GoalForm({ initial, completedTasks, onSave, onCancel }) {
    const [title, setTitle] = useState(initial?.title || "");
    const [target, setTarget] = useState(initial?.target || "");
    const [progress, setProgress] = useState(initial?.progress || 0);
    const [dueDate, setDueDate] = useState(initial?.dueDate || "");
    const [nextStep, setNextStep] = useState(initial?.nextStep || "");
    const [source, setSource] = useState(initial?.source || "manual");
    const [error, setError] = useState("");

    const submit = (event) => {
        event.preventDefault();
        const targetValue = Number(target);
        if (!title.trim() || !Number.isFinite(targetValue) || targetValue <= 0 || !dueDate || !nextStep.trim()) {
            setError("Add a goal, a target greater than zero, a due date, and a next step.");
            return;
        }
        onSave({
            ...(initial || {}),
            id: initial?.id || globalThis.crypto?.randomUUID?.() || `goal-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            title: title.trim(),
            target: targetValue,
            progress: source === "planTasks" ? completedTasks : Math.max(0, Math.min(targetValue, Number(progress) || 0)),
            dueDate,
            nextStep: nextStep.trim(),
            source,
            completed: Boolean(initial?.completed),
        });
    };

    return <form className="tracking-goal-form" onSubmit={submit}>
        <label>Goal<input autoFocus maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Finish preparation plan tasks" required/></label>
        <div className="tracking-goal-form-row">
            <label>Progress source<select value={source} onChange={(event) => setSource(event.target.value)}><option value="manual">I’ll update progress</option><option value="planTasks">Completed plan tasks</option></select></label>
            <label>Target<input type="number" min="1" max="100000" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="e.g. 5" required/></label>
        </div>
        {source === "manual" ? <label>Current progress<input type="number" min="0" max={target || 100000} value={progress} onChange={(event) => setProgress(event.target.value)} /></label> : <p className="tracking-goal-source-note">Current progress is linked to your preparation plan: {completedTasks} completed tasks.</p>}
        <div className="tracking-goal-form-row">
            <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required/></label>
            <label>Next step<input maxLength={160} value={nextStep} onChange={(event) => setNextStep(event.target.value)} placeholder="What will you do next?" required/></label>
        </div>
        {error && <p className="tracking-goal-error" role="alert">{error}</p>}
        <div className="tracking-goal-form-actions"><button type="button" className="tracking-secondary-button" onClick={onCancel}><X size={14}/>Cancel</button><button type="submit" className="tracking-primary-button"><Check size={14}/>{initial ? "Save goal" : "Add goal"}</button></div>
    </form>;
}

function ProgressChart({ data, period, rangeEnd }) {
    const width = 760;
    const height = 245;
    const left = 44;
    const right = 18;
    const top = 12;
    const bottom = 32;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const start = rangeEnd - ranges[period] * 86400000;
    const span = Math.max(rangeEnd - start, 1);
    const xFor = (time) => left + ((time - start) / span) * chartWidth;
    const yFor = (value) => top + (1 - value / 100) * chartHeight;
    const series = [
        { key: "resumeScore", label: "Resume readiness", color: "#60a5fa" },
        { key: "planTasks", label: "Plan tasks completed", color: "#8b65ff" },
    ];
    const dateTicks = [0, 0.5, 1].map((fraction) => start + span * fraction);

    return <div className="tracking-chart-wrap">
        <svg className="tracking-svg-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Recorded resume readiness and preparation plan progress over the ${period.toLowerCase()}`}>
            <title>Recorded progress over time. Unrecorded intervals are left blank.</title>
            {[0, 25, 50, 75, 100].map((value) => {
                const y = yFor(value);
                return <g key={value}><line x1={left} x2={width - right} y1={y} y2={y} className="tracking-chart-gridline"/><text x={left - 8} y={y + 3} textAnchor="end" className="tracking-chart-axis-label">{value}%</text></g>;
            })}
            {dateTicks.map((time, index) => <g key={time}><line x1={xFor(time)} x2={xFor(time)} y1={top} y2={top + chartHeight} className="tracking-chart-gridline vertical"/><text x={xFor(time)} y={height - 8} textAnchor={index === 0 ? "start" : index === dateTicks.length - 1 ? "end" : "middle"} className="tracking-chart-axis-label">{new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</text></g>)}
            {series.map(({ key, color }) => {
                let path = "";
                let previousWasMissing = true;
                data.forEach((point) => {
                    const value = point[key];
                    if (!Number.isFinite(value)) { previousWasMissing = true; return; }
                    path += `${previousWasMissing ? "M" : "L"}${xFor(point.time)},${yFor(value)} `;
                    previousWasMissing = false;
                });
                return <g key={key}>
                    <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    {data.filter((point) => Number.isFinite(point[key])).map((point) => <circle key={`${key}-${point.time}`} cx={xFor(point.time)} cy={yFor(point[key])} r="3.5" fill={color} stroke="var(--tracking-card)" strokeWidth="2"><title>{`${series.find((item) => item.key === key).label}: ${Math.round(point[key])}% on ${new Date(point.time).toLocaleDateString()}`}</title></circle>)}
                </g>;
            })}
        </svg>
        <div className="tracking-chart-legend" aria-hidden="true">{series.map((item) => <span key={item.key}><i style={{ background: item.color }}/>{item.label}</span>)}</div>
    </div>;
}

function ProgressTracking() {
    const [period, setPeriod] = useState("Last 8 Weeks");
    const [loading, setLoading] = useState(true);
    const [historyError, setHistoryError] = useState("");
    const [planError, setPlanError] = useState("");
    const [resumeHistory, setResumeHistory] = useState([]);
    const [plan, setPlan] = useState(null);
    const [goalState, setGoalState] = useState(readProgressGoals);
    const [rangeEnd, setRangeEnd] = useState(() => Date.now());
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [editingGoal, setEditingGoal] = useState(null);
    const [showGoalForm, setShowGoalForm] = useState(false);
    const [goalMessage, setGoalMessage] = useState("");
    const goals = goalState.goals;

    const applyProgressData = useCallback((result) => {
        setResumeHistory(result.resumeHistory);
        setHistoryError(result.historyError);
        setPlan(result.plan);
        setPlanError(result.planError);
    }, []);

    useEffect(() => {
        let active = true;
        fetchProgressData(api)
            .then((result) => {
                if (active) applyProgressData(result);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => { active = false; };
    }, [applyProgressData, refreshVersion]);

    const taskProgress = getPlanTaskProgress(plan?.tasks || []);
    const { completed: completedTasks, total: totalTasks } = taskProgress;
    const latestResumeResult = getLatestResumeResult(resumeHistory);
    const activity = useMemo(() => buildRecordedActivity(resumeHistory, plan?.tasks || []), [resumeHistory, plan]);
    const chartData = useMemo(() => buildProgressTimeline({ history: resumeHistory, tasks: plan?.tasks || [], totalTasks, rangeEnd, days: ranges[period] }), [period, rangeEnd, resumeHistory, plan, totalTasks]);
    const hasRecordedProgress = resumeHistory.some((item) => item?.status === "completed" && Number.isFinite(item.resumeScore)) || (plan?.tasks || []).some((task) => task.status === "completed" && task.completedAt);

    const saveGoal = (goal) => {
        const next = goals.some((item) => item.id === goal.id) ? goals.map((item) => item.id === goal.id ? goal : item) : [goal, ...goals];
        const result = writeProgressGoals(next);
        if (!result.ok) {
            setGoalState({ goals, error: result.error });
            setGoalMessage(result.error);
            return;
        }
        setGoalState({ goals: next, error: "" });
        setGoalMessage("Goal saved on this device.");
        setShowGoalForm(false);
        setEditingGoal(null);
    };
    const toggleGoal = (goal) => {
        const next = goals.map((item) => item.id === goal.id ? { ...item, completed: !item.completed, progress: !item.completed && item.source === "manual" ? item.target : item.progress } : item);
        const result = writeProgressGoals(next);
        setGoalState(result.ok ? { goals: next, error: "" } : { goals, error: result.error });
        setGoalMessage(result.ok ? (goal.completed ? "Goal reopened." : "Goal marked complete.") : result.error);
    };
    const removeGoal = (id) => {
        const next = goals.filter((item) => item.id !== id);
        const result = writeProgressGoals(next);
        setGoalState(result.ok ? { goals: next, error: "" } : { goals, error: result.error });
        setGoalMessage(result.ok ? "Goal removed." : result.error);
    };
    const refreshData = () => {
        setLoading(true);
        setRangeEnd(Date.now());
        setRefreshVersion((version) => version + 1);
    };

    const summary = [
        { label: "Overall Readiness", Icon: Target, color: "purple", value: null, note: "No combined readiness score is recorded.", updated: null, to: "/readiness-report", formula: "PrepMetric does not currently calculate a single overall readiness score from these records." },
        { label: "Resume Analysis", Icon: FileText, color: "blue", value: latestResumeResult?.resumeScore ?? null, note: historyError ? "Resume history could not be loaded." : latestResumeResult ? "Latest completed PrepMetric resume score." : "Complete a resume analysis to record a score.", updated: latestResumeResult?.analyzedAt || latestResumeResult?.createdAt, to: "/resume-analysis", formula: "Uses the resume readiness score returned by the most recent completed resume analysis. It is not an ATS score." },
        { label: "Technical Practice", Icon: Code2, color: "green", value: null, note: "Evaluated practice scores are not recorded.", updated: null, to: "/technical-question", formula: "Technical practice history and evaluation scores are not currently connected to Progress Tracking." },
        { label: "Behavioral Practice", Icon: Brain, color: "amber", value: null, note: "Evaluated practice scores are not recorded.", updated: null, to: "/behavioral-question", formula: "Behavioral practice history and evaluation scores are not currently connected to Progress Tracking." },
    ];
    const categories = [
        { label: "Technical Skills", value: null, note: "No evaluated technical practice history.", color: "purple", to: "/technical-question" },
        { label: "Behavioral Skills", value: null, note: "No evaluated behavioral practice history.", color: "blue", to: "/behavioral-question" },
        { label: "Resume & Profile", value: latestResumeResult?.resumeScore ?? null, note: historyError ? "Resume history could not be loaded." : latestResumeResult ? `Latest resume readiness score · ${formatDate(latestResumeResult.analyzedAt || latestResumeResult.createdAt)}` : "Analyze a resume to record a score.", color: "green", to: "/resume-analysis" },
        { label: "Skill Gap Analysis", value: null, note: "Analysis results are not stored as history.", color: "amber", to: "/skill-gap-analysis" },
    ];

    if (loading) return <div className="page-container progress-tracking-page"><div className="tracking-loading" role="status"><LoaderCircle className="tracking-spinner" size={19}/>Loading recorded progress…</div></div>;

    return <div className="page-container progress-tracking-page">
        <header className="page-header tracking-page-header">
            <h1>Progress Tracking</h1>
            <p>Review recorded preparation activity, understand your results, and set goals for what comes next.</p>
            <button type="button" className="tracking-refresh-button" onClick={refreshData} aria-label="Refresh progress data"><LoaderCircle size={14}/>Refresh data</button>
        </header>
        {(historyError || planError) && <div className="tracking-load-error" role="alert"><AlertCircle size={16}/><span>{[historyError && `Resume history: ${historyError}`, planError && `Preparation plan: ${planError}`].filter(Boolean).join(" ")} Some progress sections may be incomplete.</span><button type="button" onClick={refreshData}>Retry</button></div>}

        <section className="tracking-summary-grid" aria-label="Preparation progress summary">
            {summary.map((item) => <SummaryCard key={item.label} {...item}/>)}
        </section>

        <div className="tracking-chart-grid">
            <section className="tracking-panel overview-panel">
                <PanelHeading Icon={BarChart3} title="Progress Over Time" description="Recorded resume scores and completed plan tasks. Gaps mean no activity was recorded."
                    action={<label className="tracking-period"><span className="sr-only">Chart period</span><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>Last 4 Weeks</option><option>Last 8 Weeks</option><option>Last 12 Weeks</option></select></label>}/>
                {chartData.length ? <ProgressChart data={chartData} period={period} rangeEnd={rangeEnd}/> : historyError || planError ? <EmptyState title="Progress data could not be loaded" description="Retry the affected data source. The chart will show results after the records load." onAction={refreshData} action="Retry loading"/> : hasRecordedProgress ? <EmptyState title="No activity in this period" description="Saved activity exists outside this range. Try a wider range (up to 12 weeks) or continue recording new activity."/> : <EmptyState title="No recorded progress in this range" description="Analyze a resume or complete a preparation-plan task. Recorded results will appear here with their dates." to="/resume-analysis" action="Analyze a resume"/>}
                <p className="tracking-chart-note">Resume score is the latest recorded analysis at each date. Plan progress reflects task completion timestamps currently saved by the plan.</p>
            </section>

            <section className="tracking-panel category-panel">
                <PanelHeading Icon={PieChart} title="Skill Category Progress" description="Only categories with recorded scores show a percentage."/>
                <div className="tracking-category-list">{categories.map((item) => <div className="tracking-category-row" key={item.label}>
                    <span className={`tracking-legend-dot ${item.color}`}/><span className="tracking-category-copy"><strong>{item.label}</strong><small>{item.note}</small></span>
                    <span className="tracking-category-meter" aria-hidden="true"><span style={{ width: `${Number.isFinite(item.value) ? Math.max(0, Math.min(100, item.value)) : 0}%` }}/></span>
                    <strong className="tracking-category-value">{Number.isFinite(item.value) ? `${Math.round(item.value)}%` : "—"}</strong>
                    {!Number.isFinite(item.value) && <Link to={item.to} aria-label={`Open ${item.label}`}><ArrowRight size={14}/></Link>}
                </div>)}</div>
            </section>
        </div>

        <div className="tracking-lower-grid">
            <section className="tracking-panel">
                <PanelHeading Icon={CalendarClock} title="Recent Activity" description="Completed analysis and plan tasks with recorded dates."/>
                {activity.length ? <div className="tracking-activity-list">{activity.map((item) => <article className="tracking-activity-item" key={item.id}>
                    <span className={`tracking-activity-icon ${item.icon}`}>{item.icon === "task" ? <CheckCircle2 size={15}/> : <FileText size={15}/>}</span><div><strong>{item.title}</strong><p>{item.detail}</p><small>{formatDate(item.date)}</small></div><Link to={item.to} aria-label={`Open ${item.title}`}><ArrowRight size={15}/></Link>
                </article>)}</div> : historyError || planError ? <EmptyState title="Activity could not be loaded" description="Retry to load the saved resume and preparation-plan records." onAction={refreshData} action="Retry"/> : <EmptyState title="No completed activity recorded" description="Complete a resume analysis or mark a preparation-plan task done to start building your history." to="/preparation-plan" action="Open Preparation Plan"/>}
            </section>

            <section className="tracking-panel">
                <PanelHeading Icon={Goal} title="Preparation Goals" description="Goals are saved in this browser on this device."
                    action={!showGoalForm && <button className="tracking-primary-button" type="button" onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}><Plus size={14}/>Add goal</button>}/>
                {goalState.error && <p className="tracking-goal-error" role="alert">{goalState.error}</p>}
                {goalMessage && <p className="tracking-goal-feedback" role="status">{goalMessage}</p>}
                {showGoalForm && <GoalForm initial={editingGoal} completedTasks={completedTasks} onSave={saveGoal} onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}/>}
                {!showGoalForm && goals.length === 0 && <EmptyState title="Set a goal for your next step" description="For example, choose a target for completed preparation tasks and set a due date. Your goal stays on this device."/>}
                {!showGoalForm && goals.length > 0 && <div className="tracking-goal-list">{goals.map((goal) => {
                    const current = goal.source === "planTasks" ? completedTasks : Number(goal.progress) || 0;
                    const percentage = goal.target ? Math.min(100, (current / goal.target) * 100) : 0;
                    return <article className={`tracking-goal-item ${goal.completed ? "completed" : ""}`} key={goal.id}>
                        <div className="tracking-goal-title"><span>{goal.completed ? <CheckCircle2 size={17}/> : <Target size={17}/>}</span><strong>{goal.title}</strong><span className="tracking-goal-count">{current} / {goal.target}</span></div>
                        <div className="tracking-goal-track" role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin="0" aria-valuemax={goal.target} aria-valuenow={Math.min(goal.target, current)}><span style={{ width: `${percentage}%` }}/></div>
                        <div className="tracking-goal-meta"><span>Due {formatDate(goal.dueDate)}{goal.source === "planTasks" ? " · linked to plan tasks" : " · manually updated"}</span><small>Next: {goal.nextStep}</small></div>
                        <div className="tracking-goal-actions"><button type="button" onClick={() => toggleGoal(goal)}><Check size={13}/>{goal.completed ? "Reopen" : "Complete"}</button><button type="button" onClick={() => { setEditingGoal(goal); setShowGoalForm(true); }}><Edit3 size={13}/>Edit</button><button type="button" className="remove" onClick={() => removeGoal(goal.id)}><Trash2 size={13}/>Remove</button></div>
                    </article>;
                })}</div>}
                <p className="tracking-local-note">Goals are stored locally and are not synced to your account or other devices.</p>
            </section>
        </div>
        <p className="tracking-source-note"><CheckCircle2 size={14}/> Scores and activity above come from saved resume analyses and preparation-plan records. Unsupported practice history is left blank.</p>
    </div>;
}

export default ProgressTracking;
