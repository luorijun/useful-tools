import * as z from "zod"
import { define } from "@/app"
import { formatInTimeZone } from "@/tools/time/_shared"

export default define({
	id: "time/now",
	group: "time",
	title: "当前时间",
	summary: "Get the current time in a given format and time zone",
	input: z.object({
		format: z
			.string()
			.default("iso")
			.describe(
				"Output format: iso, unix, unix_ms, or date-fns pattern (e.g. yyyy-MM-dd HH:mm:ss)",
			)
			.meta({
				examples: ["iso", "unix", "unix_ms", "yyyy-MM-dd HH:mm:ss"],
			}),
		tz: z
			.string()
			.default("UTC")
			.describe("IANA time zone name (e.g. UTC, Asia/Shanghai)")
			.meta({
				examples: [
					"UTC",
					"Asia/Shanghai",
					"America/New_York",
					"Europe/London",
					"Asia/Tokyo",
				],
			}),
	}),
	output: z.string().describe("Formatted current timestamp"),
	examples: [
		{
			description: "Get current ISO-8601 UTC timestamp",
			params: { format: "iso", tz: "UTC" },
		},
		{
			description: "Get current Unix seconds",
			params: { format: "unix", tz: "UTC" },
		},
	],
	execute: ({ format, tz }) => formatInTimeZone(new Date(), format, tz),
})
