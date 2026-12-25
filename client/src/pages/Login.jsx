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

function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [formData, setFormData] = useState({ email: "", password: "" });
    const [message, setMessage] = useState(() => oauthErrorMessage(location.search));
    const [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [oauthExchanging, setOAuthExchanging] = useState(() => new URLSearchParams(location.search).get("oauth") === "success");
    const oauthExchangeStarted = useRef(false);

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
                    <p className="login-eyebrow">Your next step starts here</p>
                    <h1>Build confidence for your next <span>interview.</span></h1>
                    <p className="login-lede">
                        A simple space to improve your resume, practice interview questions, and keep your career goals moving.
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
                    <p>Small steps today can make your next interview feel easier.</p>
                    <cite>Built around student goals</cite>
                </blockquote>
            </section>

            <section className="login-form-side" aria-label="Sign in">
                <div className="login-card">
                    <div className="login-card-heading">
                        <p className="login-eyebrow">Welcome back</p>
                        <h2>Let’s get you ready.</h2>
                        <p>Sign in to pick up where you left off.</p>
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

                        <button className="login-submit" type="submit" disabled={loading || oauthExchanging}>
                            <span>{loading ? "Signing in…" : oauthExchanging ? "Completing sign-in…" : "Sign In"}</span>
                            {!loading && !oauthExchanging && <ArrowRight size={17} aria-hidden="true" />}
                        </button>
                        {message && <p className="login-feedback login-error" role="alert">{message}</p>}
                        {notice && <p className="login-feedback" role="status">{notice}</p>}
                    </form>

                    <p className="login-signup">Don’t have an account? <Link to="/register">Sign Up</Link></p>
                </div>
            </section>
        </main>
    );
}

export default Login;
