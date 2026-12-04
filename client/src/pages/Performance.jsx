import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle, ArrowRight, Award, BarChart3, Brain, Clock3, Code2,
    FileText, RefreshCw, Target,
} from "lucide-react";
import api from "../services/api";
import { buildPerformanceActivity, buildPerformanceTrend, getLatestCompletedResume, getResumeInsights, getSkillGapScore, loadPerformanceData, normalizeResumeBreakdown } from "../utils/performance";
import "../styles/performance.css";

const periods = { "Last 4 Weeks": 28, "Last 8 Weeks": 56, "Last 12 Weeks": 84 };
const categories = ["Technical", "Behavioral", "Resume", "Skill Gap"];

function formatDate(value) {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Date unavailable";
}

function EmptyState({ title, description, to, action, retry }) {
    return <div className="performance-empty-state">
        <span><AlertCircle size={18}/></span><strong>{title}</strong><p>{description}</p>
        {to && <Link to={to}>{action || "Open module"}<ArrowRight size={14}/></Link>}
        {retry && <button type="button" onClick={retry}>{action || "Retry"}<RefreshCw size={13}/></button>}
    </div>;
}

function MetricCard({ label, Icon, color, value, note, updated, to, loading = false }) {
    const available = Number.isFinite(value);
    return <article className="performance-metric-card">
        <div className="performance-metric-heading"><span className={`performance-icon-tile ${color}`}><Icon size={17}/></span><span>{label}</span></div>
        <strong className="performance-metric-value">{available ? `${Math.round(value)}%` : "—"}</strong>
        {available ? <div className="performance-metric-track" role="progressbar" aria-label={`${label}: ${Math.round(value)} percent`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(value)}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }}/></div> : <div className="performance-metric-track unavailable" aria-hidden="true"/>}
        <small>{loading ? "Loading saved results…" : note}</small>
        <small className="performance-metric-date">{loading ? "Checking account records" : updated ? `Updated ${formatDate(updated)}` : "No recorded result"}</small>
        {!loading && !available && to && <Link className="performance-start-link" to={to}>Get started <ArrowRight size={12}/></Link>}
    </article>;
}

function PanelHeading({ Icon, title, description, action }) {
    return <div className="performance-panel-heading">
        <span className="performance-panel-icon"><Icon size={17}/></span>
        <div className="performance-heading-copy"><h2>{title}</h2><p>{description}</p></div>
        {action}
    </div>;
}

