import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";

import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import LogoutConfirmationDialog from "./LogoutConfirmationDialog";
import ChatAssistant from "./ChatAssistant";
import api from "../services/api";

function DashboardLayout() {
    const location = useLocation();
    const navigate = useNavigate();
    const [logoutOpen, setLogoutOpen] = useState(false);
    const [logoutPending, setLogoutPending] = useState(false);
    const [logoutError, setLogoutError] = useState("");
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try { return localStorage.getItem("prepmetric-sidebar-collapsed") === "true"; } catch { return false; }
    });
    const logoutTriggerRef = useRef(null);
    let token = null;
    try {
        token = localStorage.getItem("token");
    } catch {
        token = null;
    }
    const [authStatus, setAuthStatus] = useState(() => token ? "checking" : "unauthenticated");
    const [authCheckAttempt, setAuthCheckAttempt] = useState(0);

    useEffect(() => {
        if (!token) return undefined;

        let active = true;
        api.get("/api/auth/profile")
            .then(() => {
                if (active) setAuthStatus("authenticated");
            })
            .catch((error) => {
                if (!active) return;
                if (error.response?.status === 401 || error.response?.status === 404) {
                    try {
                        localStorage.removeItem("username");
                        localStorage.removeItem("email");
                        localStorage.removeItem("token");
                    } catch {
                        // Redirect even when browser storage is unavailable.
                    }
                    setAuthStatus("unauthenticated");
                    return;
                }
                setAuthStatus("error");
            });

        return () => { active = false; };
    }, [token, authCheckAttempt]);

    if (!token || authStatus === "unauthenticated") return <Navigate to="/login" replace state={{ from: location }}/>;
    if (authStatus === "checking") return <main className="session-check-state" role="status">Checking your PrepMetric session…</main>;
    if (authStatus === "error") {
        return <main className="session-check-state">
            <section role="alert" className="session-check-card">
                <h1>We couldn’t verify your session</h1>
                <p>Check your connection to PrepMetric and try again.</p>
                <button type="button" onClick={() => { setAuthStatus("checking"); setAuthCheckAttempt((attempt) => attempt + 1); }}>Try again</button>
            </section>
        </main>;
    }

    const requestLogout = (event) => {
        logoutTriggerRef.current = event.currentTarget;
        setLogoutError("");
        setLogoutOpen(true);
    };

    const toggleSidebar = () => setSidebarCollapsed((current) => {
        const next = !current;
        try { localStorage.setItem("prepmetric-sidebar-collapsed", String(next)); } catch { /* Keep the current layout for this session. */ }
        return next;
    });

    const confirmLogout = () => {
        if (logoutPending) return;
        setLogoutPending(true);
        setLogoutError("");
        try {
            localStorage.removeItem("username");
            localStorage.removeItem("email");
            // Remove the session token last, so a storage error above does not sign out early.
            localStorage.removeItem("token");
            setLogoutOpen(false);
            navigate("/login", { replace: true });
        } catch {
            setLogoutError("We couldn't log you out. Please try again.");
            setLogoutPending(false);
        }
    };

    return (
        <>
        <div className="app-layout" style={{ "--sidebar-width": sidebarCollapsed ? "76px" : "260px" }} inert={logoutOpen}>

            <Sidebar onRequestLogout={requestLogout} collapsed={sidebarCollapsed} />

            <div className="main-area">

                <Topbar onRequestLogout={requestLogout} logoutDialogOpen={logoutOpen} sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggleSidebar} />

                <main className="page-content">
                    <Outlet />
                </main>

                <ChatAssistant />

            </div>

        </div>
        {logoutOpen && <LogoutConfirmationDialog
            pending={logoutPending}
            error={logoutError}
            triggerRef={logoutTriggerRef}
            onCancel={() => { if (!logoutPending) setLogoutOpen(false); }}
            onConfirm={confirmLogout}
        />}
        </>
    );
}

export default DashboardLayout;
