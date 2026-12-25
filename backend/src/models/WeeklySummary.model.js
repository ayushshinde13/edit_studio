import mongoose from "mongoose";

const DayStatSchema = new mongoose.Schema(
  {
    visitors: { type: Number, default: 0 },
    uniqueIpHashes: { type: [String], default: [] },
    operations: { type: Number, default: 0 },
    exports: { type: Number, default: 0 },
  },
  { _id: false }
);

const WeeklySummarySchema = new mongoose.Schema(
  {
    weekKey: { type: String, required: true, unique: true, index: true },
    weekStart: { type: String, required: true },
    weekEnd: { type: String, required: true },
    weekLabel: { type: String, required: true },
    days: { type: Map, of: DayStatSchema, default: {} },
    totalVisitors: { type: Number, default: 0 },
    uniqueUsers: { type: Number, default: 0 },
    totalOperations: { type: Number, default: 0 },
    successfulExports: { type: Number, default: 0 },
    avgVisitorsPerDay: { type: Number, default: 0 },
    avgUniqueUsersPerDay: { type: Number, default: 0 },
    avgOperationsPerDay: { type: Number, default: 0 },
    avgExportsPerDay: { type: Number, default: 0 },
    activeDays: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const WeeklySummary =
  mongoose.models.WeeklySummary || mongoose.model("WeeklySummary", WeeklySummarySchema);
