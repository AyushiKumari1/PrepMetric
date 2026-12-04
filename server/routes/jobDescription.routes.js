const express = require("express");

const authMiddleware = require("../middleware/auth.middleware");

const {
    createJobDescription,
    getJobDescriptions,
    getJobDescriptionById,
    updateJobDescription,
    deleteJobDescription,
} = require("../controllers/jobDescription.controller");

const router = express.Router();

router.use(authMiddleware);

router.post("/", createJobDescription);
router.get("/", getJobDescriptions);
router.get("/:id", getJobDescriptionById);
router.put("/:id", updateJobDescription);
router.delete("/:id", deleteJobDescription);

module.exports = router;
