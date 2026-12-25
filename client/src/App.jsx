import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import "./App.css";
import "./styles/sidebar.css";

const Register = lazy(() => import("./pages/Register"));
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ResumeAnalysis = lazy(() => import("./pages/ResumeAnalysis"));
const JobDescription = lazy(() => import("./pages/JobDescription"));
const SkillGapAnalysis = lazy(() => import("./pages/SkillGapAnalysis"));
const MockInterviews = lazy(() => import("./pages/MockInterviews"));
const TechnicalQuestion = lazy(() => import("./pages/TechnicalQuestion"));
const BehavioralQuestion = lazy(() => import("./pages/BehavioralQuestion"));
const ProgressTracking = lazy(() => import("./pages/ProgressTracking"));
const Performance = lazy(() => import("./pages/Performance"));
const ReadinessReport = lazy(() => import("./pages/ReadinessReport"));
const PreparationPlan = lazy(() => import("./pages/PreparationPlan"));
const CompanyPreparation = lazy(() => import("./pages/CompanyPreparation"));
const Settings = lazy(() => import("./pages/Settings"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));
const DashboardLayout = lazy(() => import("./components/DashboardLayout"));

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
    "/profile": "Profile",
    "/settings": "Settings",
    "/login": "Login",
    "/register": "Sign Up",
};

function RouteDocumentTitle() {
    const { pathname } = useLocation();

    useEffect(() => {
        const normalizedPath = pathname.replace(/\/+$/, "") || "/";
        const pageTitle = normalizedPath === "/"
            ? "Login"
            : pageTitles[normalizedPath] || "Not Found";

        document.title = `PrepMetric | ${pageTitle}`;
    }, [pathname]);

    return null;
}

function App() {
    return (
        <BrowserRouter>
            <RouteDocumentTitle />

            <Suspense fallback={<div className="route-loading-state" role="status" aria-live="polite">Loading page…</div>}>
            <Routes>

                {/* Authentication pages */}
                <Route
                    path="/register"
                    element={<Register />}
                />

                <Route
                    path="/login"
                    element={<Login />}
                />

                <Route element={<DashboardLayout />}>

                    <Route
                        path="/dashboard"
                        element={<Dashboard />}
                    />

                    <Route
                        path="/resume-analysis"
                        element={<ResumeAnalysis />}
                    />

                    <Route
                        path="/job-description"
                        element={<JobDescription />}
                    />

                    <Route
                        path="/skill-gap-analysis"
                        element={<SkillGapAnalysis />}
                    />

                    <Route
                        path="/mock-interviews"
                        element={<MockInterviews />}
                    />

                    <Route
                        path="/technical-question"
                        element={<TechnicalQuestion />}
                    />

                    <Route
                        path="/behavioral-question"
                        element={<BehavioralQuestion />}
                    />

                    <Route
                        path="/progress-tracking"
                        element={<ProgressTracking />}
                    />

                    <Route
                        path="/performance"
                        element={<Performance />}
                    />

                    <Route
                        path="/readiness-report"
                        element={<ReadinessReport />}
                    />

                    <Route
                        path="/preparation-plan"
                        element={<PreparationPlan />}
                    />

                    <Route path="/company-preparation" element={<CompanyPreparation />} />

                    <Route path="/settings" element={<Settings />} />
                    <Route path="/profile" element={<Profile />} />

                </Route>


                {/* Default route */}
                <Route
                    path="/"
                    element={<Navigate to="/login" />}
                />

                <Route path="*" element={<NotFound />} />

            </Routes>
            </Suspense>

        </BrowserRouter>
    );
}

export default App;
