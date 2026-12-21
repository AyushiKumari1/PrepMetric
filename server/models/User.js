const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        trim: true,
    },

    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },

    password: {
        type: String,
        required: function() { return !this.authProviders || this.authProviders.length === 0; },
    },
    authProviders: {
        type: [{
            provider: { type: String, enum: ["google", "github", "microsoft"], required: true },
            providerId: { type: String, required: true },
            emailVerified: { type: Boolean, default: false },
        }],
        default: undefined,
    },
}, {
    timestamps: true,
});

userSchema.index(
    { "authProviders.provider": 1, "authProviders.providerId": 1 },
    { unique: true, sparse: true }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
