const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },

    fileName: {
        type: String,
        required: true,
    },

    fileType: {
        type: String,
        required: true,
    },

    filePath: {
        type: String,
        required: true,
    },

    extractedText: {
        type: String,
        default: "",
    },

    analysis: {
        status: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
        analysisMethod: { type: String, enum: ["gemini", "local_rules"], default: null },
        fallbackReason: { type: String, enum: ["provider_not_configured", "provider_unavailable", null], default: null },
        resumeScore: { type: Number, min: 0, max: 100, default: null },
        scoringMethod: { type: String, default: "" },
        scoreBreakdown: [{
            name: String,
            score: Number,
            maxScore: Number,
            feedback: String,
        }],
        detectedSkills: [{
            name: String,
            category: String,
            evidence: String,
            section: String,
        }],
        keyStrengths: [{
            title: String,
            explanation: String,
            evidence: String,
            section: String,
        }],
        areasForImprovement: [{
            title: String,
            why: String,
            evidence: String,
            action: String,
            priority: String,
            section: String,
        }],
        recommendations: [{
            title: String,
            why: String,
            evidence: String,
            action: String,
            example: String,
            priority: String,
            section: String,
        }],
        sectionAnalysis: [{
            section: String,
            detected: Boolean,
            assessment: String,
            strengths: [String],
            missingInformation: [String],
            suggestions: [String],
        }],
        checklist: [{
            itemId: String,
            title: String,
            explanation: String,
            section: String,
            priority: String,
            completed: { type: Boolean, default: false },
        }],
        summary: {
            type: String,
            default: "",
        },

        skills: {
            type: [String],
            default: [],
        },

        education: {
            type: [String],
            default: [],
        },

        experience: {
            type: [String],
            default: [],
        },

        projects: {
            type: [String],
            default: [],
        },
    },

    analysisHistory: [{
        _id: false,
        versionId: { type: String, required: true },
        analyzedAt: { type: Date, required: true },
        analysis: mongoose.Schema.Types.Mixed,
    }],
}, {
    timestamps: true,
});

const Resume = mongoose.model("Resume", resumeSchema);

module.exports = Resume;
