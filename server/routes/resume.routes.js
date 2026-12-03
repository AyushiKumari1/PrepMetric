const express = require("express");

const { uploadResume, listResumeHistory, getResume, analyzeResume, updateChecklistItem } = require("../controllers/resume.controller");
const authMiddleware = require("../middleware/auth.middleware");
const upload = require("../middleware/upload.middleware");

const router = express.Router();

const handleUploadError = (req, res, next) => upload.single("resume")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ message: "File size must not exceed 5 MB." });
    return res.status(400).json({ message: error.message || "Upload a PDF or DOCX resume." });
});

router.get("/history", authMiddleware, listResumeHistory);
router.get("/:resumeId", authMiddleware, getResume);
router.post("/:resumeId/analyze", authMiddleware, analyzeResume);
router.patch("/:resumeId/checklist/:itemId", authMiddleware, updateChecklistItem);

router.post(
    "/upload",
    authMiddleware,
    handleUploadError,
    uploadResume
);

module.exports = router;
