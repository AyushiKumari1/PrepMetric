function readJobDescriptionInput(body = {}) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const company = typeof body.company === "string" ? body.company.trim() : "";
    const description = typeof body.description === "string" ? body.description : "";

    if (!title || !description.trim()) return { error: "Job title and description are required" };
    if (title.length > 200 || company.length > 200) return { error: "Title or company name is too long" };
    if (description.length > 50000) return { error: "Job description must be 50,000 characters or fewer" };

    // Validate content without trimming it: pasted source text and line breaks are user data.
    return { value: { title, company, description } };
}

module.exports = { readJobDescriptionInput };
