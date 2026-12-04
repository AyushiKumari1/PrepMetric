import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle, ArrowDownToLine, ArrowRight, Award, BarChart3, CheckCircle2,
    Code2, FileText, Lightbulb, ListChecks, LoaderCircle, RefreshCw,
    RotateCcw, Target, UsersRound,
} from "lucide-react";
import api from "../services/api";
import { assessReadiness, buildReadinessInsights, buildReadinessRecommendations, buildReadinessReportText, getReadinessCategories, loadReadinessData, READINESS_LEVELS } from "../utils/readinessReport";
import "../styles/readinessReport.css";

const categoryIcons = {
    resume: { Icon: FileText, color: "blue" },
    technical: { Icon: Code2, color: "purple" },
    behavioral: { Icon: UsersRound, color: "green" },
    skillGap: { Icon: Target, color: "amber" },
};

function PanelHeading({ Icon, title, description, action }) {
    return <div className="readiness-panel-heading"><span className="readiness-panel-icon"><Icon size={17}/></span><div className="readiness-heading-copy"><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

function EmptyState({ title, description, to, action, retry }) {
    return <div className="readiness-empty-state"><span><AlertCircle size={17}/></span><strong>{title}</strong><p>{description}</p>{to && <Link to={to}>{action || "Open module"}<ArrowRight size={13}/></Link>}{retry && <button type="button" onClick={retry}>{action || "Retry"}<RefreshCw size={13}/></button>}</div>;
}

function ReadinessReport() {
    const [data, setData] = useState({ history: [], latestResume: null, resume: null, plan: null, errors: { history: "", resume: "", plan: "" } });
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);
    const [actionMessage, setActionMessage] = useState("");
    const [downloadError, setDownloadError] = useState("");

    const refresh = useCallback((message = "") => {
        setActionMessage(message);
        setLoading(true);
        setRefreshKey((current) => current + 1);
    }, []);

    useEffect(() => {
        let current = true;
        loadReadinessData(api).then((result) => { if (current) setData(result); }).catch(() => {
            if (current) setData((existing) => ({ ...existing, errors: { history: "Readiness records could not be loaded. Please retry.", resume: "", plan: "" } }));
        }).finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, [refreshKey]);

    const categories = useMemo(() => getReadinessCategories(data), [data]);
    const readiness = useMemo(() => assessReadiness(categories), [categories]);
    const insights = useMemo(() => buildReadinessInsights(data), [data]);
    const recommendations = useMemo(() => buildReadinessRecommendations({ categories, resume: data.resume, plan: data.plan }), [categories, data.resume, data.plan]);
    const sourceErrors = Object.values(data.errors).filter(Boolean);
    const completeSources = readiness.sources;
    const partial = readiness.categoryCount > 0 && readiness.categoryCount < readiness.categoryTotal;

    const downloadReport = () => {
        setDownloadError("");
        try {
            const content = buildReadinessReportText({ readiness, categories, insights, recommendations, plan: data.plan, resume: data.resume });
            const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `prepmetric-readiness-report-${new Date().toISOString().slice(0, 10)}.txt`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 0);
            setActionMessage("Your report was downloaded using the results currently shown on this page.");
        } catch {
            setDownloadError("The report could not be created. Please try again.");
        }
    };

    const scoreRingStyle = readiness.score == null ? undefined : { "--readiness-score": `${readiness.score}%` };
    const scoreRingLabel = readiness.score == null ? "Readiness score unavailable" : `${readiness.score}% readiness`;
    const dataDate = readiness.assessmentDate ? new Date(readiness.assessmentDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : null;
    const nextThreshold = readiness.nextLevelAt;
    const pointsToNext = nextThreshold == null ? null : Math.max(0, nextThreshold - readiness.score);

    return <div className="page-container readiness-report-page">
        <header className="readiness-page-header">
            <div><h1>Readiness Report</h1><p>Readiness based on your saved PrepMetric assessment results and preparation plan.</p></div>
            <div className="readiness-header-actions">
                <button type="button" className="readiness-button secondary" onClick={downloadReport} disabled={loading}><ArrowDownToLine size={15}/>Download Report</button>
                <button type="button" className="readiness-button primary" onClick={() => refresh("Readiness recalculated from the latest saved results. No separate assessment session is stored.")} disabled={loading}><RotateCcw size={15}/>{loading ? "Reassessing…" : "Reassess Readiness"}</button>
            </div>
        </header>
        {actionMessage && <p className="readiness-action-message" role="status">{actionMessage}</p>}
        {downloadError && <p className="readiness-error-message" role="alert">{downloadError}</p>}
        {sourceErrors.length > 0 && <div className="readiness-load-error" role="alert"><AlertCircle size={16}/><span>{sourceErrors.join(" ")} {readiness.score != null ? "The report is partial." : "Assessment data may be incomplete."}</span><button type="button" onClick={() => refresh()} disabled={loading}>Retry</button></div>}

        <section className="readiness-summary-grid" aria-label="Readiness summary">
            <article className="readiness-panel readiness-overall-card">
                <div className="readiness-overall-layout">
                    <div className="readiness-score-ring" style={scoreRingStyle} role="img" aria-label={scoreRingLabel}><div><strong>{loading ? "…" : readiness.score == null ? "—" : `${readiness.score}%`}</strong><span>Overall</span></div></div>
                    <div className="readiness-overall-copy">
                        <span className="readiness-eyebrow">Overall Interview Readiness</span>
                        <h2>{loading ? "Preparing your report" : readiness.score == null ? "Your readiness is not scored yet" : "Your current readiness"}</h2>
                        {readiness.level && <span className={`readiness-level-badge ${readiness.level.toLowerCase()}`}>{readiness.level}{partial ? " · Partial data" : ""}</span>}
                        <p>{readiness.score == null ? "Analyze a resume or generate a saved preparation plan to calculate readiness from real results." : `${readiness.categoryCount} of ${readiness.categoryTotal} categories contributed. The score is an equal-weight average of available categories only; missing categories are excluded.`}</p>
                        <small className="readiness-scoring-note">Resume uses the saved PrepMetric 100-point rubric. Skill Gap uses matched ÷ classified requirements.</small>
                        <small>{loading ? <><LoaderCircle size={13} className="readiness-spinner"/> Loading saved results…</> : dataDate ? <><CheckCircle2 size={13}/> Based on records through {dataDate}</> : <><AlertCircle size={13}/> No scored records are available.</>}</small>
                        {completeSources.length > 0 && <small className="readiness-source-list">Sources: {completeSources.join(", ")}</small>}
                        {partial && <small className="readiness-partial-note">Technical and behavioral evaluations are not currently saved by this application.</small>}
                    </div>
                </div>
            </article>

            <article className="readiness-panel readiness-category-card">
                <PanelHeading Icon={BarChart3} title="Category Readiness" description="Scores use only available saved results."/>
                <div className="readiness-category-list">{categories.map((item) => {
                    const { Icon, color } = categoryIcons[item.id];
                    const available = Number.isFinite(item.score);
                    return <div className={`readiness-category-row ${available ? "" : "unavailable"}`} key={item.id}>
                        <span className={`readiness-category-icon ${color}`}><Icon size={14}/></span>
                        <span className="readiness-category-name">{item.label}<small>{item.source}{item.updatedAt ? ` · ${new Date(item.updatedAt).toLocaleDateString()}` : ""}</small></span>
                        <div className="readiness-category-track" role={available ? "progressbar" : undefined} aria-label={available ? `${item.label}: ${Math.round(item.score)} percent` : undefined} aria-valuemin={available ? 0 : undefined} aria-valuemax={available ? 100 : undefined} aria-valuenow={available ? Math.round(item.score) : undefined} aria-valuetext={!available ? "Not available from saved results" : undefined}><span style={{ width: `${available ? Math.max(0, Math.min(100, item.score)) : 0}%` }}/></div>
                        <strong>{available ? `${Math.round(item.score)}%` : "—"}</strong><Link to={item.to}>{available ? "View" : item.action}<ArrowRight size={11}/></Link>
                    </div>;
                })}</div>
                {Array.isArray(data.resume?.analysis?.scoreBreakdown) && data.resume.analysis.scoreBreakdown.length > 0 && <details className="readiness-rubric-details"><summary>Resume score breakdown</summary><ul>{data.resume.analysis.scoreBreakdown.map((item) => <li key={item.name}><span><strong>{item.name}</strong><small>{item.feedback}</small></span><b>{item.score}/{item.maxScore}</b></li>)}</ul></details>}
            </article>

            <article className="readiness-panel readiness-level-card">
                <PanelHeading Icon={Award} title="Readiness Level" description="Defined from the calculated readiness score."/>
                <div className="readiness-current-level"><span>Your Level</span><strong>{loading ? "Loading…" : readiness.level || "Not available"}</strong></div>
                <div className="readiness-stage-chart" aria-label="Readiness levels: Beginner 0 to 39, Developing 40 to 59, Good 60 to 79, Excellent 80 to 100">
                    {READINESS_LEVELS.map((stage) => <div className={`readiness-stage ${readiness.level === stage.name ? "current" : ""}`} key={stage.name}><span className="readiness-stage-bar"/><small>{stage.name}</small><em>{stage.min === 0 ? "0–39" : `${stage.min}–${stage.next - 1}`}</em></div>)}
                </div>
                <p className="readiness-data-caption">{readiness.level ? nextThreshold == null ? "You have reached the highest defined level." : `Reach ${nextThreshold}% to enter ${READINESS_LEVELS.find((stage) => stage.min === nextThreshold)?.name}. ${pointsToNext} more points needed.` : "A level appears after at least one supported score is recorded."}</p>
            </article>
        </section>

        <div className="readiness-middle-grid">
            <section className="readiness-panel readiness-radar-panel">
                <PanelHeading Icon={Target} title="Readiness by Category" description="A category score profile based on available evidence."/>
                <div className="readiness-profile-list">{categories.map((item) => <div className="readiness-profile-row" key={item.id}><div><strong>{item.label}</strong><small>{Number.isFinite(item.score) ? item.source : "Not available yet — complete the linked assessment when supported."}</small></div><span>{Number.isFinite(item.score) ? `${Math.round(item.score)}%` : "—"}</span><div className="readiness-profile-track"><span className={item.id} style={{ width: `${Number.isFinite(item.score) ? Math.max(0, Math.min(100, item.score)) : 0}%` }}/></div></div>)}</div>
                <p className="readiness-chart-note">Technical and behavioral practice pages currently provide guidance but do not save evaluated scores.</p>
            </section>

            <section className="readiness-panel readiness-strength-panel">
                <PanelHeading Icon={Target} title="Strengths & Areas for Improvement" description="Taken from the actual resume analysis and saved plan."/>
                <div className="readiness-strength-grid">
                    <InsightBox title="Your Strengths" Icon={CheckCircle2} tone="positive" items={insights.strengths} empty="No evidence-supported strengths are available yet."/>
                    <InsightBox title="Areas to Improve" Icon={AlertCircle} tone="focus" items={insights.improvements} empty="No saved improvement items are available yet."/>
                </div>
            </section>
        </div>

        <div className="readiness-bottom-grid">
            <section className="readiness-panel readiness-recommendations">
                <PanelHeading Icon={Lightbulb} title="Personalized Recommendations" description="Resume suggestions and preparation-plan tasks from saved results."/>
                {loading ? <EmptyState title="Loading recommendations" description="Checking saved resume feedback and plan tasks."/> : recommendations.length ? <div className="readiness-recommendation-list">{recommendations.map((item, index) => <article className="readiness-recommendation" key={`${item.title}-${index}`}><span className={`readiness-priority ${item.priority.toLowerCase()}`}>{item.priority}</span><div><h3>{item.title}</h3><p>{item.description || "See the related analysis for details."}</p><small>{item.section} · {item.source}</small></div><Link to={item.to} aria-label={`Open ${item.section} for ${item.title}`}><ArrowRight size={15}/></Link></article>)}</div> : <EmptyState title="No personalized suggestions yet" description="Complete a resume analysis or create a saved skill-gap plan to generate evidence-based actions." to="/resume-analysis" action="Analyze a resume"/>}
            </section>

            <section className="readiness-panel readiness-next-steps">
                <PanelHeading Icon={ListChecks} title="Next Steps" description="Start with the highest-priority actions supported by your data."/>
                {loading ? <EmptyState title="Loading next steps" description="Preparing actions from saved results."/> : recommendations.length ? <div className="readiness-steps-list">{recommendations.slice(0, 4).map((item, index) => <div className="readiness-step" key={`${item.title}-${index}`}><span className="readiness-step-number">{index + 1}</span><div className="readiness-step-copy"><strong>{item.title}</strong><p>{item.description}</p></div><Link to={item.to} aria-label={`Go to ${item.section}`}><ArrowRight size={14}/></Link></div>)}</div> : <EmptyState title="Start with a resume analysis" description="A saved score gives this report its first readiness signal." to="/resume-analysis" action="Open Resume Analysis"/>}
            </section>
        </div>
        <p className="readiness-method-footer">Readiness method: arithmetic mean of available Resume & Profile and saved Skill Gap Analysis category scores. Levels: Beginner 0–39, Developing 40–59, Good 60–79, Excellent 80–100. No category without recorded results is counted as zero.</p>
    </div>;
}

function InsightBox({ title, Icon, tone, items, empty }) {
    return <div className={`readiness-strength-box ${tone}`}><h3><Icon size={14}/>{title}</h3>{items.length ? <ul>{items.slice(0, 5).map((item, index) => <li key={`${item.title}-${index}`}><strong>{item.title}</strong><p>{item.evidence || "Recorded in the completed assessment."}</p><Link to={item.to}>View evidence<ArrowRight size={12}/></Link></li>)}</ul> : <p className="readiness-insight-empty">{empty}</p>}</div>;
}

export default ReadinessReport;
