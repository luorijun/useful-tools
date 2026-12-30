import * as z from "zod"
import { define } from "@/app"
import { parseInputDate } from "@/tools/time/_shared"

export default define({
	id: "time/diff",
	group: "time",
	title: "时间差计算",
	summary: "Calculate the elapsed duration between two timestamps",
	input: z.object({
		from: z
			.string()
			.describe("Start timestamp or date string (auto-parsed in UTC)"),
		to: z
			.string()
			.describe("End timestamp or date string (auto-parsed in UTC)"),
	}),
	output: z.object({
		ms: z.number().describe("Signed duration in milliseconds"),
		seconds: z.number().describe("Signed duration in seconds"),
		minutes: z.number().describe("Signed duration in minutes"),
		hours: z.number().describe("Signed duration in hours"),
		days: z.number().describe("Signed duration in days"),
		breakdown: z
			.object({
				sign: z
					.union([z.literal(-1), z.literal(0), z.literal(1)])
					.describe("Direction sign (-1, 0, or 1)"),
				days: z.number().int().describe("Whole days"),
				hours: z.number().int().describe("Remaining hours (0-23)"),
				minutes: z.number().int().describe("Remaining minutes (0-59)"),
				seconds: z.number().int().describe("Remaining seconds (0-59)"),
				ms: z.number().int().describe("Remaining milliseconds (0-999)"),
			})
			.describe("Absolute duration broken down into components"),
	}),
	examples: [
		{
			description: "Compute difference between two ISO timestamps",
			params: {
				from: "2026-01-01T00:00:00Z",
				to: "2026-01-02T03:04:05.500Z",
			},
			output: {
				ms: 97445500,
				seconds: 97445.5,
				minutes: 1624.0916666666667,
				hours: 27.068194444444444,
				days: 1.127841435185185,
				breakdown: {
					sign: 1,
					days: 1,
					hours: 3,
					minutes: 4,
					seconds: 5,
					ms: 500,
				},
			},
		},
	],
	execute: ({ from, to }) => {
		const fromDate = parseInputDate(from, "auto", "UTC")
		const toDate = parseInputDate(to, "auto", "UTC")
		const ms = toDate.getTime() - fromDate.getTime()
		const abs = Math.abs(ms)
		const days = Math.floor(abs / 86_400_000)
		const rem1 = abs % 86_400_000
		const hours = Math.floor(rem1 / 3_600_000)
		const rem2 = rem1 % 3_600_000
		const minutes = Math.floor(rem2 / 60_000)
		const rem3 = rem2 % 60_000
		const seconds = Math.floor(rem3 / 1000)
		const remMs = rem3 % 1000
		const sign: -1 | 0 | 1 = ms < 0 ? -1 : ms > 0 ? 1 : 0

		return {
			ms,
			seconds: ms / 1000,
			minutes: ms / 60_000,
			hours: ms / 3_600_000,
			days: ms / 86_400_000,
			breakdown: {
				sign,
				days,
				hours,
				minutes,
				seconds,
				ms: remMs,
			},
		}
	},
})
