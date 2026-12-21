import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    Activity,
    ArrowRight,
    BarChart3,
    Eye,
    EyeOff,
    FileText,
    LockKeyhole,
    Mail,
    MessageSquareText,
    Target
} from "lucide-react";
import api from "../services/api";
import "../styles/login.css";

const features = [
    { icon: FileText, title: "Resume Analysis", description: "Get useful feedback on your resume." },
    { icon: Target, title: "Skill Gap Analysis", description: "See what to build for your target role." },
    { icon: MessageSquareText, title: "Mock Interviews", description: "Practice with interview questions." },
    { icon: Activity, title: "Progress Tracking", description: "Keep track of your preparation." }
];

function oauthErrorMessage(search) {
    const query = new URLSearchParams(search);
    const code = query.get("oauth_error");
    if (!code) return "";
    const provider = query.get("provider");
    const providerName = provider ? `${provider[0].toUpperCase()}${provider.slice(1)}` : "Social";
    const messages = {
        provider_unconfigured: `${providerName} sign-in needs provider credentials in the server environment.`,
        oauth_unavailable: `${providerName} sign-in could not be started. Please try again.`,
        account_link_required: "This email is already used by a PrepMetric account. Sign in with that account first; automatic account linking is not available.",
        email_required: "This provider did not return a usable email address. Check its account profile or use another sign-in method.",
        sign_in_cancelled: "Sign-in was cancelled.",
        state_mismatch: "The sign-in request expired. Please try again.",
    };
    return messages[code] || "Social sign-in could not be completed. Please try again.";
}

function GoogleMark() {
    return (
        <svg className="login-google-mark" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2l6.6 5.1c3.9-3.6 6.1-8.8 6.1-15Z" />
            <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5l-6.8 5.2A20 20 0 0 0 24 44Z" />
            <path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7l-6.8-5.2a20 20 0 0 0 0 17.4l6.8-5.2Z" />
            <path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6.1 29.5 4 24 4A20 20 0 0 0 5.8 15.3l6.8 5.2c1.6-4.9 6.1-8.4 11.4-8.4Z" />
        </svg>
    );
}

function GitHubMark() {
    return (
        <svg className="login-github-mark" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.05c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.74.08-.74 1.2.08 1.83 1.23 1.83 1.23 1.07 1.83 2.8 1.3 3.49.99.11-.78.42-1.3.76-1.6-2.66-.3-5.46-1.33-5.46-5.93 0-1.31.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.65 1.65.24 2.87.12 3.17.77.84 1.23 1.91 1.23 3.22 0 4.61-2.8 5.62-5.47 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
        </svg>
    );
}

