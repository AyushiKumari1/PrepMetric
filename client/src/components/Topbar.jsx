import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Activity, AlertCircle, Bell, BookOpen, Check, ChevronDown, ClipboardList, Clock3, FileText, Lightbulb, LoaderCircle, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Settings as SettingsIcon, Sun, UserRound, X } from "lucide-react";
import { useTheme } from "../context/useTheme";
import { BILLING_STATE, getBillingNotice, getCurrentPlan, getPlanById, PLANS } from "../utils/plans";
import api from "../services/api";
import { loadReadinessData } from "../utils/readinessReport";
import { buildAccountNotifications, persistReadNotificationIds, readNotificationIds } from "../utils/notifications";
import "../styles/topbar.css";

const pageTitles = {
    "/dashboard": "Dashboard",
    "/resume-analysis": "Resume Analysis",
    "/job-description": "Job Description",
    "/skill-gap-analysis": "Skill Gap Analysis",
    "/mock-interviews": "Mock Interviews",
    "/technical-question": "Technical Question",
    "/behavioral-question": "Behavioral Question",
    "/progress-tracking": "Progress Tracking",
    "/performance": "Performance",
    "/readiness-report": "Readiness Report",
    "/preparation-plan": "Preparation Plan",
    "/company-preparation": "Company Preparation",
    "/settings": "Settings",
    "/profile": "Profile",
};

// The profile API currently has no subscription data. Until it does, the only
// confirmed app access is the Free tier; clicks never mutate this status.
const currentPlanId = getCurrentPlan(null);
const currentPlan = getPlanById(currentPlanId);
const billingNotice = getBillingNotice(BILLING_STATE);

function safeStorageValue(key, fallback) {
    try {
        return localStorage.getItem(key) || fallback;
    } catch {
        return fallback;
    }
}

const notificationIcons = { plan: ClipboardList, resume: FileText, practice: BookOpen, suggestion: Lightbulb };
const formatNotificationDate = (value) => {
    if (!value) return "Saved account activity";
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date) : "Saved account activity";
};