function TrendChart({ entries, period, now }) {
    const width = 700;
    const height = 250;
    const left = 46;
    const right = 18;
    const top = 18;
    const bottom = 36;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const start = now - periods[period] * 86400000;
    const span = now - start;
    const x = (time) => left + ((time - start) / span) * chartWidth;
    const y = (value) => top + (1 - value / 100) * chartHeight;
    const ticks = [0, .5, 1];
    const series = [{ id: "resume", label: "Resume readiness", color: "#38bdf8" }, { id: "skillGap", label: "Saved plan skill match", color: "#8b65ff" }];
    return <div className="performance-chart-wrap">
        <svg className="performance-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Recorded resume and saved plan skill-match scores over the ${period.toLowerCase()}`}>
            <title>Only dates with recorded scores are plotted. Lines connect recorded observations.</title>
            {[0, 25, 50, 75, 100].map((value) => <g key={value}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="performance-grid-line"/><text x={left - 8} y={y(value) + 4} textAnchor="end" className="performance-axis-label">{value}%</text></g>)}
            {ticks.map((fraction, index) => {
                const time = start + span * fraction;
                return <g key={fraction}><line x1={x(time)} x2={x(time)} y1={top} y2={height - bottom} className="performance-grid-line vertical"/><text x={x(time)} y={height - 9} textAnchor={index === 0 ? "start" : index === 2 ? "end" : "middle"} className="performance-axis-label">{new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</text></g>;
            })}
            {series.map((item) => {
                const points = entries.filter((entry) => entry.series === item.id);
                const path = points.map((point, index) => `${index ? "L" : "M"}${x(point.time)},${y(point.value)}`).join(" ");
                return <g key={item.id}>
                    {points.length > 1 && <path d={path} fill="none" stroke={item.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>}
                    {points.map((point) => <circle key={point.id} cx={x(point.time)} cy={y(point.value)} r="4" fill={item.color} stroke="var(--performance-card)" strokeWidth="2"><title>{`${item.label}: ${Math.round(point.value)}% on ${formatDate(point.time)}`}</title></circle>)}
                </g>;
            })}
        </svg>
        <div className="performance-legend">{series.map((item) => <span key={item.id}><i style={{ background: item.color }}/>{item.label}</span>)}</div>
    </div>;
}

function Performance() {
    const [period, setPeriod] = useState("Last 8 Weeks");
    const [activeCategory, setActiveCategory] = useState("Technical");
    const [data, setData] = useState({ resumeHistory: [], latestResume: null, resumeAnalysis: null, resumeHistoryError: "", resumeDetailError: "", plan: null, planError: "" });
    const [loading, setLoading] = useState(true);
    const [refreshCount, setRefreshCount] = useState(0);
    const [rangeEnd, setRangeEnd] = useState(() => Date.now());

    const refresh = useCallback(() => {
        setLoading(true);
        setRangeEnd(Date.now());
        setRefreshCount((count) => count + 1);
    }, []);
    useEffect(() => {
        let active = true;
        loadPerformanceData(api).then((result) => { if (active) setData(result); }).catch(() => {
            if (active) setData((current) => ({ ...current, resumeHistoryError: "Performance data could not be loaded. Please retry." }));
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [refreshCount]);

    const latestResume = data.latestResume || getLatestCompletedResume(data.resumeHistory);
    const resumeScore = latestResume?.resumeScore;
    const skillGapScore = getSkillGapScore(data.plan);
    const trend = useMemo(() => buildPerformanceTrend({ history: data.resumeHistory, plan: data.plan, days: periods[period], now: rangeEnd }), [data.resumeHistory, data.plan, period, rangeEnd]);
    const activity = useMemo(() => buildPerformanceActivity(data.resumeHistory, data.plan), [data.resumeHistory, data.plan]);
    const breakdown = normalizeResumeBreakdown(data.resumeAnalysis?.scoreBreakdown);
    const insights = getResumeInsights(breakdown);
    const categoriesData = [
        { label: "Resume readiness", value: resumeScore, note: latestResume ? `Latest analyzed ${formatDate(latestResume.analyzedAt || latestResume.createdAt)}` : "Analyze a resume to record a score", to: "/resume-analysis", color: "blue" },
        { label: "Saved plan skill match", value: skillGapScore, note: data.plan ? `${data.plan.skillGapSummary.matched} matched of ${data.plan.skillGapSummary.total} classified requirements` : "Generate a saved preparation plan", to: "/skill-gap-analysis", color: "purple" },
    ];

    const metrics = [
        { label: "Overall Performance", Icon: Award, color: "purple", value: null, note: "No combined score is defined from the available records." },
        { label: "Resume Analysis", Icon: FileText, color: "blue", value: resumeScore, updated: latestResume?.analyzedAt || latestResume?.createdAt, note: latestResume ? "Latest completed resume readiness score" : data.resumeHistoryError ? "Resume history failed to load" : "No completed resume analysis", to: "/resume-analysis", loading },
        { label: "Technical Practice", Icon: Code2, color: "green", value: null, note: "Evaluated practice history is not stored by this app." , to: "/technical-question"},
        { label: "Behavioral Practice", Icon: Brain, color: "amber", value: null, note: "Evaluated practice history is not stored by this app.", to: "/behavioral-question" },
        { label: "Skill Gap Match", Icon: Target, color: "purple", value: skillGapScore, updated: data.plan?.generatedAt || data.plan?.createdAt, note: skillGapScore == null ? "No saved requirement summary" : "Matched requirements ÷ classified requirements", to: "/skill-gap-analysis", loading },
    ];

    return <div className="page-container performance-page">
        <header className="page-header performance-page-header">
            <div><h1>Performance</h1><p>Review recorded assessment results and preparation activity.</p></div>
            <button className="performance-refresh" type="button" onClick={refresh} disabled={loading}><RefreshCw size={15} className={loading ? "is-spinning" : ""}/>{loading ? "Refreshing…" : "Refresh data"}</button>
        </header>

        {(data.resumeHistoryError || data.resumeDetailError || data.planError) && <div className="performance-load-error" role="alert"><AlertCircle size={16}/><span>{[data.resumeHistoryError, data.resumeDetailError, data.planError].filter(Boolean).join(" ")} Displayed sections may be incomplete.</span><button type="button" onClick={refresh} disabled={loading}>Retry</button></div>}

        <section className="performance-metrics-grid" aria-label="Performance summary">
            {metrics.map(({ label, Icon, ...props }) => <MetricCard key={label} label={label} Icon={Icon} {...props}/>) }
        </section>

        <p className="performance-method-note"><strong>Score method:</strong> Resume uses the latest completed PrepMetric rubric score. Skill Gap Match is matched requirements divided by classified requirements in the saved plan. Overall, technical, and behavioral scores are not calculated because the app has no corresponding recorded evaluation history.</p>

        <div className="performance-charts-grid">
            <section className="performance-panel">
                <PanelHeading Icon={BarChart3} title="Performance Trends" description="Only recorded results appear; no activity is interpolated." action={<label className="performance-period"><span className="performance-sr-only">Chart period</span><select value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Chart time range">{Object.keys(periods).map((item) => <option key={item}>{item}</option>)}</select></label>}/>
                {loading ? <div className="performance-chart-message" role="status">Loading recorded results…</div> : trend.length ? <TrendChart entries={trend} period={period} now={rangeEnd}/> : data.resumeHistoryError || data.planError ? <EmptyState title="Trend data could not be loaded" description="Retry the unavailable source to load your recorded results." retry={refresh} action="Retry"/> : <EmptyState title="No scores in this time range" description="Complete a resume analysis or generate a saved skill-gap plan. The chart will use only recorded result dates." to="/resume-analysis" action="Analyze a resume"/>}
            </section>

            <section className="performance-panel">
                <PanelHeading Icon={Target} title="Category Performance" description="Independent scores, not a share-of-total chart."/>
                <div className="performance-category-list">
                    {categoriesData.map((item) => <div className="performance-category-row" key={item.label}><div className="performance-category-copy"><span>{item.label}</span><small>{item.note}</small></div><strong>{Number.isFinite(item.value) ? `${Math.round(item.value)}%` : "—"}</strong><div className="performance-category-track" aria-hidden="true"><span className={item.color} style={{ width: `${Number.isFinite(item.value) ? Math.max(0, Math.min(100, item.value)) : 0}%` }}/></div>{!Number.isFinite(item.value) && <Link to={item.to}>Open module<ArrowRight size={12}/></Link>}</div>)}
                    <div className="performance-category-row unavailable"><div className="performance-category-copy"><span>Technical practice</span><small>No evaluated session storage in this app</small></div><strong>—</strong><div className="performance-category-track" aria-hidden="true"/><Link to="/technical-question">Open module<ArrowRight size={12}/></Link></div>
                    <div className="performance-category-row unavailable"><div className="performance-category-copy"><span>Behavioral practice</span><small>No evaluated session storage in this app</small></div><strong>—</strong><div className="performance-category-track" aria-hidden="true"/><Link to="/behavioral-question">Open module<ArrowRight size={12}/></Link></div>
                </div>
            </section>
        </div>

        <div className="performance-detail-grid">
            <section className="performance-panel performance-detail-panel">
                <PanelHeading Icon={BarChart3} title="Detailed Performance" description="Recorded category results and supporting breakdowns."/>
                <div className="performance-tabs" role="tablist" aria-label="Performance category">{categories.map((category) => <button key={category} type="button" role="tab" aria-selected={activeCategory === category} className={activeCategory === category ? "active" : ""} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>
                <div className="performance-table-wrap" role="tabpanel" aria-label={`${activeCategory} results`}>
                    {loading ? <EmptyState title="Loading results" description="Fetching saved performance data…"/> : activeCategory === "Technical" ? <EmptyState title="Technical results are not recorded" description="Technical practice controls currently do not create evaluated sessions, so there are no scores or topic metrics to show." to="/technical-question" action="Open Technical Question"/> : activeCategory === "Behavioral" ? <EmptyState title="Behavioral results are not recorded" description="Behavioral practice controls currently do not create evaluated sessions, so there are no scores or area metrics to show." to="/behavioral-question" action="Open Behavioral Question"/> : activeCategory === "Resume" ? data.resumeHistoryError ? <EmptyState title="Resume results could not be loaded" description={data.resumeHistoryError} retry={refresh} action="Retry"/> : breakdown.length ? <table className="performance-data-table"><thead><tr><th>Criterion</th><th>Score</th><th>Assessment evidence</th></tr></thead><tbody>{breakdown.map((row) => <tr key={row.name}><td>{row.name}</td><td>{row.score}/{row.maxScore}</td><td>{row.feedback || "No detailed feedback recorded."}</td></tr>)}</tbody></table> : <EmptyState title="No resume breakdown available" description={data.resumeDetailError || "Run a completed resume analysis to see its saved score breakdown."} to="/resume-analysis" action="Open Resume Analysis"/> : data.planError ? <EmptyState title="Skill-gap plan could not be loaded" description={data.planError} retry={refresh} action="Retry"/> : data.plan?.skillGapSummary?.total > 0 ? <><div className="performance-gap-summary"><strong>{data.plan.skillGapSummary.matched} / {data.plan.skillGapSummary.total}</strong><span>requirements matched in the saved plan for {data.plan.targetRole || "your target role"}.</span></div><table className="performance-data-table"><thead><tr><th>Skill</th><th>Status</th><th>Priority</th><th>Plan task</th></tr></thead><tbody>{(data.plan.tasks || []).map((task) => <tr key={task._id}><td>{task.skill}</td><td><span className={`performance-status ${task.classification}`}>{task.classification.replaceAll("_", " ")}</span></td><td>{task.priority || "—"}</td><td>{task.title}</td></tr>)}</tbody></table><p className="performance-table-note">Requirement summary from the saved preparation plan. A match is not an independent proficiency assessment.</p></> : <EmptyState title="No saved skill-gap results" description="Analyze a resume against a saved job description and generate a preparation plan to persist its requirement summary." to="/skill-gap-analysis" action="Open Skill Gap Analysis"/>}
                </div>
            </section>

            <div className="performance-side-column">
                <section className="performance-panel">
                    <PanelHeading Icon={Target} title="Strengths & Areas to Improve" description="Resume insights use documented rubric thresholds; skill gaps come from the saved plan."/>
                    <div className="performance-strength-grid">
                        <InsightBlock title="Strengths" entries={insights.strengths} empty="A resume rubric dimension must score at least 75% to be listed here." tone="strength"/>
                        <InsightBlock title="Areas to Improve" entries={[...insights.improvements, ...(data.plan?.tasks || []).filter((task) => ["partial", "not_found", "needs_verification"].includes(task.classification)).map((task) => ({ title: task.skill, evidence: `${task.classification.replaceAll("_", " ")} requirement · ${task.reason || task.description || "Included in the saved preparation plan."}` }))]} empty="A resume dimension at or below 50% or a recorded plan gap will appear here." tone="weakness"/>
                    </div>
                    <p className="performance-insight-note">Insight rules: resume rubric dimensions ≥75% of available points are strengths; ≤50% are improvement areas. Other dimensions remain neutral.</p>
                </section>
                <section className="performance-panel performance-activity-panel">
                    <PanelHeading Icon={Clock3} title="Recent Activity" description="Completed analyses and plan tasks with saved timestamps."/>
                    {loading ? <EmptyState title="Loading activity" description="Fetching recorded activity…"/> : activity.length ? <div className="performance-activity-list">{activity.map((item) => <Link to={item.to} className="performance-activity-row" key={item.id}><span className="performance-activity-icon"><FileText size={15}/></span><span className="performance-activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span><time dateTime={new Date(item.date).toISOString()}>{formatDate(item.date)}</time></Link>)}</div> : data.resumeHistoryError || data.planError ? <EmptyState title="Activity could not be loaded" description="Retry to fetch the affected data source." retry={refresh} action="Retry"/> : <EmptyState title="No completed activity yet" description="Completed resume analyses and preparation-plan tasks will appear here." to="/preparation-plan" action="Open Preparation Plan"/>}
                </section>
            </div>
        </div>
        <p className="performance-source-note">Mock interview, technical practice, and behavioral evaluation histories are not currently persisted by this application. No scores are inferred for those modules.</p>
    </div>;
}

function InsightBlock({ title, entries, empty, tone }) {
    return <div className={`performance-strength-block ${tone}`}><h3>{title}</h3>{entries.length ? <ul>{entries.slice(0, 5).map((entry, index) => <li key={`${entry.title}-${index}`}><strong>{entry.title}</strong><p>{entry.evidence}</p></li>)}</ul> : <p className="performance-insight-empty">{empty}</p>}</div>;
}

export default Performance;
