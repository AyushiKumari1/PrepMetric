const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const authRoutes = require("./routes/auth.routes");
const { getOAuthProviderStatus } = require("./controllers/oauth.controller");
const resumeRoutes = require("./routes/resume.routes");
const { testGemini } = require("./services/gemini.service");
const jobDescriptionRoutes = require("./routes/jobDescription.routes");
const matchingRoutes = require("./routes/matching.routes");
const skillGapRoutes = require("./routes/skillGap.routes");
const preparationPlanRoutes = require("./routes/preparationPlan.routes");
const technicalPracticeRoutes = require("./routes/technicalPractice.routes");
const assistantRoutes = require("./routes/assistant.routes");

const app = express();
const mongoose = require("mongoose");
const { getDatabaseReadiness } = require("./utils/readiness");
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173").split(",").map((origin) => origin.trim()).filter(Boolean);

app.use(cors({
    origin: allowedOrigins,
    credentials: true
}));

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/job-descriptions", jobDescriptionRoutes);
app.use("/api/matching", matchingRoutes);
app.use("/api/skill-gaps", skillGapRoutes);
app.use("/api/preparation-plans", preparationPlanRoutes);
app.use("/api/technical-practice", technicalPracticeRoutes);
app.use("/api/assistant", assistantRoutes);

app.get("/", (req, res) => {
    res.json({
        message: "PrepMetric server is running!"
    });
});

app.get("/health/live", (req, res) => {
    res.json({ status: "ok" });
});

app.get("/health/ready", (req, res) => {
    const readiness = getDatabaseReadiness(mongoose.connection.readyState);
    return res.status(readiness.statusCode).json(readiness.body);
});

app.get("/api/test-gemini", async(req, res) => {
    try {
        const result = await testGemini();

        res.json({
            success: true,
            message: result
        });
    } catch (error) {
        console.error("Gemini test error:", error);

        res.status(500).json({
            success: false,
            message: "Gemini connection failed"
        });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const status = getOAuthProviderStatus();
    for (const [provider, config] of Object.entries(status)) {
        const label = provider[0].toUpperCase() + provider.slice(1);
        if (config.configured) {
            console.log(`${label} OAuth: configured (${config.redirectUri})`);
        } else {
            console.log(`${label} OAuth: unavailable; set ${config.missing.join(", ")}`);
        }
    }
});

connectDB();
const databaseRetry = setInterval(connectDB, 15_000);
databaseRetry.unref();
