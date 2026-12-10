export const MAX_JOB_DESCRIPTION_LENGTH = 50000;

export function validateJobDescriptionInput({ title = "", company = "", description = "" } = {}) {
    const errors = {};
    const safeTitle = typeof title === "string" ? title : "";
    const safeCompany = typeof company === "string" ? company : "";
    const safeDescription = typeof description === "string" ? description : "";
    if (!safeTitle.trim()) errors.title = "Enter a job title.";
    else if (safeTitle.trim().length > 200) errors.title = "Job titles must be 200 characters or fewer.";
    if (safeCompany.trim().length > 200) errors.company = "Company names must be 200 characters or fewer.";
    if (!safeDescription.trim()) errors.description = "Paste the job description before saving.";
    else if (safeDescription.length > MAX_JOB_DESCRIPTION_LENGTH) errors.description = "Job descriptions must be 50,000 characters or fewer.";
    return { valid: Object.keys(errors).length === 0, errors };
}

export function filterAndSortJobDescriptions(jobs = [], search = "", sortOrder = "newest") {
    const query = search.trim().toLocaleLowerCase();
    const filtered = (Array.isArray(jobs) ? jobs : []).filter((job) => !query || [job.title, job.company, job.description]
        .some((value) => typeof value === "string" && value.toLocaleLowerCase().includes(query)));
    return filtered.sort((a, b) => {
        if (sortOrder === "title") return (a.title || "").localeCompare(b.title || "");
        const first = new Date(a.createdAt || 0).getTime();
        const second = new Date(b.createdAt || 0).getTime();
        const left = Number.isFinite(first) ? first : 0;
        const right = Number.isFinite(second) ? second : 0;
        return sortOrder === "oldest" ? left - right : right - left;
    });
}

export function getSkillGapAnalysisUrl(jobId) {
    return `/skill-gap-analysis?jobId=${encodeURIComponent(jobId)}`;
}

export async function loadSavedJobDescriptions(apiClient) {
    const response = await apiClient.get("/api/job-descriptions");
    if (!Array.isArray(response.data?.jobDescriptions)) throw new Error("Saved roles returned an invalid response.");
    return response.data.jobDescriptions;
}

export async function persistJobDescription(apiClient, { id, title, company, description }) {
    const payload = { title: (typeof title === "string" ? title : "").trim(), company: (typeof company === "string" ? company : "").trim(), description };
    return id
        ? apiClient.put(`/api/job-descriptions/${encodeURIComponent(id)}`, payload)
        : apiClient.post("/api/job-descriptions", payload);
}

export async function removeSavedJobDescription(apiClient, id) {
    return apiClient.delete(`/api/job-descriptions/${encodeURIComponent(id)}`);
}
