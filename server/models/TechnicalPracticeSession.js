const mongoose = require("mongoose");

const answerSchema = new mongoose.Schema({
    questionId: { type: String, required: true },
    topic: { type: String, required: true },
    prompt: { type: String, required: true },
    answer: { type: String, default: "" },
    submittedAt: { type: Date, default: null },
    evaluation: {
        score: { type: Number, min: 0, max: 100 },
        assessment: { type: String, enum: ["correct", "partially_correct", "incorrect"] },
        feedback: String,
        explanation: String,
        strengths: [String],
        improvements: [String],
        automated: { type: Boolean, default: true },
        evaluatedAt: Date
    }
}, { _id: false });

const technicalPracticeSessionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    clientRequestId: { type: String, trim: true, maxlength: 80 },
    topic: { type: String, required: true },
    difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], required: true },
    status: { type: String, enum: ["in_progress", "completed"], default: "in_progress" },
    questions: { type: [answerSchema], required: true },
    completedAt: { type: Date, default: null }
}, { timestamps: true });

technicalPracticeSessionSchema.index({ userId: 1, createdAt: -1 });
technicalPracticeSessionSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
module.exports = mongoose.model("TechnicalPracticeSession", technicalPracticeSessionSchema);
