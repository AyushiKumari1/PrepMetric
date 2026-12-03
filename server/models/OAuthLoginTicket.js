const mongoose = require("mongoose");

const oauthLoginTicketSchema = new mongoose.Schema({
    codeHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    frontendOrigin: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.model("OAuthLoginTicket", oauthLoginTicketSchema);
