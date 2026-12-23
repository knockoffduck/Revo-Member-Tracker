import { createAnnouncementDb } from "../src/lib/server/tracker-db";

async function seed() {
  console.log("Seeding announcement...");
  try {
    await createAnnouncementDb({
      title: "Welcome to the new Updates Tab!",
      content: `
# Welcome!

We are excited to introduce the **Updates** tab. Here you will find:

- Feature announcements
- Bug fixes
- Maintenance schedules
- And more!

Stay tuned for more updates.
      `,
      category: "feature",
      status: "published",
    });
    console.log("Announcement seeded successfully!");
  } catch (error) {
    console.error("Error seeding announcement:", error);
  }
  process.exit(0);
}

seed();