function Topbar({ onRequestLogout, logoutDialogOpen, sidebarCollapsed, onToggleSidebar }) {
    const location = useLocation();
    const { theme, setTheme } = useTheme();
    const [openPanel, setOpenPanel] = useState(null);
    const [planOpen, setPlanOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [notificationsLoading, setNotificationsLoading] = useState(false);
    const [notificationsError, setNotificationsError] = useState("");
    const [notificationWarning, setNotificationWarning] = useState("");
    const [readIds, setReadIds] = useState(readNotificationIds);
    const topbarRef = useRef(null);
    const planDialogRef = useRef(null);
    const planCloseRef = useRef(null);
    const notificationPanelRef = useRef(null);
    const userMenuRef = useRef(null);
    const lastTriggerRef = useRef(null);
    const userName = safeStorageValue("username", "Signed-in account");
    const email = safeStorageValue("email", "Email unavailable");
    const pageTitle = pageTitles[location.pathname] || "Dashboard";
    const unreadCount = notifications.filter((item) => !readIds.has(item.id)).length;

    const loadNotifications = useCallback(async() => {
        setNotificationsLoading(true);
        setNotificationsError("");
        setNotificationWarning("");
        const [readinessResult, sessionsResult] = await Promise.allSettled([
            loadReadinessData(api),
            api.get("/api/technical-practice/sessions"),
        ]);
        if (readinessResult.status === "rejected" && sessionsResult.status === "rejected") {
            setNotificationsError("Notifications could not be loaded. Check your connection and try again.");
            setNotifications([]);
            setNotificationsLoading(false);
            return;
        }
        const readiness = readinessResult.status === "fulfilled" ? readinessResult.value : null;
        const sessions = sessionsResult.status === "fulfilled" && Array.isArray(sessionsResult.value.data?.sessions) ? sessionsResult.value.data.sessions : [];
        setNotifications(buildAccountNotifications(readiness, sessions));
        const partialFailure = readinessResult.status === "rejected" || sessionsResult.status === "rejected" || readiness?.errors?.history || readiness?.errors?.plan;
        setNotificationWarning(partialFailure ? "Some saved activity could not be checked. These updates may be incomplete." : "");
        setNotificationsLoading(false);
    }, []);

    const markNotificationRead = (id) => {
        const next = new Set(readIds).add(id);
        persistReadNotificationIds(next);
        setReadIds(next);
    };

    const markAllNotificationsRead = () => {
        const next = new Set(readIds);
        notifications.forEach((item) => next.add(item.id));
        persistReadNotificationIds(next);
        setReadIds(next);
    };

    useEffect(() => {
        if (!openPanel && !planOpen && !userMenuOpen) return undefined;
        const handlePointerDown = (event) => {
            if (!logoutDialogOpen && topbarRef.current && !topbarRef.current.contains(event.target)) {
                setOpenPanel(null);
                setUserMenuOpen(false);
            }
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                if (logoutDialogOpen) return;
                setOpenPanel(null);
                setUserMenuOpen(false);
                setPlanOpen(false);
                lastTriggerRef.current?.focus();
            }
        };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [openPanel, planOpen, userMenuOpen, logoutDialogOpen]);

    useEffect(() => {
        if (planOpen) planCloseRef.current?.focus();
    }, [planOpen]);

    useEffect(() => {
        if (openPanel === "notifications") notificationPanelRef.current?.focus();
    }, [openPanel]);

    useEffect(() => {
        if (userMenuOpen) userMenuRef.current?.querySelector("a")?.focus();
    }, [userMenuOpen]);

    const handlePlanDialogKeyDown = (event) => {
        if (event.key !== "Tab") return;
        const focusable = planDialogRef.current?.querySelectorAll("button:not(:disabled)");
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    const openPlanDetails = (event) => {
        lastTriggerRef.current = event.currentTarget;
        setOpenPanel(null);
        setUserMenuOpen(false);
        setPlanOpen(true);
    };
    const toggleNotifications = (event) => {
        lastTriggerRef.current = event.currentTarget;
        setPlanOpen(false);
        setUserMenuOpen(false);
        const willOpen = openPanel !== "notifications";
        setOpenPanel(willOpen ? "notifications" : null);
        if (willOpen) loadNotifications();
    };
    const toggleUserMenu = (event) => {
        lastTriggerRef.current = event.currentTarget;
        setPlanOpen(false);
        setOpenPanel(null);
        setUserMenuOpen((current) => !current);
    };
    return <>
        <header className="topbar resume-topbar">
            <div className="topbar-left"><button type="button" className="sidebar-toggle-button" onClick={onToggleSidebar} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebarCollapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button><h2>{pageTitle}</h2></div>
            <div className="topbar-right" ref={topbarRef}>
                <div className="header-theme-switch" role="group" aria-label="Color theme">
                    <button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} aria-label="Use light theme" onClick={() => setTheme("light")}><Sun size={14}/><span>Light</span></button>
                    <button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} aria-label="Use dark theme" onClick={() => setTheme("dark")}><Moon size={14}/><span>Dark</span></button>
                </div>
                <button className="plan-button" type="button" aria-haspopup="dialog" aria-expanded={planOpen} aria-controls="plan-details-dialog" onClick={openPlanDetails}>{currentPlan.name} Plan</button>
                <div className="header-popover-wrap">
                    <button className={`notification-button${unreadCount ? " has-unread" : ""}`} type="button" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"} aria-haspopup="dialog" aria-expanded={openPanel === "notifications"} aria-controls="notification-panel" onClick={toggleNotifications}><Bell size={17}/>{unreadCount > 0 && <span className="notification-count" aria-hidden="true">{unreadCount > 9 ? "9+" : unreadCount}</span>}</button>
                    {openPanel === "notifications" && <section className="header-popover notification-panel" id="notification-panel" role="dialog" aria-label="Notifications" tabIndex="-1" ref={notificationPanelRef}>
                        <div className="header-popover-heading"><div><strong>Notifications</strong><span>Updates from your saved PrepMetric activity</span></div><div className="notification-heading-actions">{unreadCount > 0 && <button type="button" className="notification-mark-read" onClick={markAllNotificationsRead}>Mark all read</button>}<button type="button" className="popover-close" aria-label="Close notifications" onClick={() => { setOpenPanel(null); lastTriggerRef.current?.focus(); }}><X size={16}/></button></div></div>
                        {notificationWarning && <p className="notification-warning" role="status"><AlertCircle size={14}/>{notificationWarning}</p>}
                        {notificationsLoading ? <div className="notification-state" role="status"><LoaderCircle size={17} className="notification-spinner"/>Checking your saved activity…</div> : notificationsError ? <div className="notification-state error" role="alert"><AlertCircle size={17}/><span>{notificationsError}</span><button type="button" onClick={loadNotifications}>Retry</button></div> : notifications.length ? <div className="notification-list">{notifications.map((item) => { const Icon = notificationIcons[item.kind] || Bell; const isRead = readIds.has(item.id); return <Link key={item.id} to={item.to} className={`notification-item${isRead ? " read" : " unread"}`} onClick={() => { markNotificationRead(item.id); setOpenPanel(null); }}><span className={`notification-item-icon ${item.kind}`}><Icon size={15}/></span><span className="notification-item-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{formatNotificationDate(item.date)}</small></span>{!isRead && <span className="notification-unread-dot" aria-label="Unread"/>}</Link>; })}</div> : <div className="notification-empty"><span className="notification-empty-icon"><Check size={18}/></span><strong>You're all caught up</strong><p>No saved activity updates right now.</p></div>}
                    </section>}
                </div>
                <div className="user-menu-wrap">
                    <button className="user-profile" type="button" onClick={toggleUserMenu} aria-expanded={userMenuOpen} aria-haspopup="dialog" aria-controls="account-dropdown" aria-label={`Open account menu for ${userName}`}>
                        <div className="user-avatar"><Activity size={16}/></div>
                        <div className="user-info"><span className="user-name">PREPMETRIC</span><span className="user-email">Team workspace</span></div>
                        <ChevronDown className="user-chevron" size={15}/>
                    </button>
                    {userMenuOpen && <section className="user-profile-menu" id="account-dropdown" role="dialog" aria-label="Workspace and account menu" ref={userMenuRef}>
                        <div className="account-dropdown-workspace"><span className="account-dropdown-avatar"><Activity size={15}/></span><div><strong>PREPMETRIC</strong><span>Team workspace</span></div></div>
                        <div className="account-dropdown-user"><strong>{userName}</strong><span>{email}</span></div>
                        <nav className="account-dropdown-actions" aria-label="Account actions">
                            <Link to="/profile" onClick={() => setUserMenuOpen(false)}><UserRound size={15}/><span>Profile</span></Link>
                            <Link to="/settings" onClick={() => setUserMenuOpen(false)}><SettingsIcon size={15}/><span>Settings</span></Link>
                            <button type="button" className="account-dropdown-logout" onClick={onRequestLogout}><LogOut size={15}/><span>Log out</span></button>
                        </nav>
                    </section>}
                </div>
            </div>
        </header>
        {planOpen && <div className="plan-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setPlanOpen(false); lastTriggerRef.current?.focus(); } }}>
            <section className="plan-details-dialog" id="plan-details-dialog" role="dialog" aria-modal="true" aria-labelledby="plan-dialog-title" tabIndex="-1" ref={planDialogRef} onKeyDown={handlePlanDialogKeyDown}>
                <button type="button" className="plan-dialog-close" ref={planCloseRef} aria-label="Close plan details" onClick={() => { setPlanOpen(false); lastTriggerRef.current?.focus(); }}><X size={17}/></button>
                <span className="plan-dialog-eyebrow">PLANS &amp; BILLING</span>
                <h2 id="plan-dialog-title">Choose your PrepMetric plan</h2>
                <p className="plan-dialog-current">Your current app access is <strong>{currentPlan.name}</strong>. Paid subscription status is not stored or managed by this version. Proposed prices are in USD; annual figures show the full year total.</p>
                <div className="plan-comparison-grid">
                    {PLANS.map((plan) => <article className={`plan-tier ${plan.id === currentPlanId ? "current" : "planned"}`} key={plan.id} aria-label={`${plan.name} plan`}>
                        <div className="plan-tier-heading"><div><h3>{plan.name}</h3><p>{plan.audience}</p></div><span className={`plan-tier-badge ${plan.availability}`}>{plan.id === currentPlanId ? "Current" : "Planned"}</span></div>
                        <div className="plan-tier-prices"><div><strong>${plan.monthlyPrice}</strong><span>/ month</span></div>{plan.annualTotal > 0 && <p>Estimated annual total: ${plan.annualTotal} for 12 months <span>(${(plan.annualTotal / 12).toFixed(2)}/month equivalent)</span></p>}</div>
                        {plan.availability === "planned" && <p className="plan-price-disclosure">Estimate only · no checkout or charge</p>}
                        <p className="plan-list-label">{plan.id === currentPlanId ? "Included today" : "What is available today"}</p><ul>{plan.features.map((feature) => <li key={feature}>{plan.id === currentPlanId ? <Check size={14}/> : <Clock3 size={14}/>}<span>{feature}</span></li>)}</ul>
                        <p className="plan-list-label">Usage limits</p><ul className="plan-limit-list">{plan.limits.map((limit) => <li key={limit}><span>{limit}</span></li>)}</ul>
                        {plan.id === currentPlanId ? <span className="plan-tier-action current"><Check size={14}/>Current plan</span> : <span className="plan-tier-action coming-soon"><Clock3 size={14}/>Coming soon</span>}
                    </article>)}
                </div>
                <div className={`plan-billing-state ${billingNotice.state}`} role={billingNotice.state === "error" ? "alert" : "status"} aria-busy={billingNotice.state === "loading"}>
                    <strong>{billingNotice.title}</strong>
                    <p>{billingNotice.description}</p>
                </div>
                <div className="plan-dialog-actions"><button type="button" className="plan-dialog-dismiss" onClick={() => { setPlanOpen(false); lastTriggerRef.current?.focus(); }}>Close</button></div>
            </section>
        </div>}
    </>;
}

export default Topbar;
