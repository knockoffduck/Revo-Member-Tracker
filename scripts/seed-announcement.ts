import { announcementExists, createAnnouncementDb } from "../src/lib/server/tracker-db";

const title = "Welcome to the new Updates Tab!";

async function seed() {
  console.log("Seeding announcement...");
  try {
    if (await announcementExists(title)) {
      console.log("Announcement already exists; skipping.");
      return;
    }
    await createAnnouncementDb({
      title,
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
    process.exitCode = 1;
  }
}

seed();