function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [formData, setFormData] = useState({ email: "", password: "" });
    const [message, setMessage] = useState(() => oauthErrorMessage(location.search));
    const [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [socialLoading, setSocialLoading] = useState("");
    const [oauthProviders, setOAuthProviders] = useState(null);
    const [oauthStatusError, setOAuthStatusError] = useState(false);
    const [oauthExchanging, setOAuthExchanging] = useState(() => new URLSearchParams(location.search).get("oauth") === "success");
    const oauthExchangeStarted = useRef(false);

    useEffect(() => {
        api.get("/api/auth/oauth/providers")
            .then(({ data }) => setOAuthProviders(Object.fromEntries(["google", "github"].map((provider) => [provider, Boolean(data?.[provider]?.configured)]))))
            .catch(() => setOAuthStatusError(true));
    }, []);

    useEffect(() => {
        const query = new URLSearchParams(location.search);
        const oauthError = query.get("oauth_error");
        if (oauthError) {
            window.history.replaceState(window.history.state, "", location.pathname);
            return;
        }

        if (query.get("oauth") !== "success" || oauthExchangeStarted.current) return;
        oauthExchangeStarted.current = true;
        window.history.replaceState(window.history.state, "", location.pathname);
        api.post("/api/auth/oauth/session")
            .then(({ data }) => {
                if (!data?.token || typeof data.token !== "string") throw new Error("The server did not return a PrepMetric session.");
                if (data.user?.username) localStorage.setItem("username", data.user.username);
                if (data.user?.email) localStorage.setItem("email", data.user.email);
                localStorage.setItem("token", data.token);
                let destination = location.state?.from?.pathname || "/dashboard";
                try {
                    const savedDestination = sessionStorage.getItem("prepmetric-oauth-destination");
                    if (savedDestination?.startsWith("/") && !savedDestination.startsWith("//")) destination = savedDestination;
                    sessionStorage.removeItem("prepmetric-oauth-destination");
                } catch {
                    // Continue to the dashboard if browser session storage is unavailable.
                }
                navigate(destination, { replace: true });
            })
            .catch((error) => {
                setMessage(error.response?.data?.message || "Social sign-in could not be completed. Please try again.");
                setOAuthExchanging(false);
            });
    }, [location.pathname, location.search, location.state, navigate]);

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const handleSocialLogin = (provider) => {
        if (loading || oauthExchanging || socialLoading) return;
        setMessage("");
        setNotice("");
        setSocialLoading(provider);
        try {
            const destination = location.state?.from?.pathname || "/dashboard";
            sessionStorage.setItem("prepmetric-oauth-destination", destination);
            window.location.assign(`${api.defaults.baseURL}/api/auth/${provider}`);
        } catch {
            setSocialLoading("");
            setMessage("Could not start sign-in. Please try again.");
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (loading) return;
        setLoading(true);
        setMessage("");
        setNotice("");

        try {
            const response = await api.post("/api/auth/login", formData);
            const data = response.data;
            localStorage.setItem("token", data.token);

            try {
                const profileResponse = await api.get("/api/auth/profile");
                const user = profileResponse.data?.user;
                if (user?.username) localStorage.setItem("username", user.username);
                if (user?.email) localStorage.setItem("email", user.email);
            } catch {
                // A valid token is enough to continue if profile lookup is temporarily unavailable.
                localStorage.setItem("email", formData.email);
            }

            const destination = location.state?.from?.pathname || "/dashboard";
            navigate(destination, { replace: true });
        } catch (error) {
            setMessage(error.response?.data?.message || "Unable to sign in. Check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="login-page">
            <section className="login-intro" aria-label="About PrepMetric">
                <Link className="login-brand" to="/login" aria-label="PrepMetric home">
                    <span className="login-brand-mark" aria-hidden="true">
                        <BarChart3 size={22} strokeWidth={2.3} />
                    </span>
                    <span className="login-brand-name">Prep<span>Metric</span></span>
                </Link>

                <div className="login-intro-content">
                    <p className="login-eyebrow">Career Preparation Platform</p>
                    <h1>Prepare smarter for your next <span>interview.</span></h1>
                    <p className="login-lede">
                        Analyze your resume, find skill gaps, practice interviews, and track your progress — all in one place.
                    </p>

                    <div className="login-features" aria-label="PrepMetric features">
                        {features.map(({ icon: Icon, title, description }) => (
                            <article className="login-feature" key={title}>
                                <span className="login-feature-icon"><Icon size={17} strokeWidth={1.9} /></span>
                                <h2>{title}</h2>
                                <p>{description}</p>
                            </article>
                        ))}
                    </div>
                </div>

                <blockquote className="login-quote">
                    <p>“A well-prepared mind turns opportunities into achievements.”</p>
                    <cite>PrepMetric</cite>
                </blockquote>
            </section>

            <section className="login-form-side" aria-label="Sign in">
                <div className="login-card">
                    <div className="login-card-heading">
                        <p className="login-eyebrow">Welcome to PrepMetric</p>
                        <h2>Sign in to your workspace</h2>
                        <p>Continue your preparation journey.</p>
                    </div>

                    <form className="login-form" onSubmit={handleSubmit}>
                        <div className="login-field">
                            <label htmlFor="login-email">Email address</label>
                            <div className="login-input-wrap">
                                <Mail size={17} aria-hidden="true" />
                                <input
                                    id="login-email"
                                    type="email"
                                    name="email"
                                    placeholder="Enter your email address"
                                    autoComplete="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>

                        <div className="login-field">
                            <div className="login-label-row">
                                <label htmlFor="login-password">Password</label>
                                <button
                                    className="login-text-button"
                                    type="button"
                                    onClick={() => setNotice("Password reset is not configured yet. Please contact your project administrator.")}
                                >
                                    Forgot password?
                                </button>
                            </div>
                            <div className="login-input-wrap">
                                <LockKeyhole size={17} aria-hidden="true" />
                                <input
                                    id="login-password"
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                    required
                                    value={formData.password}
                                    onChange={handleChange}
                                />
                                <button
                                    className="login-visibility-button"
                                    type="button"
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    aria-pressed={showPassword}
                                    onClick={() => setShowPassword((visible) => !visible)}
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        <label className="login-remember">
                            <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                            <span>Remember me</span>
                        </label>

                        <button className="login-submit" type="submit" disabled={loading || oauthExchanging || Boolean(socialLoading)}>
                            <span>{loading ? "Signing in…" : oauthExchanging ? "Completing sign-in…" : "Sign In"}</span>
                            {!loading && !oauthExchanging && <ArrowRight size={17} aria-hidden="true" />}
                        </button>
                        {message && <p className="login-feedback login-error" role="alert">{message}</p>}
                        {notice && <p className="login-feedback" role="status">{notice}</p>}
                    </form>

                    <div className="login-divider"><span>or continue with</span></div>
                    <div className="login-socials" aria-label="Other sign-in options">
                        <button type="button" onClick={() => handleSocialLogin("google")} disabled={loading || oauthExchanging || Boolean(socialLoading) || !oauthProviders?.google} aria-busy={socialLoading === "google"} title={oauthProviders && !oauthProviders.google ? "Google sign-in is not configured on the server" : undefined}>
                            <GoogleMark />
                            <span>{socialLoading === "google" ? "Opening…" : "Continue with Google"}</span>
                        </button>
                        <button type="button" onClick={() => handleSocialLogin("github")} disabled={loading || oauthExchanging || Boolean(socialLoading) || !oauthProviders?.github} aria-busy={socialLoading === "github"} title={oauthProviders && !oauthProviders.github ? "GitHub sign-in is not configured on the server" : undefined}>
                            <GitHubMark />
                            <span>{socialLoading === "github" ? "Opening…" : "Continue with GitHub"}</span>
                        </button>
                    </div>
                    {oauthStatusError && <p className="login-provider-status" role="status">We couldn’t check social sign-in availability. Email and password sign-in are still available; try again shortly.</p>}
                    {oauthProviders && Object.values(oauthProviders).some((configured) => !configured) && <p className="login-provider-status" role="status">{Object.entries(oauthProviders).filter(([, configured]) => !configured).map(([provider]) => `${provider[0].toUpperCase()}${provider.slice(1)}`).join(", ")} sign-in {Object.values(oauthProviders).filter((configured) => !configured).length === 1 ? "is" : "are"} unavailable until {Object.values(oauthProviders).filter((configured) => !configured).length === 1 ? "its credentials are" : "their credentials are"} configured on the server.</p>}

                    <p className="login-signup">Don’t have an account? <Link to="/register">Sign Up</Link></p>
                </div>
            </section>
        </main>
    );
}

export default Login;
