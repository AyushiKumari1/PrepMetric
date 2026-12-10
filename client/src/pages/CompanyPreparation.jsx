import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, CheckCircle2, Circle, Code2, FileText, Layers3, MessageSquare, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api.js";
import { companyTracks, getCompanyTrackProgress, matchesPreparationFocus } from "../utils/companyPreparation.js";
import "../styles/companyPreparation.css";

export default function CompanyPreparation() {
    const [plan, setPlan] = useState(null);
    const [selected, setSelected] = useState("Google");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    useEffect(() => {
        let active = true;
        api.get("/api/preparation-plans/").then((response) => {
            if (active) { setPlan(response.data.plan || null); if (response.data.plan?.company && companyTracks.some((track) => track.company === response.data.plan.company)) setSelected(response.data.plan.company); }
        }).catch((requestError) => { if (active && requestError.response?.status !== 404) setError(requestError.response?.data?.message || "Saved preparation progress could not be loaded."); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);
    const track = companyTracks.find((item) => item.company === selected) || companyTracks[0];
    const progress = useMemo(() => getCompanyTrackProgress(plan?.tasks, track.focus), [plan, track]);
    return <main className="company-page"><div className="company-shell">
        <header className="company-heading"><div><span className="company-kicker">COMPANY PREPARATION</span><h1>Prepare with a clear focus</h1><p>General preparation guidance for common software and technology roles. These tracks are not verified hiring criteria or actual interview questions.</p></div><Link to="/preparation-plan"><span>Open your saved plan</span><ArrowRight size={16}/></Link></header>
        {error && <p className="company-error" role="alert">{error} Progress may be incomplete. <button type="button" onClick={() => { setLoading(true); setError(""); api.get("/api/preparation-plans/").then((response) => setPlan(response.data.plan || null)).catch((e) => setError(e.response?.data?.message || "Could not load saved progress.")).finally(() => setLoading(false)); }}>Retry</button></p>}
        <section className="company-layout"><nav className="company-picker" aria-label="Choose a company">{companyTracks.map((item) => <button key={item.company} className={selected === item.company ? "active" : ""} aria-pressed={selected === item.company} onClick={() => setSelected(item.company)}><BriefcaseBusiness size={15}/>{item.company}</button>)}</nav>
        <article className="company-track"><header><div><span className="company-kicker">GENERAL TRACK</span><h2>{track.company}</h2><p>Suggested focus for {plan?.company === selected && plan?.targetRole ? plan.targetRole : track.role}</p></div><div className="company-progress"><strong>{loading ? "…" : progress.percent == null ? "—" : `${progress.percent}%`}</strong><span>{progress.percent == null ? "No matching saved plan tasks" : "matching plan tasks complete"}</span></div></header>
        {progress.percent != null && <div className="company-progress-bar" role="progressbar" aria-label={`${track.company} preparation task completion`} aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${progress.percent}%`}}/></div>}
        <div className="company-focus-grid">{track.focus.map((item, index) => { const matching = progress.relevant.filter((task) => matchesPreparationFocus(`${task.skill || ""} ${task.title || ""} ${task.description || ""}`, item)); const complete = matching.length > 0 && matching.every((task) => task.status === "completed"); const Icon = [Code2, Layers3, ShieldCheck, MessageSquare][index]; return <section key={item} className="company-focus-card"><span className="company-focus-icon"><Icon size={18}/></span><div><h3>{item}</h3><p>{index === 0 ? "Practice with original exercises and explain your reasoning." : index === 1 ? "Review fundamentals and connect concepts to your projects." : index === 2 ? "Study tradeoffs using examples from systems you understand." : "Prepare concise examples from your actual work and learning."}</p>{matching.length > 0 && <small>{complete ? <CheckCircle2 size={12}/> : <Circle size={12}/>} {matching.filter((task) => task.status === "completed").length} of {matching.length} saved tasks complete</small>}</div></section>; })}</div>
        <footer className="company-note"><FileText size={15}/><span>Progress comes only from matching tasks in your latest saved preparation plan. General guidance; not a hiring prediction.</span></footer>
        </article></section>
    </div></main>;
}
