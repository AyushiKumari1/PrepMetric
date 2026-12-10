import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowUpRight,
    BriefcaseBusiness,
    Building2,
    ChevronDown,
    Edit3,
    FileText,
    LoaderCircle,
    Search,
    Save,
    Trash2,
    X,
} from "lucide-react";
import api from "../services/api";
import { filterAndSortJobDescriptions, getSkillGapAnalysisUrl, loadSavedJobDescriptions, MAX_JOB_DESCRIPTION_LENGTH, persistJobDescription, removeSavedJobDescription, validateJobDescriptionInput } from "../utils/jobDescriptions.js";
import "../styles/jobDescription.css";

function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function JobDescription() {
    const [title, setTitle] = useState("");
    const [company, setCompany] = useState("");
    const [description, setDescription] = useState("");
    const [jobDescriptions, setJobDescriptions] = useState([]);
    const [search, setSearch] = useState("");
    const [sortOrder, setSortOrder] = useState("newest");
    const [editingId, setEditingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [listMessage, setListMessage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const submitLockRef = useRef(false);
    const deleteLockRef = useRef(false);

    const loadJobDescriptions = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            setJobDescriptions(await loadSavedJobDescriptions(api));
        } catch (error) {
            setLoadError(error.response?.data?.message || "Saved roles could not be loaded. Check your connection and retry.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        Promise.resolve().then(loadJobDescriptions);
    }, [loadJobDescriptions]);

    const filteredJobs = useMemo(() => {
        return filterAndSortJobDescriptions(jobDescriptions, search, sortOrder);
    }, [jobDescriptions, search, sortOrder]);

    const clearForm = () => {
        setTitle("");
        setCompany("");
        setDescription("");
        setEditingId(null);
        setMessage(null);
        setFieldErrors({});
    };

    const clearFieldError = (field) => {
        setFieldErrors((current) => {
            if (!current[field]) return current;
            const next = { ...current };
            delete next[field];
            return next;
        });
        setMessage((current) => current?.type === "error" ? null : current);
    };

    const handleEdit = (job) => {
        setTitle(job.title || "");
        setCompany(job.company || "");
        setDescription(job.description || "");
        setEditingId(job._id);
        setMessage(null);
        setFieldErrors({});
        document.getElementById("job-title")?.focus();
    };

    const handleSave = async (event) => {
        event.preventDefault();
        if (submitLockRef.current) return;

        const validation = validateJobDescriptionInput({ title, company, description });
        setFieldErrors(validation.errors);
        if (!validation.valid) {
            const firstInvalidField = Object.keys(validation.errors)[0];
            setMessage({ type: "error", text: validation.errors[firstInvalidField] });
            document.getElementById(firstInvalidField === "company" ? "company-name" : firstInvalidField === "description" ? "job-description" : "job-title")?.focus();
            return;
        }

        submitLockRef.current = true;
        setSaving(true);
        setMessage(null);
        const wasEditing = Boolean(editingId);
        try {
            const response = await persistJobDescription(api, { id: editingId, title, company, description });

            if (response.data.jobDescription) {
                setJobDescriptions((current) => editingId
                    ? current.map((job) => job._id === editingId ? response.data.jobDescription : job)
                    : [response.data.jobDescription, ...current]);
                setLoadError("");
            } else {
                await loadJobDescriptions();
            }
            setMessage({ type: "success", text: response.data.message || (wasEditing ? "Job description updated." : "Job description saved.") });
            setTitle("");
            setCompany("");
            setDescription("");
            setEditingId(null);
        } catch (error) {
            setMessage({
                type: "error",
                text: error.response?.data?.message || "The job description could not be saved. Check your connection and try again.",
            });
        } finally {
            setSaving(false);
            submitLockRef.current = false;
        }
    };

    const handleDelete = async (jobId) => {
        if (deleteLockRef.current) return;
        deleteLockRef.current = true;
        setDeletingId(jobId);
        setListMessage(null);
        try {
            const response = await removeSavedJobDescription(api, jobId);
            setJobDescriptions((current) => current.filter((job) => job._id !== jobId));
            if (editingId === jobId) clearForm();
            setConfirmDeleteId(null);
            setListMessage({ type: "success", text: response.data.message || "Saved role deleted." });
        } catch (error) {
            setListMessage({
                type: "error",
                text: error.response?.data?.message || "The saved role could not be deleted. Please try again.",
            });
        } finally {
            deleteLockRef.current = false;
            setDeletingId(null);
        }
    };

    return (
        <div className="page-container job-description-page">
            <header className="job-page-heading">
                <div>
                    <span className="job-eyebrow">ROLE TARGETING</span>
                    <h1>Job Description</h1>
                    <p>Save the roles you’re targeting. PrepMetric uses them in your Skill Gap Analysis.</p>
                </div>
                <Link className="job-gap-link" to="/skill-gap-analysis">
                    Go to Skill Gap Analysis <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
            </header>

            <div className="job-workspace-grid">
                <section className="job-description-card" aria-labelledby="job-form-title">
                    <div className="job-section-heading">
                        <span className="job-form-icon"><FileText size={19} aria-hidden="true" /></span>
                        <div>
                            <h2 id="job-form-title">{editingId ? "Edit target role" : "Add a target role"}</h2>
                            <p>{editingId ? "Update the saved role details and requirements." : "Paste the job requirements so you can compare them with your resume."}</p>
                        </div>
                    </div>

                    <form onSubmit={handleSave} noValidate>
                        <div className="job-fields-row">
                            <div className="job-field">
                                <label htmlFor="job-title">Job title <span>Required</span></label>
                                <input
                                    id="job-title"
                                    type="text"
                                    className="job-description-input"
                                    placeholder="e.g. Junior Software Developer"
                                    value={title}
                                    onChange={(event) => { setTitle(event.target.value); clearFieldError("title"); }}
                                    maxLength={200}
                                    autoComplete="organization-title"
                                    required
                                    aria-invalid={Boolean(fieldErrors.title)}
                                    aria-describedby={fieldErrors.title ? "job-title-error" : undefined}
                                />
                                {fieldErrors.title && <span className="job-field-error" id="job-title-error">{fieldErrors.title}</span>}
                            </div>
                            <div className="job-field">
                                <label htmlFor="company-name">Company <span>Optional</span></label>
                                <div className="job-input-with-icon">
                                    <Building2 size={16} aria-hidden="true" />
                                    <input
                                        id="company-name"
                                        type="text"
                                        className="job-description-input"
                                        placeholder="Company name"
                                        value={company}
                                        onChange={(event) => { setCompany(event.target.value); clearFieldError("company"); }}
                                        maxLength={200}
                                        autoComplete="organization"
                                        aria-invalid={Boolean(fieldErrors.company)}
                                        aria-describedby={fieldErrors.company ? "company-name-error" : undefined}
                                    />
                                </div>
                                {fieldErrors.company && <span className="job-field-error" id="company-name-error">{fieldErrors.company}</span>}
                            </div>
                        </div>

                        <div className="job-field description-field">
                            <div className="job-label-row">
                                <label htmlFor="job-description">Job description <span>Required</span></label>
                                <span className="job-description-count" aria-live="polite">{description.length.toLocaleString()} / {MAX_JOB_DESCRIPTION_LENGTH.toLocaleString()}</span>
                            </div>
                            <textarea
                                id="job-description"
                                className="job-description-input"
                                placeholder="Paste responsibilities, required skills, qualifications, and experience here…"
                                value={description}
                                onChange={(event) => { setDescription(event.target.value); clearFieldError("description"); }}
                                maxLength={MAX_JOB_DESCRIPTION_LENGTH}
                                required
                                aria-invalid={Boolean(fieldErrors.description)}
                                aria-describedby={`job-description-hint${fieldErrors.description ? " job-description-error" : ""}`}
                            />
                            <p className="job-field-hint" id="job-description-hint">Paste directly from the listing; saved text and line breaks are preserved.</p>
                            {fieldErrors.description && <span className="job-field-error" id="job-description-error">{fieldErrors.description}</span>}
                        </div>

                        <div className="job-form-footer">
                            <span className="job-required-note">Title and description are required.</span>
                            <div className="job-form-actions">
                                {editingId && <button type="button" className="job-clear-button" onClick={clearForm} disabled={saving}><X size={15} aria-hidden="true" /> Cancel edit</button>}
                                {!editingId && (title || company || description) && <button type="button" className="job-clear-button" onClick={clearForm} disabled={saving}><X size={15} aria-hidden="true" /> Clear</button>}
                                <button type="submit" className="analyze-job-button" disabled={saving}>
                                    {saving ? <><LoaderCircle className="job-spinner" size={16} aria-hidden="true" /> {editingId ? "Updating role…" : "Saving role…"}</> : <><Save size={16} aria-hidden="true" /> {editingId ? "Save Changes" : "Save Job Description"}</>}
                                </button>
                            </div>
                        </div>
                        {message && <p className={`job-form-message ${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}
                    </form>
                </section>

                <section className="job-saved-card" aria-labelledby="saved-jobs-title">
                    <div className="saved-jobs-heading">
                        <span className="job-form-icon saved-icon"><BriefcaseBusiness size={18} aria-hidden="true" /></span>
                        <div className="saved-jobs-heading-copy">
                            <h2 id="saved-jobs-title">Saved job descriptions</h2>
                            <p>Your saved roles are available in Skill Gap Analysis.</p>
                        </div>
                        {!loading && !loadError && <span className="saved-jobs-count" aria-label={`${jobDescriptions.length} saved roles`}>{jobDescriptions.length}</span>}
                    </div>

                    <label className="job-search" htmlFor="saved-job-search">
                        <Search size={16} aria-hidden="true" />
                        <input id="saved-job-search" type="search" placeholder="Search title, company, or description" value={search} onChange={(event) => setSearch(event.target.value)} />
                    </label>

                    {!loading && !loadError && <div className="job-list-toolbar">
                        <span aria-live="polite">{filteredJobs.length} shown · {jobDescriptions.length} total</span>
                        <label htmlFor="saved-job-sort">Sort
                            <select id="saved-job-sort" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                                <option value="newest">Newest first</option>
                                <option value="oldest">Oldest first</option>
                                <option value="title">Title A–Z</option>
                            </select>
                        </label>
                    </div>}

                    {listMessage && <p className={`job-form-message ${listMessage.type}`} role={listMessage.type === "error" ? "alert" : "status"}>{listMessage.text}</p>}

                    {loading && <div className="job-list-status" role="status"><LoaderCircle className="job-spinner" size={18} aria-hidden="true" /> Loading saved roles…</div>}

                    {!loading && loadError && (
                        <div className="job-list-state error" role="alert">
                            <strong>Couldn’t load saved roles</strong>
                            <p>{loadError}</p>
                            <button type="button" className="job-retry-button" onClick={loadJobDescriptions}>Try again</button>
                        </div>
                    )}

                    {!loading && !loadError && jobDescriptions.length === 0 && (
                        <div className="job-list-state">
                            <span className="job-empty-icon"><FileText size={20} aria-hidden="true" /></span>
                            <strong>No saved roles yet</strong>
                            <p>Save a job description here to use it in your skill comparison.</p>
                        </div>
                    )}

                    {!loading && !loadError && jobDescriptions.length > 0 && filteredJobs.length === 0 && (
                        <div className="job-list-state"><strong>No matches found</strong><p>Try another title, company, or keyword.</p></div>
                    )}

                    {!loading && !loadError && filteredJobs.length > 0 && (
                        <div className="saved-job-list">
                            {filteredJobs.map((job) => {
                                const fullDescription = typeof job.description === "string" ? job.description : "";
                                const skills = Array.isArray(job.requiredSkills) ? job.requiredSkills.filter((skill) => typeof skill === "string" && skill.trim()) : [];
                                return (
                                    <details className="saved-job-item" key={job._id}>
                                        <summary>
                                            <span className="saved-job-mark"><BriefcaseBusiness size={16} aria-hidden="true" /></span>
                                            <span className="saved-job-main">
                                                <strong>{job.title || "Untitled role"}</strong>
                                                <span className="saved-job-company">{job.company || "Company not specified"}</span>
                                            </span>
                                            <span className="saved-job-date">{formatDate(job.createdAt)}</span>
                                            <ChevronDown className="saved-job-chevron" size={17} aria-hidden="true" />
                                        </summary>
                                        <div className="saved-job-detail">
                                            <p>{fullDescription || "No description was saved for this role."}</p>
                                            {skills.length > 0 && <div className="saved-job-skills" aria-label="Skills detected in this job description">{skills.slice(0, 6).map((skill) => <span key={skill}>{skill}</span>)}{skills.length > 6 && <span>+{skills.length - 6}</span>}</div>}
                                            <Link to={getSkillGapAnalysisUrl(job._id)}>Use this role in Skill Gap Analysis <ArrowUpRight size={14} aria-hidden="true" /></Link>
                                            <div className="saved-job-actions">
                                                <button type="button" onClick={() => handleEdit(job)}><Edit3 size={14} aria-hidden="true"/>Edit role</button>
                                                {confirmDeleteId === job._id ? <div className="saved-job-delete-confirm" role="group" aria-label={`Confirm deleting ${job.title || "saved role"}`}>
                                                    <span>Delete this role?</span>
                                                    <button type="button" className="confirm-delete" disabled={deletingId === job._id} onClick={() => handleDelete(job._id)}>{deletingId === job._id ? "Deleting…" : "Delete"}</button>
                                                    <button type="button" disabled={deletingId === job._id} onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                                                </div> : <button type="button" className="delete-role-button" onClick={() => setConfirmDeleteId(job._id)}><Trash2 size={14} aria-hidden="true"/>Delete</button>}
                                            </div>
                                        </div>
                                    </details>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

export default JobDescription;
