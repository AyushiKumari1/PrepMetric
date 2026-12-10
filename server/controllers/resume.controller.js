const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const Resume = require("../models/Resume");
const { buildResumeAnalysis } = require("../services/resumeAnalysis.service");

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const uploadsRoot = path.resolve(__dirname, "../uploads");

const removeUpload = async(filePath) => {
    if (!filePath) return;
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(`${uploadsRoot}${path.sep}`)) return;
    await fs.promises.unlink(resolved).catch(() => {});
};

const extractResumeText = async(filePath, mimeType) => {
    const buffer = await fs.promises.readFile(filePath);
    if (!buffer.length) throw Object.assign(new Error("The selected document is empty."), { status: 400 });

    if (mimeType === "application/pdf") {
        if (buffer.subarray(0, 5).toString() !== "%PDF-") throw Object.assign(new Error("The file is not a valid PDF document."), { status: 400 });
        const parser = new PDFParse({ data: buffer });
        try {
            const result = await parser.getText();
            return String(result.text || "").trim();
        } finally {
            await parser.destroy();
        }
    }
    if (mimeType === DOCX_MIME) {
        if (buffer.length < 4 || buffer.subarray(0, 2).toString() !== "PK") throw Object.assign(new Error("The file is not a valid DOCX document."), { status: 400 });
        const result = await mammoth.extractRawText({ path: filePath });
        return String(result.value || "").trim();
    }
    throw Object.assign(new Error("Upload a PDF or DOCX resume."), { status: 400 });
};

const serializeResume = (resume, analysis = resume.analysis, analysisVersionId = null) => ({
    id: resume._id,
    fileName: resume.fileName,
    fileType: resume.fileType,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
    analysisVersionId,
    analysis: analysis || { status: "pending" },
});

const uploadResume = async(req, res) => {
    if (!req.file) return res.status(400).json({ message: "Resume file is required." });
    try {
        const extension = path.extname(req.file.originalname).toLowerCase();
        const expectedType = extension === ".pdf" ? "application/pdf" : extension === ".docx" ? DOCX_MIME : "";
        if (!expectedType || req.file.mimetype !== expectedType || req.file.size > 5 * 1024 * 1024) {
            await removeUpload(req.file.path);
            return res.status(400).json({ message: "Upload a PDF or DOCX file no larger than 5 MB." });
        }

        const extractedText = await extractResumeText(req.file.path, req.file.mimetype);
        if (extractedText.replace(/\s/g, "").length < 40) {
            await removeUpload(req.file.path);
            return res.status(422).json({ message: "We could not extract enough selectable text. Image-only PDFs need OCR; upload a text-based PDF or DOCX." });
        }

        const resume = await Resume.create({
            userId: req.user.userId,
            fileName: path.basename(req.file.originalname).slice(0, 180),
            fileType: req.file.mimetype,
            filePath: req.file.path,
            extractedText,
            analysis: { status: "pending" },
        });
        // Resume text stays server-side and is never echoed back to the browser.
        return res.status(201).json({ message: "Resume uploaded and text extracted successfully.", resume: serializeResume(resume) });
    } catch (error) {
        await removeUpload(req.file.path);
        if (error.status) return res.status(error.status).json({ message: error.message });
        // Do not log file text, names, or document contents.
        console.error("Resume processing failed:", error.code || error.name || "unknown_error");
        return res.status(422).json({ message: "We could not read this document. Check that it is a valid, text-based PDF or DOCX file." });
    }
};

const listResumeHistory = async(req, res) => {
    try {
        const resumes = await Resume.find({ userId: req.user.userId })
            .select("fileName fileType analysis.status analysis.resumeScore analysisHistory.versionId analysisHistory.analyzedAt analysisHistory.analysis.status analysisHistory.analysis.resumeScore createdAt updatedAt")
            .sort({ createdAt: -1 })
            .limit(20)
            .lean();
        const records = resumes.flatMap((resume) => {
            const base = { id: resume._id, fileName: resume.fileName, fileType: resume.fileType, createdAt: resume.createdAt, updatedAt: resume.updatedAt };
            const previous = (resume.analysisHistory || []).map((version) => ({ ...base, versionId: version.versionId, status: version.analysis?.status || "completed", resumeScore: version.analysis?.resumeScore ?? null, analyzedAt: version.analyzedAt }));
            const current = { ...base, versionId: null, status: resume.analysis?.status || "pending", resumeScore: resume.analysis?.resumeScore ?? null, analyzedAt: resume.updatedAt };
            return [...previous, current];
        }).sort((left, right) => new Date(right.analyzedAt || right.createdAt) - new Date(left.analyzedAt || left.createdAt)).slice(0, 20);
        return res.json({ resumes: records });
    } catch {
        return res.status(500).json({ message: "Unable to load resume history." });
    }
};

