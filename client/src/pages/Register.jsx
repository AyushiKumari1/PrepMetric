import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Check, LockKeyhole, Mail, UserRound } from "lucide-react";
import api from "../services/api";
import "../styles/login.css";

function Register() {
    const [formData, setFormData] = useState({ username: "", email: "", password: "" });
    const [message, setMessage] = useState("");
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (loading) return;
        setLoading(true);
        setMessage("");
        setSuccess(false);
        try {
            await api.post("/api/auth/register", formData);
            setSuccess(true);
            setMessage("Your account is ready. Sign in to start preparing.");
            setFormData({ username: "", email: "", password: "" });
        } catch (error) {
            setMessage(error.response?.data?.message || "Unable to create your account. Check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="login-page register-page">
            <section className="login-intro" aria-label="About PrepMetric">
                <Link className="login-brand" to="/login" aria-label="PrepMetric sign in">
                    <span className="login-brand-mark" aria-hidden="true"><BarChart3 size={22} strokeWidth={2.3} /></span>
                    <span className="login-brand-name">Prep<span>Metric</span></span>
                </Link>

                <div className="login-intro-content">
                    <p className="login-eyebrow">Your next opportunity starts here</p>
                    <h1>Build confidence for your <span>next interview.</span></h1>
                    <p className="login-lede">Create your free account to turn your preparation into a clear, practical plan.</p>

                    <div className="register-benefits" aria-label="What you can do with PrepMetric">
                        <div><span><Check size={15} /></span><p><strong>Know what to work on</strong><br />Find skill gaps for the roles you want.</p></div>
                        <div><span><Check size={15} /></span><p><strong>Practice with purpose</strong><br />Get ready with focused interview practice.</p></div>
                        <div><span><Check size={15} /></span><p><strong>See your progress</strong><br />Keep your preparation moving forward.</p></div>
                    </div>
                </div>

                <blockquote className="login-quote">
                    <p>“A well-prepared mind turns opportunities into achievements.”</p>
                    <cite>PrepMetric</cite>
                </blockquote>
            </section>

            <section className="login-form-side" aria-label="Create your account">
                <div className="login-card register-card">
                    <div className="login-card-heading">
                        <p className="login-eyebrow">Get started for free</p>
                        <h2>Create your account</h2>
                        <p>Set up your workspace in less than a minute.</p>
                    </div>

                    <form className="login-form register-form" onSubmit={handleSubmit}>
                        <div className="login-field">
                            <label htmlFor="register-username">Your name</label>
                            <div className="login-input-wrap">
                                <UserRound size={17} aria-hidden="true" />
                                <input id="register-username" type="text" name="username" placeholder="e.g. Alex Morgan" autoComplete="name" minLength={2} maxLength={40} required value={formData.username} onChange={handleChange} />
                            </div>
                        </div>
                        <div className="login-field">
                            <label htmlFor="register-email">Email address</label>
                            <div className="login-input-wrap">
                                <Mail size={17} aria-hidden="true" />
                                <input id="register-email" type="email" name="email" placeholder="you@example.com" autoComplete="email" required value={formData.email} onChange={handleChange} />
                            </div>
                        </div>
                        <div className="login-field">
                            <label htmlFor="register-password">Password</label>
                            <div className="login-input-wrap">
                                <LockKeyhole size={17} aria-hidden="true" />
                                <input id="register-password" type="password" name="password" placeholder="Create a secure password" autoComplete="new-password" minLength={8} required value={formData.password} onChange={handleChange} />
                            </div>
                            <p className="register-hint">Use at least 8 characters.</p>
                        </div>

                        <button className="login-submit" type="submit" disabled={loading}>
                            <span>{loading ? "Creating your account…" : "Create account"}</span>
                            {!loading && <ArrowRight size={17} aria-hidden="true" />}
                        </button>
                        {message && <p className={`login-feedback ${success ? "register-success" : "login-error"}`} role={success ? "status" : "alert"}>{message}</p>}
                    </form>

                    <p className="login-signup">Already have an account? <Link to="/login">Sign in</Link></p>
                    <p className="register-terms">By creating an account, you agree to use PrepMetric responsibly.</p>
                </div>
            </section>
        </main>
    );
}

export default Register;
