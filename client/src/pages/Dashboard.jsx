import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, BookOpen, CheckCircle2, ClipboardList, FileText, Layers3, LoaderCircle, RefreshCw, Target, UsersRound } from "lucide-react";
import api from "../services/api.js";
import { getDashboardActivity, getDashboardIssues, getDashboardNextAction, getDashboardSummary, hasDashboardHistory, loadDashboardData } from "../utils/dashboard.js";
import "../styles/dashboard.css";

const formatDate = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date) : "Date unavailable";
};

const activityIcons = { resume: FileText, job: Target, plan: ClipboardList, task: CheckCircle2, practice: BookOpen };

function SummaryCard({ label, value, detail, Icon, tone }) {
    return <article className="dashboard-summary-card">
        <span className={`dashboard-summary-icon ${tone}`} aria-hidden="true"><Icon size={19} strokeWidth={1.8}/></span>
        <div className="dashboard-summary-copy"><span className="dashboard-summary-label">{label}</span><strong className="dashboard-summary-value">{value}</strong><span className="dashboard-summary-detail">{detail}</span></div>
    </article>;
}

function Dashboard() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState("");

    const refresh = useCallback(async () => {
        setRefreshing(true);
        setLoadError("");
        try {
            setData(await loadDashboardData(api));
        } catch (error) {
            setLoadError(error?.response?.data?.message || "PrepMetric could not load your dashboard. Check your connection and try again.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        loadDashboardData(api).then((result) => {
            if (active) setData(result);
        }).catch((error) => {
            if (active) setLoadError(error?.response?.data?.message || "PrepMetric could not load your dashboard. Check your connection and try again.");
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    const summary = getDashboardSummary(data);
    const issues = getDashboardIssues(data?.errors);
    const historyExists = hasDashboardHistory(data);
    const activity = getDashboardActivity(data);
    const nextAction = getDashboardNextAction(data);

    return <main className="dashboard-content">
        <div className="dashboard-shell">
            <header className="dashboard-welcome">
                <div>
                    <span className="dashboard-eyebrow">YOUR PREPARATION OVERVIEW</span>
                    <h1>Welcome back, PrepMetric.</h1>
                    <p>Your interview preparation at a glance, with a clear next step to help you make progress.</p>
                </div>
                <button className="dashboard-refresh" type="button" onClick={() => refresh()} disabled={loading || refreshing} aria-label="Refresh dashboard data">
                    {refreshing ? <LoaderCircle size={16} className="dashboard-spin" aria-hidden="true"/> : <RefreshCw size={16} aria-hidden="true"/>}
                    <span>{refreshing ? "Refreshing" : "Refresh"}</span>
                </button>
            </header>

            {loadError && <div className="dashboard-alert dashboard-alert-error" role="alert"><span>{loadError}</span><button type="button" onClick={() => refresh()} disabled={refreshing}>Try again</button></div>}
            {issues.length > 0 && <div className="dashboard-alert" role="status"><div><strong>Some information is unavailable.</strong><span>{issues.map((issue) => issue.source).join(", ")} could not be checked. Other loaded sections are still shown.</span></div><button type="button" onClick={() => refresh()} disabled={refreshing}>{refreshing ? "Retrying…" : "Retry"}</button></div>}

            <section className="dashboard-summary-grid" aria-label="Preparation summary" aria-busy={loading}>
                <SummaryCard label="Readiness" value={loading ? "…" : summary.readiness == null ? "—" : `${summary.readiness}%`} detail={loading ? "Loading saved results" : summary.readiness == null ? summary.readinessNote : `Updated ${summary.readinessUpdatedAt ? formatDate(summary.readinessUpdatedAt) : "date unavailable"} · ${summary.readinessNote}`} Icon={Layers3} tone="purple"/>
                <SummaryCard label="Completed interviews" value="—" detail={summary.interviewNote} Icon={UsersRound} tone="blue"/>
                <SummaryCard label="Topics practiced" value={loading ? "…" : summary.topicsPracticed == null ? "—" : summary.topicsPracticed} detail={loading ? "Loading evaluated practice" : summary.topicsNote} Icon={BookOpen} tone="green"/>
            </section>

            <section className="dashboard-overview-grid" aria-label="Preparation progress and recent activity">
                <article className="dashboard-panel">
                    <div className="dashboard-panel-heading"><div><span className="dashboard-section-kicker">PLAN PROGRESS</span><h2>Preparation progress</h2></div><ClipboardList size={18} aria-hidden="true"/></div>
                    {loading ? <p className="dashboard-panel-state" role="status">Loading your saved preparation plan…</p> : summary.taskProgress == null ? <div className="dashboard-panel-state"><p>No preparation plan progress is available yet.</p><Link to="/preparation-plan">View Preparation Plan <ArrowRight size={14}/></Link></div> : <>
                        <div className="dashboard-progress-numbers"><strong>{summary.completedTasks} <span>of {summary.totalTasks} tasks completed</span></strong><b>{Math.round(summary.taskProgress)}%</b></div>
                        <div className="dashboard-progress-track" role="progressbar" aria-label="Preparation plan tasks completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(summary.taskProgress)}><span style={{ width: `${summary.taskProgress}%` }}/></div>
                        <p className="dashboard-panel-caption">Based on task completion saved in your current preparation plan.</p>
                        <Link className="dashboard-text-link" to="/preparation-plan">Continue your plan <ArrowRight size={14}/></Link>
                    </>}
                </article>

                <article className="dashboard-panel">
                    <div className="dashboard-panel-heading"><div><span className="dashboard-section-kicker">RECENT RECORDS</span><h2>Recent activity</h2></div><Activity size={18} aria-hidden="true"/></div>
                    {loading ? <p className="dashboard-panel-state" role="status">Loading recorded activity…</p> : activity.length ? <ul className="dashboard-activity-list">{activity.map((item) => {
                        const Icon = activityIcons[item.kind] || Activity;
                        return <li key={item.id}><span className={`dashboard-activity-icon ${item.kind}`} aria-hidden="true"><Icon size={15}/></span><div className="dashboard-activity-copy"><Link to={item.to}>{item.title}</Link><span>{item.detail}</span></div><time dateTime={new Date(item.date).toISOString()}>{formatDate(item.date)}</time></li>;
                    })}</ul> : <div className="dashboard-panel-state"><p>{issues.length ? "No activity could be confirmed from the records that loaded." : "Your saved preparation activity will appear here."}</p>{!issues.length && <Link to="/resume-analysis">Start with Resume Analysis <ArrowRight size={14}/></Link>}</div>}
                </article>
            </section>

            <section className="dashboard-panel dashboard-continue-panel" aria-labelledby="continue-preparation-heading">
                <div className="dashboard-continue-heading"><div><span className="dashboard-section-kicker">A GOOD NEXT STEP</span><h2 id="continue-preparation-heading">Continue preparation</h2><p>Recommended from the records currently saved to your account.</p></div><Target size={20} aria-hidden="true"/></div>
                {loading ? <p className="dashboard-panel-state" role="status">Checking your preparation records…</p> : nextAction.type === "retry" ? <div className="dashboard-next-action"><div><h3>{nextAction.title}</h3><p>{nextAction.description}</p><small>{nextAction.reason}</small></div><button className="dashboard-primary-action" type="button" onClick={() => refresh()} disabled={refreshing}>{refreshing ? "Retrying…" : nextAction.label}<RefreshCw size={15}/></button></div> : <div className="dashboard-next-action"><div><h3>{nextAction.title}</h3><p>{nextAction.description}</p><small>{nextAction.reason}</small></div><Link className="dashboard-primary-action" to={nextAction.to}>{nextAction.label}<ArrowRight size={16}/></Link></div>}
            </section>

            <section className="dashboard-panel dashboard-company-panel" aria-label="Company preparation"><div><span className="dashboard-section-kicker">TARGETED PRACTICE</span><h2>Explore company preparation</h2><p>Review general technical, core CS, system design, and behavioral focus areas. Track progress from tasks already saved in your plan.</p></div><Link className="dashboard-primary-action" to="/company-preparation">Browse company tracks <ArrowRight size={15}/></Link></section>

            {!loading && !historyExists && issues.length === 0 && <section className="dashboard-first-use" aria-labelledby="getting-started-heading">
                <div><span className="dashboard-section-kicker">A SIMPLE PLACE TO START</span><h2 id="getting-started-heading">Build your preparation baseline</h2><p>These steps use your own resume and target role. Your dashboard fills in as you save real work.</p></div>
                <ol>{[
                    { title: "Analyze your resume", text: "Get feedback based on the document you upload.", to: "/resume-analysis", Icon: FileText },
                    { title: "Save a target role", text: "Keep a job description for later comparison.", to: "/job-description", Icon: Target },
                    { title: "Compare skill requirements", text: "Review matches and gaps for your chosen role.", to: "/skill-gap-analysis", Icon: Layers3 },
                ].map(({ title, text, to, Icon }, index) => <li key={title}><span className="dashboard-step-number">{index + 1}</span><div className="dashboard-step-icon" aria-hidden="true"><Icon size={17}/></div><div><h3>{title}</h3><p>{text}</p></div><Link to={to} aria-label={`Start: ${title}`}><ArrowRight size={17}/></Link></li>)}</ol>
            </section>}

            {data && <p className="dashboard-method-note">Readiness is the equal-weight average of available resume and skill-gap scores. Missing categories are excluded, not counted as zero. Completed interview history is not stored by this version of PrepMetric.</p>}
        </div>
    </main>;
}

export default Dashboard;
