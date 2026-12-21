import mongoose from "mongoose";
import { DB_NAME } from "../constants.js";

const connectDB = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing");
        }

        const connectionInstance = await mongoose.connect(
            process.env.MONGODB_URI,
            {
                dbName: DB_NAME,
                serverSelectionTimeoutMS: 10000,
            }
        );

        console.log(
            `MongoDB connected! DB HOST: ${connectionInstance.connection.host}`
        );

        console.log(`Database: ${connectionInstance.connection.name}`);
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
};

export default connectDB;