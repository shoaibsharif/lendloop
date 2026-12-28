import { internalMutation, env } from "./_generated/server";
import { day, demoAccounts } from "../lib/catalog";
import { syncDay } from "./calendar";

const samples = [
  [
    "Cordless drill",
    "Power tools",
    "Two batteries, a charger and a case of drill bits.",
    1,
  ],
  ["Stand mixer", "Kitchen", "Five-quart bowl with whisk and dough hook.", 0],
  [
    "Hedge trimmer",
    "Garden",
    "Lightweight electric trimmer with a 20-inch blade.",
    1,
  ],
  [
    "Four-person tent",
    "Camping",
    "Rainfly, stakes and a footprint included.",
    2,
  ],
  [
    "Socket wrench set",
    "Hand tools",
    "Metric and imperial sockets in a carry case.",
    0,
  ],
  [
    "Steam cleaner",
    "Home",
    "Handheld steamer with a narrow nozzle for grout.",
    2,
  ],
  [
    "Circular saw",
    "Power tools",
    "Includes a straight edge and a fresh wood blade.",
    0,
  ],
  ["Camp stove", "Camping", "Two burners. Please bring your own propane.", 1],
  ["Wheelbarrow", "Garden", "Deep steel tray and a new tire.", 2],
  [
    "Pasta roller",
    "Kitchen",
    "Hand-cranked with a clamp for a kitchen counter.",
    1,
  ],
  ["Step ladder", "Home", "Six feet tall, folds flat for transport.", 1],
  ["Claw hammer", "Hand tools", "16 oz with a rubber grip.", 0],
] as const;

export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (
      env.CLERK_JWT_ISSUER_DOMAIN !== "https://local.lendloop.invalid" ||
      !env.LOCAL_DEMO_JWKS
    )
      throw Error("Local demo only");
    if (await ctx.db.query("members").first()) return "Already seeded";
    await syncDay(ctx);
    const members = await Promise.all(
      demoAccounts.map((a, i) =>
        ctx.db.insert("members", {
          identity: "https://local.lendloop.invalid|" + a.subject,
          name: a.name,
          trusted: i === 1,
        }),
      ),
    );
    for (const [name, category, description, index] of samples) {
      const owner = members[index];
      const tool = await ctx.db.insert("tools", {
        owner,
        name,
        category,
        description,
        condition: index === 0 ? "Like new" : "Good",
        removed: false,
      });
      if (name === "Step ladder")
        await ctx.db.insert("loans", {
          tool,
          owner,
          borrower: members[0],
          start: day(-5),
          end: day(-2),
          status: "approved",
        });
      if (name === "Stand mixer")
        await ctx.db.insert("loans", {
          tool,
          owner,
          borrower: members[1],
          start: day(1),
          end: day(3),
          status: "pending",
        });
    }
  },
});
