import mongoose from "mongoose";

const chatSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        userName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },
        text: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

chatSchema.index({ matchId: 1, createdAt: -1 });

const Chat = mongoose.model("Chat", chatSchema);

export default Chat;