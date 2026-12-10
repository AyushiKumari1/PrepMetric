import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp, Bot, Check, ChevronDown, LoaderCircle, MessageCircle, RotateCcw, Sparkles, X } from "lucide-react";
import api from "../services/api";
import "../styles/chatAssistant.css";

const pageTitles = {
    "/dashboard": "Dashboard",
    "/resume-analysis": "Resume Analysis",
    "/job-description": "Job Description",
    "/skill-gap-analysis": "Skill Gap Analysis",
    "/preparation-plan": "Preparation Plan",
    "/company-preparation": "Company Preparation",
    "/technical-question": "Technical Question",
    "/mock-interviews": "Mock Interviews",
    "/behavioral-question": "Behavioral Question",
    "/performance": "Performance",
    "/readiness-report": "Readiness Report",
};

const suggestions = ["Help me make a weekly study plan", "Explain a technical concept simply", "How can I improve my interview answers?"];

const boundedConversation = (conversation) => {
    const recent = conversation.slice(-8);
    let total = recent.reduce((sum, message) => sum + message.content.length, 0);
    while (recent.length > 1 && total > 8000) total -= recent.shift().content.length;
    return recent;
};

export default function ChatAssistant() {
    const location = useLocation();
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const conversationRef = useRef(null);
    const inputRef = useRef(null);
    const page = pageTitles[location.pathname] || "PrepMetric";

    useEffect(() => {
        const node = conversationRef.current;
        if (node) node.scrollTop = node.scrollHeight;
    }, [messages, loading, open]);

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    const askAssistant = async(conversation) => {
        setLoading(true);
        setError("");
        try {
            const response = await api.post("/api/assistant/chat", { page, messages: boundedConversation(conversation) });
            const reply = response.data?.reply;
            if (typeof reply !== "string" || !reply.trim()) throw new Error("The assistant returned an empty response. Please try again.");
            setMessages((current) => [...current, { role: "assistant", content: reply.trim() }]);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "We couldn’t reach the assistant. Check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    const send = (value = input) => {
        const content = value.trim();
        if (!content || loading || content.length > 2000) return;
        const next = [...messages, { role: "user", content }];
        setMessages(next);
        setInput("");
        askAssistant(next);
    };

    const startNewChat = () => {
        if (loading) return;
        setMessages([]);
        setInput("");
        setError("");
        inputRef.current?.focus();
    };

    return <div className="assistant-widget">
        {open && <section className="assistant-panel" role="dialog" aria-label="PrepMetric AI assistant" aria-modal="false">
            <header className="assistant-header"><span className="assistant-brand-icon"><Sparkles size={17}/></span><div className="assistant-heading-copy"><strong>PrepMetric Assistant</strong><span>Career prep, one step at a time</span></div><button type="button" className="assistant-header-action" onClick={startNewChat} disabled={loading} aria-label="Start a new chat" title="New chat"><RotateCcw size={15}/></button><button type="button" className="assistant-header-action" onClick={() => setOpen(false)} aria-label="Close assistant"><X size={17}/></button></header>
            <div className="assistant-context"><span className="assistant-context-dot"/>Page context <strong>{page}</strong></div>
            <div className="assistant-conversation" ref={conversationRef} role="log" aria-live="polite" aria-relevant="additions text">
                {!messages.length ? <div className="assistant-welcome"><span className="assistant-welcome-icon"><Bot size={21}/></span><h2>What are you working on?</h2><p>Ask for study guidance, technical explanations, or interview practice tips.</p><div className="assistant-suggestions">{suggestions.map((suggestion) => <button type="button" key={suggestion} onClick={() => send(suggestion)} disabled={loading}>{suggestion}<ArrowUp size={13}/></button>)}</div></div> : messages.map((message, index) => <article className={`assistant-message ${message.role}`} key={`${message.role}-${index}`}><span className="assistant-message-avatar">{message.role === "assistant" ? <Sparkles size={13}/> : <span>Y</span>}</span><div className="assistant-message-body"><span className="assistant-message-label">{message.role === "assistant" ? "PREPMETRIC ASSISTANT" : "YOU"}</span><p>{message.content}</p></div></article>)}
                {loading && <div className="assistant-thinking" role="status"><LoaderCircle size={15}/><span>Thinking through your question…</span></div>}
            </div>
                {error && <div className="assistant-error" role="alert"><span>{error}</span><button type="button" onClick={() => askAssistant(boundedConversation(messages))} disabled={loading || !messages.length}>Retry</button></div>}
            <form className="assistant-compose" onSubmit={(event) => { event.preventDefault(); send(); }}>
                <textarea ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder="Ask PrepMetric anything…" aria-label="Message PrepMetric Assistant" rows={2} maxLength={2000} disabled={loading}/>
                <div className="assistant-compose-footer"><span>{input.length}/2000 · Enter to send</span><button type="submit" aria-label="Send message" disabled={loading || !input.trim()}><ArrowUp size={17}/></button></div>
            </form>
            <p className="assistant-privacy-note"><Check size={12}/> Chat stays in this tab; messages are sent to the configured AI provider and are not saved by PrepMetric.</p>
        </section>}
        <button type="button" className={`assistant-launcher${open ? " is-open" : ""}`} onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-label={open ? "Minimize PrepMetric Assistant" : "Open PrepMetric Assistant"}>
            {open ? <><ChevronDown size={17}/><span>Assistant</span></> : <><MessageCircle size={19}/><span>Ask PrepMetric</span></>}
        </button>
    </div>;
}
