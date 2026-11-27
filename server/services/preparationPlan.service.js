const { analyzeSkillGaps } = require("./gemini.service");

const normalizeText = (value) => {
    return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9.+#]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
};

const normalizeSkill = (value) => {
    const compact = String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    const aliases = {
        javascript: "javascript",
        ecmascript: "javascript",
        reactjs: "react",
        react: "react",
        node: "nodejs",
        nodejs: "nodejs",
        restfulapi: "restapi",
        restapi: "restapi",
        mongodb: "mongodb"
    };

    return aliases[compact] || compact;
};

const verifySkillEvidence = (resumeText, skill, quote) => {
    const normalizedResume = normalizeText(resumeText);
    const normalizedQuote = normalizeText(quote);

    if (!normalizedQuote || !normalizedResume.includes(normalizedQuote)) {
        return false;
    }

    const skillKey = normalizeSkill(skill);
    const quoteKey = normalizeSkill(quote);

    // Handle common technology-name variations.
    const aliases = {
        javascript: ["javascript", "ecmascript"],
        react: ["react", "reactjs", "react js"],
        nodejs: ["nodejs", "node js"],
        restapi: ["rest api", "restful api", "restapi"],
        mongodb: ["mongodb", "mongo db"]
    };

    const terms = aliases[skillKey] || [String(skill || "")];

    return terms.some((term) => {
        const normalizedTerm = normalizeText(term);

        return normalizedTerm &&
            normalizedQuote.includes(normalizedTerm);
    }) || (!aliases[skillKey] &&
        quoteKey.includes(skillKey)
    );
};

const normalizeClassification = (value) => {
    const classification = String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[\s-]+/g, "_");

    const allowed = [
        "matched",
        "partial",
        "not_found",
        "needs_verification"
    ];

    return allowed.includes(classification) ?
        classification :
        "needs_verification";
};

const normalizePriority = (value, classification, required) => {
    if (required && classification !== "matched") {
        return "high";
    }

    if (classification === "matched") {
        return "low";
    }

    const priority = String(value || "")
        .toLowerCase()
        .trim();

    if (["high", "medium", "low"].includes(priority)) {
        return priority;
    }

    return "medium";
};

const createTask = (skill, index) => {
    const classification = skill.classification;
    const name = skill.skill;

    let title;
    let description;
    let estimatedMinutes;

    if (classification === "needs_verification") {
        title = `Verify your experience with ${name}`;

        description =
            skill.recommendation ||
            `Review your previous projects and work examples to verify your experience with ${name}.`;

        estimatedMinutes = 30;
    } else if (classification === "partial") {
        title = `Strengthen your ${name} skills`;

        description =
            skill.recommendation ||
            `Practise ${name} and prepare a detailed example demonstrating your experience.`;

        estimatedMinutes = 90;
    } else {
        title = `Learn and practise ${name}`;

        description =
            skill.recommendation ||
            `Study ${name} and complete a practical exercise or project to demonstrate your understanding.`;

        estimatedMinutes = 120;
    }

    const reason = classification === "needs_verification" ?
        `The resume contains evidence that needs further verification for ${name}. Confirm your experience before treating this as a learning gap.` :
        classification === "partial" ?
        `Some relevant evidence for ${name} was identified, but it does not fully demonstrate the job requirement.` :
        `Sufficient supporting evidence for ${name} was not identified in the resume. This does not prove that you lack the skill.`;

    return {
        skill: name,
        requirement: skill.requirement || "",
        classification,
        priority: skill.priority,
        title,
        description,
        reason,
        estimatedMinutes,
        status: "pending",
        completedAt: null,
        order: index + 1
    };
};

const generatePreparationPlan = async({
    resumeText,
    jobDescription,
    requiredSkills
}) => {
    const aiSkills = await analyzeSkillGaps(
        resumeText,
        jobDescription,
        requiredSkills
    );

    if (!Array.isArray(aiSkills)) {
        throw new Error("Invalid skill-gap analysis result.");
    }

    const skills = aiSkills
        .filter((item) => {
            return item &&
                String(item.skill || item.name || "").trim();
        })
        .map((item) => {
            const skillName = String(
                item.skill || item.name || ""
            ).trim();

            let classification = normalizeClassification(
                item.classification || item.status
            );

            const evidenceQuote = String(
                item.evidenceQuote || item.evidence || ""
            ).trim();

            const evidenceVerified = verifySkillEvidence(
                resumeText,
                skillName,
                evidenceQuote
            );

            if (
                ["matched", "partial"].includes(classification) &&
                !evidenceVerified
            ) {
                classification = "needs_verification";
            }

            const required = (requiredSkills || []).some(
                (requiredSkill) =>
                normalizeSkill(requiredSkill) ===
                normalizeSkill(skillName)
            );

            return {
                skill: skillName,
                requirement: String(
                    item.requirement || item.description || ""
                ).trim(),
                classification,
                priority: normalizePriority(
                    item.priority,
                    classification,
                    required
                ),
                recommendation: String(
                    item.recommendation || ""
                ).trim()
            };
        });

    const summary = {
        total: skills.length,
        matched: skills.filter(
            (item) => item.classification === "matched"
        ).length,
        partial: skills.filter(
            (item) => item.classification === "partial"
        ).length,
        notFound: skills.filter(
            (item) => item.classification === "not_found"
        ).length,
        needsVerification: skills.filter(
            (item) => item.classification === "needs_verification"
        ).length
    };

    // Matched skills are excluded from gap-remediation tasks.
    // They can still be practised separately through your other modules.
    const gapSkills = skills.filter(
        (item) => item.classification !== "matched"
    );

    const priorityOrder = {
        high: 1,
        medium: 2,
        low: 3
    };

    gapSkills.sort((a, b) => {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

    const tasks = gapSkills.map((skill, index) => {
        return createTask(skill, index);
    });

    return {
        summary,
        tasks,
        explanation: "Tasks are generated from the selected resume and job description. " +
            "Matched skills are excluded from gap-remediation tasks. " +
            "Needs-verification items begin with evidence review rather than assuming " +
            "the candidate lacks the skill. Missing resume evidence does not prove " +
            "a lack of actual ability."
    };
};

module.exports = {
    generatePreparationPlan
};