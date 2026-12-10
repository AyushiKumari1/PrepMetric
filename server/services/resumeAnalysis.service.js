const crypto = require("crypto");
const { analyzeResumeContent } = require("./gemini.service");

const sectionPatterns = [
    ["Professional Summary", /^(professional\s+summary|summary|profile|career\s+objective|objective)\b/i],
    ["Technical Skills", /^(technical\s+skills|skills|technologies|technical\s+expertise)\b/i],
    ["Education", /^(education|academic\s+background|academic\s+qualification)\b/i],
    ["Work Experience", /^(work\s+experience|professional\s+experience|experience|employment\s+history)\b/i],
    ["Internships", /^(internships?|internship\s+experience)\b/i],
    ["Projects", /^(projects|academic\s+projects|personal\s+projects)\b/i],
    ["Certifications", /^(certifications?|licenses?)\b/i],
    ["Achievements", /^(achievements?|awards|honors)\b/i],
];

const detectResumeSections = (text) => {
    const headings = new Set();
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    for (const line of lines) {
        const heading = line.replace(/[:|•\-]+$/, "").trim();
        for (const [name, pattern] of sectionPatterns) {
            if (pattern.test(heading)) headings.add(name);
        }
    }
    return [...headings];
};

const sectionHasContent = (text, section) => {
    const pattern = sectionPatterns.find(([name]) => name === section)?.[1];
    if (!pattern) return false;
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const startIndex = lines.findIndex((line) => pattern.test(line.replace(/[:|•\-]+$/, "").trim()));
    if (startIndex < 0) return false;
    const headingLine = lines[startIndex];
    const inlineContent = headingLine.replace(pattern, "").replace(/^\s*[:|•\-]+\s*/, "").trim();
    if (inlineContent.length >= 12) return true;
    for (let index = startIndex + 1; index < lines.length; index++) {
        if (sectionPatterns.some(([, nextPattern]) => nextPattern.test(lines[index].replace(/[:|•\-]+$/, "").trim()))) break;
        if (lines[index].length >= 12) return true;
    }
    return false;
};

