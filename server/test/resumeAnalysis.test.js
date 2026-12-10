const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { detectResumeSections, sectionHasContent, scoreResume, hasEvidence, buildResumeAnalysis, buildLocalResumeAnalysis } = require("../services/resumeAnalysis.service");
const { extractResumeText } = require("../controllers/resume.controller");

const resumeText = `Jordan Lee\nProfessional Summary\nComputer science student interested in software development.\nTechnical Skills\nJavaScript, React, Node.js, PostgreSQL, Git\nEducation\nB.Tech Computer Science\nProjects\n- Built a React project used by 120 students\nWork Experience\n- Developed internal tools and reduced manual checks by 30%`;

test("detects common resume section headings from extracted text", () => {
    assert.deepEqual(detectResumeSections(resumeText), ["Professional Summary", "Technical Skills", "Education", "Projects", "Work Experience"]);
});

test("calculates a bounded, reproducible rubric score from document evidence", () => {
    const sections = detectResumeSections(resumeText);
    const first = scoreResume(resumeText, sections);
    const second = scoreResume(resumeText, sections);
    assert.deepEqual(first, second);
    assert.ok(first.resumeScore >= 0 && first.resumeScore <= 100);
    assert.equal(first.scoreBreakdown.reduce((sum, item) => sum + item.score, 0), first.resumeScore);
    assert.equal(first.scoreBreakdown.reduce((sum, item) => sum + item.maxScore, 0), 100);
});

test("verifies model evidence quotes against the extracted resume", () => {
    assert.equal(hasEvidence("reduced manual checks by 30%", resumeText), true);
    assert.equal(hasEvidence("managed a team of ten", resumeText), false);
});

test("empty section headings do not receive completeness or experience points", () => {
    const empty = "Professional Summary\nTechnical Skills\nEducation\nWork Experience\nProjects";
    const emptySections = detectResumeSections(empty);
    assert.equal(sectionHasContent(empty, "Projects"), false);
    const populatedScore = scoreResume(resumeText, detectResumeSections(resumeText));
    const emptyScore = scoreResume(empty, emptySections);
    assert.ok(emptyScore.scoreBreakdown[1].score < populatedScore.scoreBreakdown[1].score);
    assert.equal(emptyScore.scoreBreakdown[3].score, 0);
});

test("resume analysis reports missing AI configuration when local fallback is disabled", async() => {
    const previousKey = process.env.GEMINI_API_KEY;
    const previousFallback = process.env.RESUME_LOCAL_FALLBACK;
    delete process.env.GEMINI_API_KEY;
    delete process.env.RESUME_LOCAL_FALLBACK;
    try {
        await assert.rejects(buildResumeAnalysis(resumeText), { code: "AI_NOT_CONFIGURED" });
    } finally {
        if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = previousKey;
        if (previousFallback === undefined) delete process.env.RESUME_LOCAL_FALLBACK;
        else process.env.RESUME_LOCAL_FALLBACK = previousFallback;
    }
});

test("local resume analysis is evidence-based and explicitly identified", () => {
    const result = buildLocalResumeAnalysis(resumeText);
    assert.equal(result.analysisMethod, "local_rules");
    assert.equal(result.status, "completed");
    assert.ok(result.detectedSkills.some((skill) => skill.name === "React" && resumeText.includes(skill.evidence)));
    assert.equal(result.resumeScore, scoreResume(resumeText, detectResumeSections(resumeText)).resumeScore);
    assert.match(result.scoringMethod, /not an ATS score/i);
});

test("provider failures use local analysis only when explicitly enabled", async() => {
    const previousKey = process.env.GEMINI_API_KEY;
    const previousFallback = process.env.RESUME_LOCAL_FALLBACK;
    process.env.RESUME_LOCAL_FALLBACK = "true";
    delete process.env.GEMINI_API_KEY;
    try {
        const result = await buildResumeAnalysis(resumeText);
        assert.equal(result.analysisMethod, "local_rules");
        assert.equal(result.fallbackReason, "provider_not_configured");
    } finally {
        if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = previousKey;
        if (previousFallback === undefined) delete process.env.RESUME_LOCAL_FALLBACK;
        else process.env.RESUME_LOCAL_FALLBACK = previousFallback;
    }
});

test("extracts selectable text from a valid multi-section PDF", async() => {
    const stream = "BT /F1 12 Tf 72 720 Td (Professional Summary) Tj T* (Computer science graduate focused on software development.) Tj T* (Technical Skills) Tj T* (JavaScript and React) Tj T* (Education) Tj T* (B.Tech Computer Science) Tj T* (Projects) Tj T* (Built a student scheduling application.) Tj ET";
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(pdf));
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
    for (let index = 1; index < offsets.length; index++) pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    const filePath = path.join(os.tmpdir(), `prepmetric-pdf-${process.pid}-${Date.now()}.pdf`);
    try {
        await fs.writeFile(filePath, pdf);
        const extracted = await extractResumeText(filePath, "application/pdf");
        assert.match(extracted, /JavaScript/);
        assert.ok(extracted.length > 40);
    } finally {
        await fs.unlink(filePath).catch(() => {});
    }
});
