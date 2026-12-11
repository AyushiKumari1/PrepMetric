import { NavLink } from "react-router-dom";
import { useState } from "react";
import { Activity, BarChart3, BookOpen, BriefcaseBusiness, Building2, FileText, Gauge, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquare, Settings as SettingsIcon, Target, UserRound, X } from "lucide-react";

const sections = [
    { title: "WORKSPACE", links: [["Dashboard", "/dashboard", LayoutDashboard], ["Performance", "/performance", Gauge], ["Readiness Report", "/readiness-report", ListChecks]] },
    { title: "CAREER PREPARATION", links: [["Resume Analysis", "/resume-analysis", FileText], ["Job Description", "/job-description", BriefcaseBusiness], ["Skill Gap Analysis", "/skill-gap-analysis", Target], ["Preparation Plan", "/preparation-plan", ListChecks], ["Company Preparation", "/company-preparation", Building2]] },
    { title: "PRACTICE", links: [["Technical Practice", "/technical-question", BookOpen], ["Mock Interviews", "/mock-interviews", MessageSquare], ["Behavioral Practice", "/behavioral-question", Activity], ["Progress Tracking", "/progress-tracking", BarChart3]] },
];

function readAccountValue(key, fallback) {
    try { return localStorage.getItem(key)?.trim() || fallback; } catch { return fallback; }
}

function Sidebar({ onRequestLogout, collapsed }) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const username = readAccountValue("username", "Your account");
    const email = readAccountValue("email", "");
    const initial = username.charAt(0).toUpperCase() || "P";

    const closeMobile = () => setMobileOpen(false);
    const renderLink = ([label, to, Icon]) => <NavLink key={to} to={to} end title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} onClick={closeMobile} className={({ isActive }) => `pm-sidebar-link${isActive ? " active" : ""}`}><Icon size={18} aria-hidden="true"/><span className="pm-sidebar-label">{label}</span></NavLink>;

    return <>
        <button type="button" className={`pm-sidebar-backdrop${mobileOpen ? " open" : ""}`} aria-label="Close navigation" tabIndex={mobileOpen ? 0 : -1} onClick={closeMobile}/>
        <button type="button" className="pm-mobile-toggle" aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>{mobileOpen ? <X size={19}/> : <Menu size={19}/>}</button>
        <aside className={`pm-sidebar${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-mobile-open" : ""}`} aria-label="Application sidebar">
            <div className="pm-sidebar-brand">
                <span className="pm-brand-mark" aria-hidden="true"><Activity size={19}/></span>
                <span className="pm-brand-copy"><strong>PrepMetric</strong><small>Interview Preparation</small></span>
            </div>

            <nav className="pm-sidebar-navigation" aria-label="Main navigation">
                {sections.map((section) => <section className="pm-sidebar-section" key={section.title} aria-label={section.title}>
                    <h2 className="pm-sidebar-section-title">{section.title}</h2>
                    <div className="pm-sidebar-links">{section.links.map(renderLink)}</div>
                </section>)}
            </nav>

            <footer className="pm-sidebar-footer">
                <div className="pm-sidebar-account-links">
                    {renderLink(["Profile", "/profile", UserRound])}
                    {renderLink(["Settings", "/settings", SettingsIcon])}
                </div>
                <div className="pm-account-summary">
                    <span className="pm-account-avatar" aria-hidden="true">{initial}</span>
                    <span className="pm-account-copy"><strong>{username}</strong>{email && <small>{email}</small>}</span>
                    <button type="button" className="pm-logout-button" title="Log out" aria-label="Log out" onClick={(event) => { closeMobile(); onRequestLogout(event); }}><LogOut size={17}/></button>
                </div>
            </footer>
        </aside>
    </>;
}

export default Sidebar;