const getResume = async(req, res) => {
    if (!mongoose.isValidObjectId(req.params.resumeId)) return res.status(400).json({ message: "Invalid resume ID." });
    try {
        const resume = await Resume.findOne({ _id: req.params.resumeId, userId: req.user.userId }).select("-extractedText -filePath");
        if (!resume) return res.status(404).json({ message: "Resume not found." });
        const versionId = typeof req.query.versionId === "string" ? req.query.versionId : null;
        if (!versionId) return res.json({ resume: serializeResume(resume) });
        const version = resume.analysisHistory.find((entry) => entry.versionId === versionId);
        if (!version) return res.status(404).json({ message: "Resume analysis version not found." });
        return res.json({ resume: serializeResume(resume, version.analysis, version.versionId) });
    } catch {
        return res.status(500).json({ message: "Unable to load this resume." });
    }
};

const analyzeResume = async(req, res) => {
    if (!mongoose.isValidObjectId(req.params.resumeId)) return res.status(400).json({ message: "Invalid resume ID." });
    let resume;
    try {
        resume = await Resume.findOne({ _id: req.params.resumeId, userId: req.user.userId });
        if (!resume) return res.status(404).json({ message: "Resume not found." });
        if (!String(resume.extractedText || "").trim()) return res.status(422).json({ message: "This resume has no extractable text. Upload a readable PDF or DOCX file." });

        const previousChecklist = resume.analysis?.checklist || [];
        const result = await buildResumeAnalysis(resume.extractedText);
        const completedByTitle = new Map(previousChecklist.map((item) => [String(item.title).trim().toLowerCase(), item.completed]));
        result.checklist = result.checklist.map((item) => ({ ...item, completed: completedByTitle.get(item.title.toLowerCase()) || false }));
        if (resume.analysis?.status === "completed") {
            resume.analysisHistory.push({
                versionId: crypto.randomUUID(),
                analyzedAt: resume.updatedAt || new Date(),
                analysis: JSON.parse(JSON.stringify(resume.analysis)),
            });
        }
        resume.analysis = result;
        await resume.save();
        return res.json({ message: "Resume analysis completed.", resume: serializeResume(resume) });
    } catch (error) {
        if (error.code === "AI_NOT_CONFIGURED") return res.status(503).json({ message: error.message, code: error.code });
        if (error.code === "RESUME_TEXT_TOO_LONG") return res.status(413).json({ message: error.message, code: error.code });
        if (resume && resume.analysis?.status !== "completed") {
            resume.analysis.status = "failed";
            await resume.save().catch(() => {});
        }
        console.error("Resume analysis failed:", error.code || error.name || "unknown_error");
        return res.status(502).json({ message: "Resume analysis could not be completed. Please retry. If the issue continues, check the server-side Gemini configuration." });
    }
};

const updateChecklistItem = async(req, res) => {
    if (!mongoose.isValidObjectId(req.params.resumeId) || typeof req.body.completed !== "boolean") return res.status(400).json({ message: "A valid resume and completion value are required." });
    try {
        const resume = await Resume.findOne({ _id: req.params.resumeId, userId: req.user.userId });
        if (!resume) return res.status(404).json({ message: "Resume not found." });
        const versionId = typeof req.query.versionId === "string" ? req.query.versionId : null;
        const version = versionId ? resume.analysisHistory.find((entry) => entry.versionId === versionId) : null;
        if (versionId && !version) return res.status(404).json({ message: "Resume analysis version not found." });
        const analysis = version ? version.analysis : resume.analysis;
        const item = analysis.checklist.find((entry) => entry.itemId === req.params.itemId);
        if (!item) return res.status(404).json({ message: "Checklist item not found." });
        item.completed = req.body.completed;
        if (version) resume.markModified("analysisHistory");
        await resume.save();
        return res.json({ checklist: analysis.checklist });
    } catch {
        return res.status(500).json({ message: "Unable to save checklist progress." });
    }
};

module.exports = { uploadResume, listResumeHistory, getResume, analyzeResume, updateChecklistItem, extractResumeText };
