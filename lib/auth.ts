import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/app/db/database"; // your drizzle instance
import { nextCookies } from "better-auth/next-js";
import { account, session, user, verification } from "@/app/db/schema";

export const auth = betterAuth({
	database: drizzleAdapter(db, {
		provider: "pg",
		schema: {
			user,
			session,
			account,
			verification,
		},
	}),
	emailAndPassword: {
		enabled: true,
		changeEmail: {
			enabled: true,
		}
	},
	user: {
		additionalFields: {
			isAdmin: {
                input: false,
                defaultValue: false,
				type: "boolean",
			},
		},
		changeEmail: {
			enabled: true,
			updateEmailWithoutVerification: true,
		},
		deleteUser: {
			enabled: true,
		},
	},
	plugins: [nextCookies()],
});
