import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertCircle, BarChart3, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp,
    Code2, Database, FileText, Lightbulb, LoaderCircle, Network, Play, RefreshCw,
    Server, Target, X,
} from "lucide-react";
import api from "../services/api";
import { calculateTechnicalMetrics, filterTechnicalSessions, TECHNICAL_TOPICS } from "../utils/technicalPractice";
import "../styles/technicalQuestion.css";

const ALL_TOPICS = "All Topics";
const topics = [ALL_TOPICS, ...TECHNICAL_TOPICS];
let requestFallbackSequence = 0;
function createSessionRequestId() {
    try {
        if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    } catch { /* Fall back for browsers that restrict the crypto API. */ }
    requestFallbackSequence += 1;
    return `practice-${Date.now()}-${requestFallbackSequence}`;
}
const recommendations = [
    { topic: "System Design", description: "Practice architecture patterns, scalability, and trade-offs.", Icon: Database, color: "purple" },
    { topic: "Data Structures", description: "Review algorithms, complexity, and common data structures.", Icon: Network, color: "blue" },
    { topic: "Node.js", description: "Study APIs, asynchronous programming, and server-side concepts.", Icon: Server, color: "green" },
];

function getDefaultDifficulty() {
    try {
        const value = localStorage.getItem("prepmetric-default-difficulty");
        return ["Easy", "Medium", "Hard"].includes(value) ? value : "Medium";
    } catch { return "Medium"; }
}

function errorMessage(error, fallback) {
    return error?.response?.data?.message || fallback;
}

function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function MetricCard({ label, value, description, Icon, color }) {
    return <article className="technical-stat-card"><span className={`technical-stat-icon ${color}`}><Icon size={18}/></span><div><span className="technical-stat-label">{label}</span><strong>{value}</strong><small>{description}</small></div></article>;
}