const scoreResume = (text, sections) => {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const bulletCount = lines.filter((line) => /^(?:[-*•▪◦]|\d+[.)])\s+/.test(line)).length;
    const avgLineLength = lines.length ? lines.reduce((total, line) => total + line.length, 0) / lines.length : 0;
    const coreSections = ["Professional Summary", "Technical Skills", "Education", "Work Experience", "Projects"];
    const completeSections = coreSections.filter((section) => sections.includes(section) && sectionHasContent(text, section)).length;
    const achievementLines = lines.filter((line) => /\b\d+(?:\.\d+)?\s*(?:%|x|\+|k|m|users|customers|ms|seconds|minutes|hours|days)?\b/i.test(line));
    const actionLines = lines.filter((line) => /\b(built|developed|designed|implemented|improved|created|led|delivered|reduced|increased|automated|launched|optimized)\b/i.test(line));
    const formatting = Math.min(20,
        (sections.length >= 4 ? 8 : sections.length >= 2 ? 5 : 2) +
        (bulletCount >= 4 ? 6 : bulletCount > 0 ? 3 : 0) +
        (avgLineLength <= 140 ? 6 : avgLineLength <= 220 ? 3 : 0));
    const skillTerms = ["javascript", "typescript", "python", "java", "c++", "c#", "react", "angular", "vue", "node.js", "express", "django", "flask", "spring", "html", "css", "tailwind", "sql", "mongodb", "postgresql", "mysql", "redis", "git", "docker", "kubernetes", "aws", "azure", "gcp", "linux", "rest api", "graphql", "next.js", "vite", "webpack", "pandas", "numpy", "tensorflow", "pytorch", "scikit-learn", "machine learning", "data structures", "algorithms", "figma", "jest", "cypress"];
    const mentionedSkillTerms = skillTerms.filter((term) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i").test(text));
    const skillsScore = sections.includes("Technical Skills") ? Math.min(15, 5 + Math.min(10, mentionedSkillTerms.length)) : Math.min(10, mentionedSkillTerms.length);
    const experienceProjects = (sectionHasContent(text, "Work Experience") ? 10 : 0) +
        (sectionHasContent(text, "Projects") ? 10 : 0) + (sectionHasContent(text, "Internships") ? 5 : 0);
    const achievements = (achievementLines.length >= 3 ? 5 : achievementLines.length > 0 ? 3 : 0) +
        (actionLines.length >= 3 ? 5 : actionLines.length > 0 ? 3 : 0) +
        (achievementLines.some((line) => /\b(built|developed|improved|reduced|increased|delivered|launched)\b/i.test(line)) ? 5 : 0);
    const scoreBreakdown = [
        { name: "Formatting and readability", score: formatting, maxScore: 20, feedback: formatting >= 15 ? "The extracted document has a clear structure and readable line lengths." : "Review heading consistency, bullet use, and line length for easier scanning." },
        { name: "Section completeness", score: completeSections * 5, maxScore: 25, feedback: completeSections === 5 ? "All five core sections contain readable text." : `${completeSections} of 5 core sections contain readable text; review ${coreSections.filter((section) => !sections.includes(section) || !sectionHasContent(text, section)).join(", ")}.` },
        { name: "Technical skills", score: skillsScore, maxScore: 15, feedback: mentionedSkillTerms.length ? `${mentionedSkillTerms.length} known technology terms appear in the resume; this does not assess proficiency.` : "No known technology terms were detected by the rubric." },
        { name: "Experience and projects", score: experienceProjects, maxScore: 25, feedback: "Points reflect detected work experience, project, and internship sections." },
        { name: "Achievements and outcomes", score: achievements, maxScore: 15, feedback: `${achievementLines.length} lines contain measurable values and ${actionLines.length} lines use outcome-oriented action verbs.` },
    ];
    const resumeScore = scoreBreakdown.reduce((total, item) => total + item.score, 0);
    return { resumeScore, scoreBreakdown, scoringMethod: "PrepMetric resume-readiness rubric (100 points): formatting 20, core sections 25, evidence-supported skills 15, experience/projects/internships 25, achievements 15. It is not an ATS score or hiring prediction." };
};

const cleanText = (value, limit = 500) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const normalize = (value) => (typeof value === "string" ? value : "").toLowerCase().replace(/\s+/g, " ").trim();
const hasEvidence = (quote, resumeText) => Boolean(quote) && normalize(resumeText).includes(normalize(quote));
const priority = (value) => ["high", "medium", "low"].includes(cleanText(value, 12).toLowerCase()) ? cleanText(value, 12).toLowerCase() : "medium";
const listOfText = (value) => Array.isArray(value) ? value.map((item) => cleanText(item, 300)).filter(Boolean).slice(0, 6) : [];

