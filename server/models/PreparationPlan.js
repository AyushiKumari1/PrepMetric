const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
    skill: {
        type: String,
        required: true,
        trim: true
    },

    requirement: {
        type: String,
        default: ""
    },

    classification: {
        type: String,
        enum: [
            "partial",
            "not_found",
            "needs_verification"
        ],
        required: true
    },

    priority: {
        type: String,
        enum: ["high", "medium", "low"],
        default: "medium"
    },

    title: {
        type: String,
        required: true
    },

    description: {
        type: String,
        required: true
    },

    reason: {
        type: String,
        required: true
    },

    estimatedMinutes: {
        type: Number,
        default: 60,
        min: 1
    },

    status: {
        type: String,
        enum: ["pending", "completed"],
        default: "pending"
    },

    completedAt: {
        type: Date,
        default: null
    },

    order: {
        type: Number,
        default: 0
    }
});

const preparationPlanSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },

    resumeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Resume",
        required: true
    },

    jobDescriptionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "JobDescription",
        required: true
    },

    targetRole: {
        type: String,
        default: ""
    },

    company: {
        type: String,
        default: ""
    },

    skillGapSummary: {
        total: { type: Number, default: 0 },
        matched: { type: Number, default: 0 },
        partial: { type: Number, default: 0 },
        notFound: { type: Number, default: 0 },
        needsVerification: { type: Number, default: 0 }
    },

    explanation: {
        type: String,
        default: ""
    },

    tasks: {
        type: [taskSchema],
        default: []
    },

    generatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

preparationPlanSchema.index({
    userId: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    "PreparationPlan",
    preparationPlanSchema
);