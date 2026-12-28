import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.daily(
  "Advance board date",
  { hourUTC: 0, minuteUTC: 0 },
  internal.calendar.midnight,
);
crons.daily(
  "Check reminder workflow",
  { hourUTC: 10, minuteUTC: 0 },
  internal.automation.checkDaily,
);
export default crons;
