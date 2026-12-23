import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },

    // Ek browser/device ka PushSubscription endpoint.
    endpoint: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    keys: {
      p256dh: {
        type: String,
        required: true,
        trim: true,
      },
      auth: {
        type: String,
        required: true,
        trim: true,
      },
    },

    // Is browser/device ne kin matches ke wicket alerts subscribe kiye hain.
    matchIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
      },
    ],

    userAgent: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

subscriptionSchema.index({ matchIds: 1 });

const Subscription =
  mongoose.models.Subscription ||
  mongoose.model("Subscription", subscriptionSchema);

export default Subscription;