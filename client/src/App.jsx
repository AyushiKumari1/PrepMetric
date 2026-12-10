import { useEffect } from "react";
import {BrowserRouter,Routes,Route,Navigate,useLocation} from "react-router-dom";

import Register from "./pages/Register";
import Login from "./pages/Login";

import Dashboard from "./pages/Dashboard";
import ResumeAnalysis from "./pages/ResumeAnalysis";
import JobDescription from "./pages/JobDescription";
import SkillGapAnalysis from "./pages/SkillGapAnalysis";
import MockInterviews from "./pages/MockInterviews";
import TechnicalQuestion from "./pages/TechnicalQuestion";
import BehavioralQuestion from "./pages/BehavioralQuestion";
import ProgressTracking from "./pages/ProgressTracking";
import Performance from "./pages/Performance";
import ReadinessReport from "./pages/ReadinessReport";
import PreparationPlan from "./pages/PreparationPlan";
import CompanyPreparation from "./pages/CompanyPreparation";
import Settings from "./pages/Settings";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";

import DashboardLayout from "./components/DashboardLayout";

import "./App.css";
import "./styles/sidebar.css";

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

        </BrowserRouter>
    );
}

export default App;
