import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, CheckCircle2, Circle, Code2, FileText, Layers3, MessageSquare, Search, ShieldCheck, Target } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api.js";
import { companyTracks, getCompanyTrackProgress, matchesPreparationFocus } from "../utils/companyPreparation.js";
import "../styles/companyPreparation.css";

const focusIcons = [Code2, Layers3, ShieldCheck, MessageSquare];
const focusDescriptions = [
    "Build confidence with original exercises and explain your reasoning as you solve them.",
    "Break unfamiliar questions into smaller steps and compare more than one approach.",
    "Review architecture fundamentals, system boundaries and practical tradeoffs.",
    "Prepare concise examples from your real projects, learning and teamwork.",
];

export default function CompanyPreparation() {
    const [plan, setPlan] = useState(null);
    const [selected, setSelected] = useState("Google");
    const [query, setQuery] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadPlan = async() => {
        try {
            const response = await api.get("/api/preparation-plans/");
            const savedPlan = response.data.plan || null;
            setPlan(savedPlan);
            setError("");
            if (savedPlan?.company && companyTracks.some((track) => track.company === savedPlan.company)) setSelected(savedPlan.company);
        } catch (requestError) {
            if (requestError.response?.status !== 404) setError(requestError.response?.data?.message || "Saved preparation progress could not be loaded.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        api.get("/api/preparation-plans/").then((response) => {
            if (!active) return;
            const savedPlan = response.data.plan || null;
            setPlan(savedPlan);
            if (savedPlan?.company && companyTracks.some((item) => item.company === savedPlan.company)) setSelected(savedPlan.company);
        }).catch((requestError) => {
            if (active && requestError.response?.status !== 404) setError(requestError.response?.data?.message || "Saved preparation progress could not be loaded.");
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const track = companyTracks.find((item) => item.company === selected) || companyTracks[0];
    const progress = useMemo(() => getCompanyTrackProgress(plan?.tasks, track.focus), [plan, track]);
    const filteredTracks = companyTracks.filter((item) => item.company.toLowerCase().includes(query.trim().toLowerCase()));
    const role = plan?.company === selected && plan?.targetRole ? plan.targetRole : track.role;

    return <main className="company-page"><div className="company-shell">
        <header className="company-heading">
            <div><span className="company-kicker">CAREER PREPARATION</span><h1>Company Preparation</h1><p>Build a focused preparation strategy for your target company and role.</p></div>
            <Link className="company-plan-link" to="/preparation-plan">Open Preparation Plan <ArrowRight size={16}/></Link>
        </header>

        {error && <p className="company-error" role="alert">{error} Progress may be incomplete. <button type="button" onClick={() => { setLoading(true); setError(""); loadPlan(); }}>Retry</button></p>}

        <section className="company-layout" aria-label="Company preparation track">
            <aside className="company-picker-panel">
                <label className="company-search"><Search size={16}/><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search companies" aria-label="Search companies" /></label>
                <div className="company-picker" role="group" aria-label="Choose a company">
                    {filteredTracks.length ? filteredTracks.map((item) => <button key={item.company} type="button" className={selected === item.company ? "active" : ""} aria-pressed={selected === item.company} onClick={() => setSelected(item.company)}><span className="company-monogram" aria-hidden="true">{item.company.split(/\s+/).map((part) => part[0]).join("").slice(0, 2)}</span><span>{item.company}</span></button>) : <p className="company-no-results">No companies match “{query}”.</p>}
                </div>
                <p className="company-picker-hint">Choose a company to review its general preparation track.</p>
            </aside>

            <article className="company-track">
                <header className="company-track-header">
                    <div className="company-track-title"><span className="company-monogram company-monogram-large" aria-hidden="true">{track.company.split(/\s+/).map((part) => part[0]).join("").slice(0, 2)}</span><div><span className="company-kicker">GENERAL PREPARATION TRACK</span><h2>{track.company}</h2><p>Suggested focus areas for a <strong>{role}</strong> role</p></div></div>
                    <Link className="company-role-link" to="/preparation-plan"><BriefcaseBusiness size={15}/><span>{plan?.company === selected && plan?.targetRole ? "Role from your saved plan" : "Suggested role"}</span></Link>
                </header>

                <section className="company-progress-summary" aria-label="Saved plan coverage">
                    <div className="company-progress-primary"><span className="company-kicker">MATCHING TASK COMPLETION</span><strong>{loading ? "…" : progress.percent == null ? "—" : `${progress.percent}%`}</strong><p>{loading ? "Loading saved plan progress" : progress.percent == null ? "No matching tasks in your saved plan yet" : `${progress.done} of ${progress.relevant.length} matching saved tasks complete`}</p></div>
                    {progress.percent != null && <div className="company-progress-track" role="progressbar" aria-label="Matching saved task completion" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress.percent}%` }}/></div>}
                    <div className="company-coverage"><Target size={17}/><span><strong>{progress.trackedAreas} of {progress.totalAreas}</strong> focus areas covered by saved tasks</span></div>
                </section>

                <section className="company-focus-section" aria-labelledby="focus-heading">
                    <div className="company-section-heading"><div><h3 id="focus-heading">Preparation focus areas</h3><p>Progress reflects only tasks saved in your latest preparation plan.</p></div><span className="company-focus-count">{track.focus.length} areas</span></div>
                    <div className="company-focus-grid">{track.focus.map((item, index) => {
                        const matching = progress.relevant.filter((task) => matchesPreparationFocus(`${task.skill || ""} ${task.title || ""} ${task.description || ""}`, item));
                        const complete = matching.length > 0 && matching.every((task) => task.status === "completed");
                        const Icon = focusIcons[index % focusIcons.length];
                        return <section key={item} className={`company-focus-card ${matching.length ? "is-tracked" : "is-untracked"}`}>
                            <span className="company-focus-icon"><Icon size={18}/></span>
                            <div className="company-focus-content"><div className="company-focus-title"><h4>{item}</h4><span className={`company-area-status ${matching.length ? "tracked" : "untracked"}`}>{matching.length ? "Tracked" : "Not tracked"}</span></div><p>{focusDescriptions[index % focusDescriptions.length]}</p>
                                {matching.length ? <div className="company-task-status">{complete ? <CheckCircle2 size={15}/> : <Circle size={15}/>}<span>{matching.filter((task) => task.status === "completed").length} of {matching.length} saved tasks complete</span></div> : <div className="company-task-status muted"><Circle size={15}/><span>No matching saved tasks</span></div>}
                            </div>
                        </section>;
                    })}</div>
                </section>

                <footer className="company-note"><FileText size={16}/><span>These are general study suggestions, not verified hiring criteria or interview questions. Matching task completion is not an estimate of interview readiness.</span></footer>
                <div className="company-next-step"><span className="company-next-icon"><Target size={18}/></span><div><strong>{progress.untrackedAreas.length ? "Add a task for an uncovered area" : "Keep building your preparation plan"}</strong><p>{progress.untrackedAreas.length ? `Your plan does not yet cover ${progress.untrackedAreas[0]}. Add it to make your study coverage easier to track.` : "Continue with your saved tasks and review progress as you complete them."}</p></div><Link to="/preparation-plan" aria-label="Go to preparation plan"><ArrowRight size={18}/></Link></div>
            </article>
        </section>
    </div></main>;
}