function TechnicalQuestion() {
    const [difficulty, setDifficulty] = useState(getDefaultDifficulty);
    const [topic, setTopic] = useState(ALL_TOPICS);
    const [history, setHistory] = useState([]);
    const [historyReady, setHistoryReady] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(true);
    const [historyError, setHistoryError] = useState("");
    const [historyTopic, setHistoryTopic] = useState(ALL_TOPICS);
    const [historyDifficulty, setHistoryDifficulty] = useState("All Difficulties");
    const [session, setSession] = useState(null);
    const [questionIndex, setQuestionIndex] = useState(0);
    const [answer, setAnswer] = useState("");
    const [starting, setStarting] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [finishing, setFinishing] = useState(false);
    const [actionError, setActionError] = useState("");
    const [actionNotice, setActionNotice] = useState("");
    const practiceRef = useRef(null);
    const startRequestIdRef = useRef(null);
    const startRequestOptionsRef = useRef(null);

    const readHistory = useCallback(async () => {
        const response = await api.get("/api/technical-practice/sessions");
        return Array.isArray(response.data.sessions) ? response.data.sessions : [];
    }, []);

    const loadHistory = useCallback(async () => {
        setHistoryLoading(true);
        setHistoryError("");
        try {
            setHistory(await readHistory());
            setHistoryReady(true);
        } catch (error) {
            setHistoryError(errorMessage(error, "Practice history could not be loaded."));
        } finally { setHistoryLoading(false); }
    }, [readHistory]);

    useEffect(() => {
        let active = true;
        readHistory().then((savedSessions) => {
            if (!active) return;
            setHistory(savedSessions);
            setHistoryReady(true);
        }).catch((error) => {
            if (active) setHistoryError(errorMessage(error, "Practice history could not be loaded."));
        }).finally(() => { if (active) setHistoryLoading(false); });
        return () => { active = false; };
    }, [readHistory]);

    const metrics = useMemo(() => calculateTechnicalMetrics(history), [history]);
    const filteredHistory = useMemo(() => filterTechnicalSessions(history, { topic: historyTopic, difficulty: historyDifficulty }), [history, historyTopic, historyDifficulty]);
    const currentQuestion = session?.questions?.[questionIndex] || null;

    const beginPractice = async (selectedTopic = topic) => {
        if (session?.status === "in_progress") {
            setActionError("Finish this session or choose Leave open before starting another one.");
            return;
        }
        setStarting(true);
        if (!startRequestIdRef.current || startRequestOptionsRef.current?.topic !== selectedTopic || startRequestOptionsRef.current?.difficulty !== difficulty) {
            startRequestIdRef.current = createSessionRequestId();
            startRequestOptionsRef.current = { topic: selectedTopic, difficulty };
        }
        setActionError("");
        setActionNotice("");
        try {
            const response = await api.post("/api/technical-practice/sessions", { topic: selectedTopic, difficulty, requestId: startRequestIdRef.current });
            setSession(response.data.session);
            startRequestIdRef.current = null;
            startRequestOptionsRef.current = null;
            setQuestionIndex(0);
            setAnswer("");
            await loadHistory();
            requestAnimationFrame(() => practiceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        } catch (error) {
            setActionError(errorMessage(error, "A question set could not be loaded. Check your connection and try again."));
        } finally { setStarting(false); }
    };

    const resumePractice = (savedSession) => {
        setSession(savedSession);
        const unansweredIndex = (savedSession.questions || []).findIndex((question) => !question.evaluation?.evaluatedAt);
        setQuestionIndex(unansweredIndex < 0 ? 0 : unansweredIndex);
        setAnswer("");
        setActionError("");
        setActionNotice("");
        requestAnimationFrame(() => practiceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };

    const submitAnswer = async (event) => {
        event.preventDefault();
        if (!currentQuestion || !answer.trim()) return;
        setSubmitting(true);
        setActionError("");
        setActionNotice("");
        try {
            const response = await api.post(`/api/technical-practice/sessions/${session._id}/questions/${currentQuestion.questionId}/answer`, { answer: answer.trim() });
            setSession((current) => ({ ...current, questions: current.questions.map((question) => question.questionId === currentQuestion.questionId ? response.data.question : question) }));
            setActionNotice("Automated feedback saved to this session.");
            await loadHistory();
        } catch (error) {
            setActionError(errorMessage(error, "This answer could not be evaluated. It has not been saved; you can retry."));
        } finally { setSubmitting(false); }
    };

    const finishSession = async () => {
        if (!session) return;
        setFinishing(true);
        setActionError("");
        try {
            const response = await api.post(`/api/technical-practice/sessions/${session._id}/complete`);
            setSession(response.data.session);
            setActionNotice("Practice session completed.");
            await loadHistory();
        } catch (error) {
            setActionError(errorMessage(error, "The session could not be marked complete. Please retry."));
        } finally { setFinishing(false); }
    };

    const closeSession = () => { setSession(null); setActionError(""); setActionNotice(""); };
    const goToQuestion = (index) => {
        if (index < 0 || index >= (session?.questions?.length || 0)) return;
        setQuestionIndex(index);
        const selected = session.questions[index];
        setAnswer(selected.answer || "");
        setActionError("");
        setActionNotice("");
    };

    const scoreValue = !historyReady || metrics.averageScore === null ? "—" : `${metrics.averageScore}%`;

    return <div className="page-container technical-question-page">
        <div className="page-header technical-page-header">
            <h1>Technical Question</h1>
            <p>Practice interview questions, review automated feedback, and track results from saved sessions.</p>
        </div>

        <section className="technical-practice-card" ref={practiceRef} aria-labelledby="technical-practice-title">
            <div className="technical-card-header">
                <span className="technical-hero-icon"><Code2 size={20}/></span>
                <div className="technical-intro-copy">
                    <span className="technical-label">TECHNICAL PRACTICE</span>
                    <h2 id="technical-practice-title">Test your technical knowledge</h2>
                    <p>Questions are generated by the configured server AI service. Evaluations are automated coaching feedback, not verified answer keys.</p>
                </div>
                {session && <span className="question-count">Question {questionIndex + 1} of {session.questions.length}</span>}
            </div>

            {!session ? <>
                <div className="technical-options">
                    <label className="technical-option"><span>Difficulty</span><select value={difficulty} onChange={(event) => { startRequestIdRef.current = null; startRequestOptionsRef.current = null; setDifficulty(event.target.value); }}><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
                    <label className="technical-option"><span>Topic</span><select value={topic} onChange={(event) => { startRequestIdRef.current = null; startRequestOptionsRef.current = null; setTopic(event.target.value); }}>{topics.map((item) => <option key={item}>{item}</option>)}</select></label>
                </div>
                <button className="start-technical-button" type="button" disabled={starting} onClick={() => beginPractice()}>{starting ? <LoaderCircle size={15} className="technical-spinner"/> : <Play size={15} fill="currentColor"/>}{starting ? "Loading questions…" : "Start Practice"}</button>
            </> : session.status === "completed" ? <div className="technical-completion"><CheckCircle2 size={21}/><div><strong>Session complete</strong><span>Your answers and available evaluations are saved in practice history.</span></div><button type="button" onClick={closeSession}>Close session <X size={14}/></button></div> : currentQuestion && <>
                <div className="technical-session-progress" role="progressbar" aria-label="Question progress" aria-valuemin="1" aria-valuemax={session.questions.length} aria-valuenow={questionIndex + 1}><span style={{ width: `${((questionIndex + 1) / session.questions.length) * 100}%` }}/></div>
                <div className="technical-question-meta"><span>{currentQuestion.topic}</span><span>{session.difficulty}</span><span>{(session.questions || []).filter((item) => item.evaluation?.evaluatedAt).length} evaluated</span></div>
                <article className="technical-active-question" aria-live="polite"><h3>{currentQuestion.prompt}</h3>
                    {currentQuestion.evaluation?.evaluatedAt ? <div className="technical-evaluation">
                        <div className="technical-evaluation-score"><strong>{currentQuestion.evaluation.score}%</strong><span>AI rubric score</span><em>{currentQuestion.evaluation.assessment.replaceAll("_", " ")}</em></div>
                        <div><h4>Feedback</h4><p>{currentQuestion.evaluation.feedback}</p><h4>Explanation</h4><p>{currentQuestion.evaluation.explanation}</p>
                            {currentQuestion.evaluation.strengths?.length > 0 && <><h4>What worked</h4><ul>{currentQuestion.evaluation.strengths.map((item, index) => <li key={`s-${index}`}>{item}</li>)}</ul></>}
                            {currentQuestion.evaluation.improvements?.length > 0 && <><h4>What to improve</h4><ul>{currentQuestion.evaluation.improvements.map((item, index) => <li key={`i-${index}`}>{item}</li>)}</ul></>}
                            <small>Generated automatically; correctness is not independently verified.</small>
                        </div>
                    </div> : <form onSubmit={submitAnswer} className="technical-answer-form">
                        <label htmlFor="technical-answer">Your answer</label>
                        <textarea id="technical-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={10000} rows={6} placeholder="Explain your reasoning. You can use examples or pseudocode." required />
                        <div className="technical-answer-meta"><span>{answer.length}/10,000 characters</span><button className="start-technical-button" type="submit" disabled={submitting || !answer.trim()}>{submitting ? <LoaderCircle size={15} className="technical-spinner"/> : <CheckCircle2 size={15} />}{submitting ? "Evaluating…" : "Submit answer"}</button></div>
                    </form>}
                </article>
                <div className="technical-session-controls"><button type="button" onClick={() => goToQuestion(questionIndex - 1)} disabled={questionIndex === 0}><ChevronLeft size={15}/>Previous</button><div><button type="button" onClick={() => goToQuestion(questionIndex + 1)} disabled={questionIndex >= session.questions.length - 1}><ChevronRight size={15}/>Next question</button><button type="button" className="finish-session-button" onClick={finishSession} disabled={finishing}>{finishing ? "Saving…" : "Finish session"}</button><button type="button" className="quiet-session-button" onClick={closeSession}>Leave open</button></div></div>
            </>}
            {actionError && <p className="technical-message error" role="alert"><AlertCircle size={15}/>{actionError}</p>}
            {actionNotice && <p className="technical-message success" role="status"><CheckCircle2 size={15}/>{actionNotice}</p>}
            {actionError.toLowerCase().includes("configured") && <p className="technical-setup-note">The AI question and evaluation service requires a server-side GEMINI_API_KEY. No example questions or scores are substituted.</p>}
        </section>

        <section className="technical-stats-grid" aria-label="Technical practice metrics">
            <MetricCard label="Questions Attempted" value={historyLoading ? "…" : historyReady ? metrics.questionsAttempted : "—"} description={historyReady ? "Answers submitted in saved sessions" : "History unavailable"} Icon={FileText} color="purple"/>
            <MetricCard label="Average AI Score" value={historyLoading ? "…" : scoreValue} description={metrics.evaluatedAnswers ? `Mean of ${metrics.evaluatedAnswers} evaluated answers` : historyReady ? "Appears after an answer is evaluated" : "History unavailable"} Icon={BarChart3} color="blue"/>
            <MetricCard label="AI-rated Correct" value={historyLoading ? "…" : !historyReady || !metrics.evaluatedAnswers ? "—" : `${metrics.aiRatedCorrectAnswers} / ${metrics.evaluatedAnswers}`} description="Automated assessment; not verified correctness" Icon={CheckCircle2} color="green"/>
        </section>

        <section className="technical-section-card">
            <div className="technical-section-header"><span className="technical-section-icon target"><Target size={17}/></span><div><h2>Topic Accuracy</h2><p>Average AI rubric score from evaluated answers only. No evaluated activity is shown as no data.</p></div></div>
            <div className="topic-list">{TECHNICAL_TOPICS.map((item) => {
                const result = metrics.topicAccuracy.find((row) => row.topic === item);
                return <div className="topic-item" key={item}><strong>{item}</strong>{historyLoading ? <span className="topic-no-data">Loading…</span> : historyError && !historyReady ? <button type="button" className="topic-practice-link" onClick={loadHistory}>Topic history unavailable · Retry</button> : result ? <div className="topic-result"><span>{result.averageScore}% avg · {result.count} evaluated</span><div className="topic-progress" role="progressbar" aria-label={`${item} average score`} aria-valuenow={result.averageScore} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${result.averageScore}%` }}/></div><small>Last practiced {formatDate(result.lastPracticedAt)}</small></div> : <button type="button" className="topic-practice-link" onClick={() => { setTopic(item); beginPractice(item); }}>No evaluated answers yet · Practice {item}</button>}</div>;
            })}</div>
        </section>

        <section className="technical-section-card technical-history-card">
            <div className="technical-section-header"><span className="technical-section-icon"><RefreshCw size={16}/></span><div><h2>Practice History</h2><p>Saved sessions belong to your account and remain available after reload.</p></div><button className="technical-refresh-button" type="button" onClick={loadHistory} disabled={historyLoading} aria-label="Refresh practice history"><RefreshCw size={15}/>{historyLoading ? "Refreshing" : "Refresh"}</button></div>
            <div className="technical-history-filters"><label>Topic <select value={historyTopic} onChange={(event) => setHistoryTopic(event.target.value)}>{topics.map((item) => <option key={item}>{item}</option>)}</select></label><label>Difficulty <select value={historyDifficulty} onChange={(event) => setHistoryDifficulty(event.target.value)}><option>All Difficulties</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label></div>
            {historyLoading ? <div className="technical-empty-state"><LoaderCircle size={20} className="technical-spinner"/><p>Loading your saved practice sessions…</p></div> : historyError ? <div className="technical-empty-state error"><AlertCircle size={20}/><p>{historyError}</p><button type="button" onClick={loadHistory}>Retry loading history</button></div> : filteredHistory.length === 0 ? <div className="technical-empty-state"><CircleHelp size={20}/><p>{history.length ? "No sessions match these filters." : "No technical practice has been recorded yet."}</p><span>{history.length ? "Choose another topic or difficulty." : "Choose a topic and start a session above. Results will appear here after you submit answers."}</span></div> : <div className="technical-history-list">{filteredHistory.map((item) => {
                const visibleQuestions = historyTopic === ALL_TOPICS ? item.questions : item.questions?.filter((question) => question.topic === historyTopic) || [];
                const itemMetrics = calculateTechnicalMetrics([{ ...item, questions: visibleQuestions }]);
                const evaluatedCount = itemMetrics.evaluatedAnswers;
                return <article className="technical-history-row" key={item._id}><div className="technical-history-primary"><strong>{item.topic} · {item.difficulty}</strong><span>{formatDate(item.createdAt)} · {item.questions?.length || 0} questions · {evaluatedCount} evaluated</span></div><div className="technical-history-outcome"><span className={`technical-session-status ${item.status}`}>{item.status === "completed" ? "Completed" : "In progress"}</span><strong>{itemMetrics.averageScore === null ? "No score" : `${itemMetrics.averageScore}% avg`}</strong></div>{item.status === "in_progress" && <button type="button" onClick={() => resumePractice(item)}>Resume</button>}</article>;
            })}</div>}
        </section>

        <section className="technical-section-card recommended-section">
            <div className="technical-section-header"><span className="technical-section-icon idea"><Lightbulb size={17}/></span><div><h2>Practice Topics</h2><p>Start a session focused on one of these technical areas.</p></div></div>
            <div className="recommended-topic-grid">{recommendations.map(({ topic: itemTopic, ...rest }) => <article className="recommended-topic" key={itemTopic}><span className={`recommendation-icon ${rest.color}`}><rest.Icon size={17}/></span><h3>{itemTopic}</h3><p>{rest.description}</p><button type="button" disabled={starting} onClick={() => { setTopic(itemTopic); beginPractice(itemTopic); }}>Practice Now <span aria-hidden="true">→</span></button></article>)}</div>
        </section>
    </div>;
}

export default TechnicalQuestion;