const categoryForSkill = (skill) => {
    if (["JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "Go", "Ruby", "PHP", "Swift", "Kotlin", "Rust"].includes(skill)) return "Programming Languages";
    if (["React", "Angular", "Vue", "HTML", "CSS", "Tailwind", "Next.js"].includes(skill)) return "Frontend Development";
    if (["Node.js", "Express", "Django", "Flask", "Spring", "GraphQL", "REST API"].includes(skill)) return "Backend Development";
    if (["SQL", "MongoDB", "PostgreSQL", "MySQL", "Redis"].includes(skill)) return "Databases";
    if (["Git", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Linux", "Jest", "Cypress", "Figma"].includes(skill)) return "Tools and Platforms";
    if (["Data Structures", "Algorithms", "Machine Learning"].includes(skill)) return "Computer Science Fundamentals";
    return "Other Technologies";
};

const buildLocalResumeAnalysis = (resumeText, sections = detectResumeSections(resumeText)) => {
    const normalized = resumeText.toLowerCase();
    const skillTerms = ["JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "Go", "Ruby", "PHP", "Swift", "Kotlin", "Rust", "React", "Angular", "Vue", "Node.js", "Express", "Django", "Flask", "Spring", "HTML", "CSS", "Tailwind", "SQL", "MongoDB", "PostgreSQL", "MySQL", "Redis", "Git", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Linux", "REST API", "GraphQL", "Next.js", "Machine Learning", "Data Structures", "Algorithms", "Jest", "Cypress", "Figma"];
    const detectedSkills = skillTerms.flatMap((name) => {
        const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const match = resumeText.match(new RegExp(`(^|[^a-z0-9])${escapedName}([^a-z0-9]|$)`, "i"));
        return match ? [{ name, category: categoryForSkill(name), evidence: match[0].trim(), section: sections.includes("Technical Skills") ? "Technical Skills" : "Resume" }] : [];
    });
    const score = scoreResume(resumeText, sections);
    const sectionNames = ["Professional Summary", "Technical Skills", "Education", "Work Experience", "Internships", "Projects", "Certifications", "Achievements"];
    const sectionAnalysis = sectionNames.map((section) => {
        const detected = sections.includes(section);
        return { section, detected, assessment: detected ? "This heading was detected in the extracted resume text. Local analysis does not assess writing quality." : "No matching section heading was detected in the extracted resume text.", strengths: [], missingInformation: [], suggestions: detected ? [] : [`Consider adding a ${section.toLowerCase()} section if it is relevant to your experience.`] };
    });
    const recommendations = sectionAnalysis.filter((section) => !section.detected && ["Professional Summary", "Technical Skills", "Education", "Work Experience", "Projects"].includes(section.section)).map((section) => ({ title: `Review ${section.section}`, why: "The local text scan did not detect this standard resume section.", evidence: "", action: `Add a ${section.section.toLowerCase()} section if relevant.`, example: "", priority: "medium", section: section.section }));
    return {
        status: "completed",
        analysisMethod: "local_rules",
        summary: `Local text scan detected ${detectedSkills.length} known technology terms and ${sections.length} standard resume section headings. It does not evaluate writing quality or verify proficiency.`,
        ...score,
        detectedSkills,
        keyStrengths: [],
        areasForImprovement: [],
        recommendations,
        sectionAnalysis,
        checklist: recommendations.map((item) => ({ itemId: crypto.randomUUID(), title: item.title, explanation: item.action, section: item.section, priority: item.priority, completed: false })),
        skills: detectedSkills.map((skill) => skill.name),
        education: sections.includes("Education") ? ["Education section detected"] : [],
        experience: sections.includes("Work Experience") || sections.includes("Internships") ? ["Experience section detected"] : [],
        projects: sections.includes("Projects") ? ["Projects section detected"] : [],
    };
};

const buildResumeAnalysis = async(resumeText) => {
    if (resumeText.length > 60000) {
        const error = new Error("This document contains too much text for one analysis. Upload a shorter resume file.");
        error.code = "RESUME_TEXT_TOO_LONG";
        throw error;
    }
    const sections = detectResumeSections(resumeText);
    let aiResult;
    try {
        aiResult = await analyzeResumeContent(resumeText, sections);
    } catch (error) {
        if (process.env.RESUME_LOCAL_FALLBACK !== "true") throw error;
        const localResult = buildLocalResumeAnalysis(resumeText, sections);
        localResult.fallbackReason = error.code === "AI_NOT_CONFIGURED" ? "provider_not_configured" : "provider_unavailable";
        return localResult;
    }
    const skills = aiResult.detectedSkills.map((item) => {
        if (!item || typeof item !== "object") return null;
        const evidence = cleanText(item.evidence, 500);
        if (!cleanText(item.name, 100) || !hasEvidence(evidence, resumeText)) return null;
        const categories = ["Programming Languages", "Frontend Development", "Backend Development", "Databases", "Tools and Platforms", "Computer Science Fundamentals", "Other Technologies"];
        return { name: cleanText(item.name, 100), category: categories.includes(item.category) ? item.category : "Other Technologies", evidence, section: cleanText(item.section, 80) || "Resume" };
    }).filter(Boolean).slice(0, 40);

    const strengths = aiResult.keyStrengths.map((item) => {
        if (!item || typeof item !== "object") return null;
        const evidence = cleanText(item.evidence, 500);
        if (!cleanText(item.title, 140) || !hasEvidence(evidence, resumeText)) return null;
        return { title: cleanText(item.title, 140), explanation: cleanText(item.explanation, 500), evidence, section: cleanText(item.section, 80) || "Resume" };
    }).filter(Boolean).slice(0, 8);

    const improvements = aiResult.areasForImprovement.map((item) => {
        if (!item || typeof item !== "object") return null;
        const evidence = cleanText(item.evidence, 500);
        if (!cleanText(item.title, 140) || (evidence && !hasEvidence(evidence, resumeText))) return null;
        return { title: cleanText(item.title, 140), why: cleanText(item.why, 400), evidence, action: cleanText(item.action, 500), priority: priority(item.priority), section: cleanText(item.section, 80) || "Resume" };
    }).filter(Boolean).slice(0, 10);

    const recommendations = aiResult.recommendations.map((item) => {
        if (!item || typeof item !== "object") return null;
        const evidence = cleanText(item.evidence, 500);
        if (!cleanText(item.title, 140) || (evidence && !hasEvidence(evidence, resumeText))) return null;
        return { title: cleanText(item.title, 140), why: cleanText(item.why, 400), evidence, action: cleanText(item.action, 500), example: cleanText(item.example, 500), priority: priority(item.priority), section: cleanText(item.section, 80) || "Resume" };
    }).filter(Boolean).slice(0, 10);

    const modelSections = new Map(aiResult.sectionAnalysis.map((item) => [normalize(item.section), item]));
    const sectionNames = ["Professional Summary", "Technical Skills", "Education", "Work Experience", "Internships", "Projects", "Certifications", "Achievements"];
    const sectionAnalysis = sectionNames.map((section) => {
        const detected = sections.includes(section);
        const modelSection = modelSections.get(normalize(section));
        return {
            section,
            detected,
            assessment: detected ? cleanText(modelSection?.assessment, 500) || "This section was detected in the resume. Review the suggestions below." : "No distinct heading or content for this section was detected in the extracted text.",
            strengths: detected ? listOfText(modelSection?.strengths) : [],
            missingInformation: listOfText(modelSection?.missingInformation),
            suggestions: listOfText(modelSection?.suggestions),
        };
    });

    const checklistSource = [...improvements, ...recommendations];
    const checklistTitles = new Set();
    const checklist = checklistSource.map((item) => {
        const title = cleanText(item.title, 140);
        const key = normalize(title);
        if (!title || checklistTitles.has(key)) return null;
        checklistTitles.add(key);
        return { itemId: crypto.randomUUID(), title, explanation: cleanText(item.action || item.why, 400), section: cleanText(item.section, 80) || "Resume", priority: priority(item.priority), completed: false };
    }).filter((item) => item && item.explanation).slice(0, 12);

    const score = scoreResume(resumeText, sections);
    return {
        status: "completed",
        analysisMethod: "gemini",
        summary: cleanText(aiResult.summary, 1000),
        ...score,
        detectedSkills: skills,
        keyStrengths: strengths,
        areasForImprovement: improvements,
        recommendations,
        sectionAnalysis,
        checklist,
        // Preserve legacy fields used by existing modules.
        skills: skills.map((skill) => skill.name),
        education: sections.includes("Education") ? ["Education section detected"] : [],
        experience: sections.includes("Work Experience") || sections.includes("Internships") ? ["Experience section detected"] : [],
        projects: sections.includes("Projects") ? ["Projects section detected"] : [],
    };
};

module.exports = { detectResumeSections, sectionHasContent, scoreResume, buildResumeAnalysis, buildLocalResumeAnalysis, hasEvidence };
