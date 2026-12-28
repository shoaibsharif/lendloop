export const categories = [
  "Power tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Hand tools",
  "Home",
] as const;
export const conditions = ["Like new", "Good", "Well used"] as const;

export function day(offset = 0) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

export function isDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export const demoAccounts = [
  { subject: "demo-maya", name: "Maya Chen" },
  { subject: "demo-sam", name: "Sam Rivera" },
  { subject: "demo-jo", name: "Jo Parker" },
];
