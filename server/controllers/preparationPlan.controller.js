const mongoose = require("mongoose");

const Resume = require("../models/Resume");
const JobDescription = require("../models/JobDescription");
const PreparationPlan = require("../models/PreparationPlan");

const {
    generatePreparationPlan
} = require("../services/preparationPlan.service");

const getUserId = (user) => {
    if (!user) return null;

    return user.id || user._id || user.userId || null;
};

const isValidId = (id) => {
    return mongoose.isValidObjectId(id);
};

// POST /api/preparation-plans/generate
const generatePlan = async(req, res) => {
    try {
        const userId = getUserId(req.user);
        const { resumeId, jobDescriptionId } = req.body;

        if (!userId || !isValidId(userId)) {
            return res.status(401).json({
                message: "Valid authentication is required."
            });
        }

        if (!isValidId(resumeId) || !isValidId(jobDescriptionId)) {
            return res.status(400).json({
                message: "A valid resume ID and job description ID are required."
            });
        }

        const resume = await Resume.findOne({
            _id: resumeId,
            userId
        });

        if (!resume) {
            return res.status(404).json({
                message: "Resume not found for this user."
            });
        }

        const jobDescription = await JobDescription.findOne({
            _id: jobDescriptionId,
            userId
        });

        if (!jobDescription) {
            return res.status(404).json({
                message: "Job description not found for this user."
            });
        }

        const resumeText = String(
            resume.extractedText || ""
        ).trim();

        const jobText = String(
            jobDescription.description || ""
        ).trim();

        if (!resumeText) {
            return res.status(400).json({
                message: "The selected resume has no extracted text."
            });
        }

        if (!jobText) {
            return res.status(400).json({
                message: "The selected job description has no description text."
            });
        }

        const requiredSkills = Array.isArray(
                jobDescription.requiredSkills
            ) ?
            jobDescription.requiredSkills :
            [];

        const generated = await generatePreparationPlan({
            resumeText,
            jobDescription: jobText,
            requiredSkills
        });

        const plan = await PreparationPlan.create({
            userId,
            resumeId: resume._id,
            jobDescriptionId: jobDescription._id,
            targetRole: jobDescription.title,
            company: jobDescription.company,
            skillGapSummary: generated.summary,
            explanation: generated.explanation,
            tasks: generated.tasks
        });

        return res.status(201).json({
            message: "Preparation plan generated successfully.",
            plan
        });
    } catch (error) {
        console.error("Preparation plan generation error:", error);

        return res.status(500).json({
            message: "Failed to generate preparation plan.",
            error: error.message
        });
    }
};

// GET /api/preparation-plans
const getPreparationPlan = async(req, res) => {
    try {
        const userId = getUserId(req.user);

        if (!userId || !isValidId(userId)) {
            return res.status(401).json({
                message: "Valid authentication is required."
            });
        }

        const filter = { userId };

        if (req.query.resumeId) {
            if (!isValidId(req.query.resumeId)) {
                return res.status(400).json({
                    message: "Invalid resume ID."
                });
            }

            filter.resumeId = req.query.resumeId;
        }

        if (req.query.jobDescriptionId) {
            if (!isValidId(req.query.jobDescriptionId)) {
                return res.status(400).json({
                    message: "Invalid job description ID."
                });
            }

            filter.jobDescriptionId = req.query.jobDescriptionId;
        }

        const plan = await PreparationPlan.findOne(filter)
            .sort({ createdAt: -1 })
            .lean();

        if (!plan) {
            return res.status(404).json({
                message: "No preparation plan found."
            });
        }

        return res.status(200).json({
            message: "Preparation plan retrieved successfully.",
            plan
        });
    } catch (error) {
        console.error("Get preparation plan error:", error);

        return res.status(500).json({
            message: "Failed to retrieve preparation plan."
        });
    }
};

// PATCH /api/preparation-plans/tasks/:taskId
const updateTaskStatus = async(req, res) => {
    try {
        const userId = getUserId(req.user);
        const { taskId } = req.params;
        const { status } = req.body;

        if (!userId || !isValidId(userId)) {
            return res.status(401).json({
                message: "Valid authentication is required."
            });
        }

        if (!isValidId(taskId)) {
            return res.status(400).json({
                message: "Invalid task ID."
            });
        }

        if (!["pending", "completed"].includes(status)) {
            return res.status(400).json({
                message: "Status must be pending or completed."
            });
        }

        const plan = await PreparationPlan.findOne({
            userId,
            "tasks._id": taskId
        });

        if (!plan) {
            return res.status(404).json({
                message: "Task not found for this user."
            });
        }

        const task = plan.tasks.id(taskId);

        task.status = status;
        task.completedAt = status === "completed" ?
            new Date() :
            null;

        await plan.save();

        return res.status(200).json({
            message: "Task status updated successfully.",
            task
        });
    } catch (error) {
        console.error("Update preparation task error:", error);

        return res.status(500).json({
            message: "Failed to update task status."
        });
    }
};

// GET /api/preparation-plans/progress
const getPreparationProgress = async(req, res) => {
    try {
        const userId = getUserId(req.user);

        if (!userId || !isValidId(userId)) {
            return res.status(401).json({
                message: "Valid authentication is required."
            });
        }

        const filter = { userId };

        if (req.query.planId) {
            if (!isValidId(req.query.planId)) {
                return res.status(400).json({
                    message: "Invalid plan ID."
                });
            }

            filter._id = req.query.planId;
        }

        const plan = await PreparationPlan.findOne(filter)
            .sort({ createdAt: -1 });

        if (!plan) {
            return res.status(404).json({
                message: "No preparation plan found."
            });
        }

        const totalTasks = plan.tasks.length;

        const completedTasks = plan.tasks.filter(
            (task) => task.status === "completed"
        ).length;

        const remainingTasks = totalTasks - completedTasks;

        const completionPercentage = totalTasks > 0 ?
            Math.round((completedTasks / totalTasks) * 100) :
            0;

        const estimatedTotalMinutes = plan.tasks.reduce(
            (total, task) => total + task.estimatedMinutes,
            0
        );

        const completedMinutes = plan.tasks.reduce(
            (total, task) => {
                return task.status === "completed" ?
                    total + task.estimatedMinutes :
                    total;
            },
            0
        );

        return res.status(200).json({
            message: "Preparation progress retrieved successfully.",
            progress: {
                planId: plan._id,
                targetRole: plan.targetRole,
                totalTasks,
                completedTasks,
                remainingTasks,
                completionPercentage,
                estimatedTotalMinutes,
                completedMinutes
            }
        });
    } catch (error) {
        console.error("Preparation progress error:", error);

        return res.status(500).json({
            message: "Failed to retrieve preparation progress."
        });
    }
};

module.exports = {
    generatePlan,
    getPreparationPlan,
    updateTaskStatus,
    getPreparationProgress
};