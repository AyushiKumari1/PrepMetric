const mongoose = require("mongoose");

const connectDB = async() => {
    try {
        if (mongoose.connection.readyState === 1) return true;
        if (mongoose.connection.readyState === 2) return false;
        await mongoose.connect(process.env.MONGO_URI);
        console.log("MongoDB connected successfully");
        return true;
    } catch (error) {
        console.error("MongoDB connection failed; API readiness will remain unavailable until the database connects.");
        return false;
    }
};

module.exports = connectDB;
