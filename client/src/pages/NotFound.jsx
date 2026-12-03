import { Link } from "react-router-dom";
import { ArrowLeft, CircleHelp } from "lucide-react";
import "../styles/notFound.css";

function NotFound() {
    return (
        <main className="not-found-page">
            <section className="not-found-card" aria-labelledby="not-found-title">
                <span className="not-found-icon" aria-hidden="true"><CircleHelp size={22} /></span>
                <p className="not-found-code">404 · PAGE NOT FOUND</p>
                <h1 id="not-found-title">We couldn’t find that page</h1>
                <p className="not-found-description">The link may be old, or the page may have moved.</p>
                <Link to="/dashboard"><ArrowLeft size={15} />Back to Dashboard</Link>
            </section>
        </main>
    );
}

export default NotFound;
