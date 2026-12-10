import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, Check, CheckCircle2, ChevronDown, FileText, Lightbulb, LoaderCircle, RefreshCw, Sparkles, Target, TriangleAlert, UploadCloud, X } from "lucide-react";
import api from "../services/api";
import "../styles/resumeAnalysis.css";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function SummaryCard({ icon: Icon, color, title, value, description }) {
    return <article className="resume-summary-card">
        <div className={`resume-summary-icon ${color}`}><Icon size={19} strokeWidth={1.9}/></div>
        <div className="resume-summary-copy"><span>{title}</span><strong>{value}</strong><p>{description}</p></div>
    </article>;
}

function ResumeAnalysis() {
    const fileInputRef = useRef(null);
    const uploadLockRef = useRef(false);
    const analysisLockRef = useRef(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const [resume, setResume] = useState(null);
    const [history, setHistory] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [dragging, setDragging] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("error");
    const [pendingChecklist, setPendingChecklist] = useState(() => new Set());

    const showMessage = (text, type = "error") => { setMessage(text); setMessageType(type); };
    const loadHistory = useCallback(async() => {
        const response = await api.get("/api/resume/history");
        setHistory(response.data.resumes || []);
    }, []);

    const openResume = useCallback(async(id, versionId = null) => {
        const response = await api.get(`/api/resume/${encodeURIComponent(id)}`, versionId ? { params: { versionId } } : undefined);
        setResume(response.data.resume);
        try {
            localStorage.setItem("resumeId", id);
            if (versionId) localStorage.setItem("resumeVersionId", versionId);
            else localStorage.removeItem("resumeVersionId");
        } catch { /* Keep the current result in memory. */ }
    }, []);

    useEffect(() => {
        let active = true;
        const load = async() => {
            try {
                const historyResponse = await api.get("/api/resume/history");
                if (!active) return;
                setHistory(historyResponse.data.resumes || []);
            } catch (error) {
                if (!active) return;
                showMessage(error.response?.data?.message || "Resume history could not be loaded.");
            }
            let id;
            let versionId;
            try { id = localStorage.getItem("resumeId"); versionId = localStorage.getItem("resumeVersionId"); } catch { return; }
            if (!id) return;
            try {
                const resumeResponse = await api.get(`/api/resume/${encodeURIComponent(id)}`, versionId ? { params: { versionId } } : undefined);
                if (active) setResume(resumeResponse.data.resume);
            } catch (error) {
                if (!active) return;
                if (error.response?.status === 404) {
                    try { localStorage.removeItem("resumeId"); } catch { /* Ignore unavailable storage. */ }
                } else showMessage(error.response?.data?.message || "The saved resume could not be loaded.");
            }
        };
        load();
        return () => { active = false; };
    }, []);

    const validateFile = (file) => {
        if (!file) return "Choose a resume file first.";
        const extension = file.name.split(".").pop()?.toLowerCase();
        if (!Object.hasOwn(ACCEPTED_TYPES, extension) || (file.type && file.type !== ACCEPTED_TYPES[extension])) return "Only valid PDF and DOCX files are supported.";
        if (file.size === 0) return "The selected file is empty.";
        if (file.size > MAX_FILE_SIZE) return "File size must not exceed 5 MB.";
        return "";
    };

    const acceptFile = (file) => {
        const error = validateFile(file);
        if (error) { setSelectedFile(null); showMessage(error); return; }
        setSelectedFile(file);
        showMessage("", "success");
    };

    const uploadResume = async() => {
        if (uploadLockRef.current) return;
        const error = validateFile(selectedFile);
        if (error) { showMessage(error); return; }
        uploadLockRef.current = true;
        const formData = new FormData();
        formData.append("resume", selectedFile);
        setUploading(true);
        setUploadProgress(0);
        showMessage("");
        try {
            const response = await api.post("/api/resume/upload", formData, {
                headers: { "Content-Type": "multipart/form-data" },
                onUploadProgress: (event) => { if (event.total) setUploadProgress(Math.round((event.loaded / event.total) * 100)); },
            });
            const uploaded = response.data.resume;
            setResume(uploaded);
            setSelectedFile(null);
            try { localStorage.setItem("resumeId", uploaded.id); localStorage.removeItem("resumeVersionId"); } catch { /* The resume remains available in this session. */ }
            showMessage(response.data.message || "Resume uploaded. Analyze it to view feedback.", "success");
            loadHistory().catch(() => {});
        } catch (uploadError) {
            showMessage(uploadError.response?.data?.message || "Resume upload failed. Please try again.");
        } finally {
            uploadLockRef.current = false;
            setUploading(false);
        }
    };

    const analyzeResume = async() => {
        if (!resume?.id || analysisLockRef.current) return;
        analysisLockRef.current = true;
        setAnalyzing(true);
        showMessage("");
        try {
            const response = await api.post(`/api/resume/${encodeURIComponent(resume.id)}/analyze`);
            setResume(response.data.resume);
            showMessage("Resume analysis completed.", "success");
            loadHistory().catch(() => {});
        } catch (analysisError) {
            showMessage(analysisError.response?.data?.message || "Resume analysis could not be completed. Please try again.");
        } finally {
            analysisLockRef.current = false;
            setAnalyzing(false);
        }
    };

    const toggleChecklist = async(item) => {
        if (!resume?.id || pendingChecklist.has(item.itemId)) return;
        setPendingChecklist((current) => new Set(current).add(item.itemId));
        try {
            const versionQuery = resume.analysisVersionId ? `?versionId=${encodeURIComponent(resume.analysisVersionId)}` : "";
            const response = await api.patch(`/api/resume/${encodeURIComponent(resume.id)}/checklist/${encodeURIComponent(item.itemId)}${versionQuery}`, { completed: !item.completed });
            setResume((current) => ({ ...current, analysis: { ...current.analysis, checklist: response.data.checklist } }));
        } catch (checklistError) {
            showMessage(checklistError.response?.data?.message || "Checklist progress could not be saved.");
        } finally {
            setPendingChecklist((current) => { const next = new Set(current); next.delete(item.itemId); return next; });
        }
    };

    const analysis = resume?.analysis || {};
    const isAnalyzed = analysis.status === "completed" && Number.isFinite(analysis.resumeScore);
    const skillCount = analysis.detectedSkills?.length ?? analysis.skills?.length ?? 0;
    const checklist = analysis.checklist || [];

    return <div className="resume-analysis-page">
        <section className="resume-intro"><h1>Resume Analysis</h1><p>Upload your resume to get evidence-based feedback and interview-readiness insights.</p></section>

        <section className={`resume-upload-card ${dragging ? "is-dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }} onDrop={(event) => { event.preventDefault(); setDragging(false); acceptFile(event.dataTransfer.files?.[0]); }}>
            <div className="upload-icon"><FileText size={25} strokeWidth={1.8}/></div>
            <h2>Upload Your Resume</h2>
            <p>Upload your latest resume to receive personalized feedback and interview-readiness insights.</p>
            <input type="file" ref={fileInputRef} accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => { acceptFile(event.target.files?.[0]); event.currentTarget.value = ""; }} hidden/>
            <div className="resume-upload-actions">
                <button type="button" className="upload-button secondary" onClick={() => fileInputRef.current?.click()} disabled={uploading || analyzing}><UploadCloud size={15}/>{selectedFile ? "Choose another" : "Choose Resume"}</button>
                {selectedFile && <button type="button" className="upload-button" onClick={uploadResume} disabled={uploading || analyzing}>{uploading ? <><LoaderCircle size={15} className="resume-spinner"/> Uploading {uploadProgress}%</> : "Upload Resume"}</button>}
            </div>
            {selectedFile && <div className="selected-file"><FileText size={15}/><span><strong>{selectedFile.name}</strong><small>{selectedFile.type === ACCEPTED_TYPES.pdf ? "PDF" : "DOCX"} · {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB</small></span><button type="button" aria-label="Remove selected resume" onClick={() => setSelectedFile(null)} disabled={uploading}><X size={16}/></button></div>}
            {uploading && <div className="upload-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={uploadProgress}><span style={{ width: `${uploadProgress}%` }}/></div>}
            {resume && <p className="uploaded-resume"><CheckCircle2 size={15}/> Current resume: <strong>{resume.fileName}</strong>{resume.analysis?.status === "completed" && ` · ${resume.analysis.resumeScore}/100`}</p>}
            {resume?.id && <button type="button" className="analyze-button" onClick={analyzeResume} disabled={analyzing || uploading}>{analyzing ? <><LoaderCircle size={16} className="resume-spinner"/> Analyzing resume…</> : <><Sparkles size={16}/>{isAnalyzed ? "Reanalyse Resume" : "Analyze Resume"}</>}</button>}
            {message && <p className={`upload-message ${messageType}`} role={messageType === "error" ? "alert" : "status"}>{message}</p>}
            <small className="upload-limit">PDF or DOCX · Maximum file size: 5 MB. Gemini feedback sends extracted resume text to Google; local rules are used if Gemini is unavailable and are labeled separately.</small>
        </section>

        {isAnalyzed ? <>
            <section className="analysis-grid" aria-label="Resume analysis summary">
                <p className={`analysis-method-banner ${analysis.analysisMethod === "gemini" ? "ai" : "local"}`} role="note">{analysis.analysisMethod === "gemini" ? "Gemini AI feedback · Evidence quotes are checked against the uploaded text." : "Local rule-based analysis · This result uses text patterns and the documented readiness rubric; it is not AI feedback."}</p>
                <SummaryCard icon={Target} color="purple" title="Resume Readiness" value={`${analysis.resumeScore}%`} description="PrepMetric assessment, not an ATS score"/>
                <SummaryCard icon={BarChart3} color="green" title="Skills Detected" value={skillCount} description="Evidence-supported mentions; proficiency not assessed"/>
                <SummaryCard icon={Lightbulb} color="amber" title="Improvements" value={analysis.recommendations?.length || analysis.areasForImprovement?.length || 0} description="Personalized actions from this resume"/>
            </section>

            <section className="resume-card score-breakdown-card">
                <details>
                    <summary><span><BarChart3 size={17}/> How your score is calculated</span><ChevronDown size={16}/></summary>
                    <p className="score-method">{analysis.scoringMethod}</p>
                    <div className="score-breakdown-grid">{(analysis.scoreBreakdown || []).map((item) => <div className="score-breakdown-row" key={item.name}><div><strong>{item.name}</strong><span>{item.feedback}</span></div><b>{item.score}/{item.maxScore}</b><div className="score-mini-track"><span style={{ width: `${item.maxScore ? (item.score / item.maxScore) * 100 : 0}%` }}/></div></div>)}</div>
                </details>
            </section>

            <section className="resume-card resume-summary-result"><h2>Resume overview</h2><p>{analysis.summary}</p></section>

            <section className="resume-results-grid">
                <article className="resume-card insight-card"><h2><Check size={17}/> Key Strengths</h2>{analysis.keyStrengths?.length ? analysis.keyStrengths.map((item, index) => <div className="feedback-item" key={`${item.title}-${index}`}><strong>{item.title}</strong><p>{item.explanation}</p><blockquote>{item.evidence}</blockquote><small>{item.section}</small></div>) : <p className="analysis-empty">No specific strengths could be supported by extracted resume evidence.</p>}</article>
                <article className="resume-card insight-card"><h2><TriangleAlert size={17}/> Areas for Improvement</h2>{analysis.areasForImprovement?.length ? analysis.areasForImprovement.map((item, index) => <div className="feedback-item" key={`${item.title}-${index}`}><div className="feedback-title"><strong>{item.title}</strong><span className={`priority ${item.priority?.toLowerCase()}`}>{item.priority}</span></div><p>{item.why}</p>{item.evidence && <blockquote>{item.evidence}</blockquote>}<p className="feedback-action"><b>Suggested action:</b> {item.action}</p><small>{item.section}</small></div>) : <p className="analysis-empty">No improvement areas were returned for this resume.</p>}</article>
            </section>

            <section className="resume-card skills-card"><div className="resume-section-heading"><div><h2>Skills Detected</h2><p>Each skill is linked to text found in the uploaded resume; mention does not imply proficiency.</p></div><span className="section-count">{skillCount} skills</span></div>{analysis.detectedSkills?.length ? <div className="detected-skills-grid">{analysis.detectedSkills.map((skill, index) => <article className="detected-skill" key={`${skill.name}-${index}`}><div><strong>{skill.name}</strong><span>{skill.category}</span></div><p>“{skill.evidence}”</p><small>{skill.section} · Mentioned in resume — proficiency not assessed.</small></article>)}</div> : <p className="analysis-empty">No skills could be confidently extracted from the resume.</p>}</section>

            <section className="resume-card section-analysis-card"><div className="resume-section-heading"><div><h2>Resume Section Analysis</h2><p>Detected sections and suggestions based on the extracted document.</p></div></div><div className="section-analysis-list">{(analysis.sectionAnalysis || []).filter((item) => item.detected || item.suggestions?.length || item.missingInformation?.length).map((item) => <details key={item.section}><summary><span className={item.detected ? "detected-dot" : "missing-dot"}/><strong>{item.section}</strong><span>{item.detected ? "Detected" : "Not detected"}</span><ChevronDown size={15}/></summary><p>{item.assessment}</p>{item.strengths?.length > 0 && <div><b>What works</b><ul>{item.strengths.map((entry, index) => <li key={index}>{entry}</li>)}</ul></div>}{item.missingInformation?.length > 0 && <div><b>Consider adding</b><ul>{item.missingInformation.map((entry, index) => <li key={index}>{entry}</li>)}</ul></div>}{item.suggestions?.length > 0 && <div><b>Suggestions</b><ul>{item.suggestions.map((entry, index) => <li key={index}>{entry}</li>)}</ul></div>}</details>)}</div></section>

            <section className="resume-card recommendations-card"><h2>Your Personalized Recommendations</h2><p>Suggestions are generated from the content of {resume.fileName}.</p>{analysis.recommendations?.length ? analysis.recommendations.map((item, index) => <article className="recommendation-item" key={`${item.title}-${index}`}><div className="recommendation-number">{index + 1}</div><div><div className="feedback-title"><strong>{item.title}</strong><span className={`priority ${item.priority?.toLowerCase()}`}>{item.priority}</span></div><p>{item.why}</p>{item.evidence && <blockquote>{item.evidence}</blockquote>}<span><b>Action:</b> {item.action}{item.example ? ` Example: ${item.example}` : ""}</span><small>{item.section}</small></div></article>) : <p className="analysis-empty">No additional recommendations were returned.</p>}</section>

            <section className="resume-card checklist-card"><div className="resume-section-heading"><div><h2>Your Resume Improvement Checklist</h2><p>Mark an action complete when you have made the change. Your progress is saved with this resume.</p></div><span className="section-count">{checklist.filter((item) => item.completed).length}/{checklist.length} complete</span></div>{checklist.length ? checklist.map((item) => <label className={`checklist-item ${item.completed ? "completed" : ""}`} key={item.itemId}><input type="checkbox" checked={Boolean(item.completed)} disabled={pendingChecklist.has(item.itemId)} onChange={() => toggleChecklist(item)}/><span className="checklist-check">{pendingChecklist.has(item.itemId) ? <LoaderCircle size={15} className="resume-spinner"/> : item.completed ? <Check size={15}/> : null}</span><span className="checklist-copy"><strong>{item.title}</strong><small>{item.explanation} · {item.section}</small></span><span className={`priority ${item.priority?.toLowerCase()}`}>{item.priority}</span></label>) : <p className="analysis-empty">No personalized checklist items were returned.</p>}</section>
        </> : <section className="resume-card resume-pending"><div className="upload-icon"><Sparkles size={22}/></div><h2>{resume ? "Your resume is ready to analyze" : "Your analysis will appear here"}</h2><p>{resume ? "The file is uploaded and its text was extracted. Select Analyze Resume to request evidence-based feedback." : "Upload a PDF or DOCX resume. Results are shown only after the server extracts and analyzes its actual content."}</p></section>}

        {history.length > 0 && <section className="resume-card history-card"><div className="resume-section-heading"><div><h2>Previous Resume Analyses</h2><p>Your recent uploads and analysis versions.</p></div><RefreshCw size={17}/></div><div className="history-list">{history.map((item) => { const isCurrent = resume?.id === item.id && (resume.analysisVersionId || null) === (item.versionId || null); return <article className={`history-row ${isCurrent ? "current" : ""}`} key={`${item.id}-${item.versionId || "current"}`}><FileText size={17}/><div><strong>{item.fileName}</strong><small>{new Date(item.analyzedAt || item.createdAt).toLocaleDateString()} · {item.status === "completed" ? "Analysis complete" : item.status === "failed" ? "Analysis failed" : "Uploaded"}</small></div><b>{Number.isFinite(item.resumeScore) ? `${item.resumeScore}%` : "—"}</b><button type="button" className="text-button" onClick={() => openResume(item.id, item.versionId).catch((error) => showMessage(error.response?.data?.message || "This resume could not be opened."))}>{isCurrent ? "Viewing" : "View"}</button></article>; })}</div></section>}
    </div>;
}

export default ResumeAnalysis;
