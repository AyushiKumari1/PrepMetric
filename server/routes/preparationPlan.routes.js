const express = require("express");

const authMiddleware = require("../middleware/auth.middleware");

const {
    generatePlan,
    getPreparationPlan,
    updateTaskStatus,
    getPreparationProgress
} = require("../controllers/preparationPlan.controller");

const router = express.Router();

router.use(authMiddleware);

router.post("/generate", generatePlan);
router.get("/progress", getPreparationProgress);
router.get("/", getPreparationPlan);
router.patch("/tasks/:taskId", updateTaskStatus);

module.exports = router;