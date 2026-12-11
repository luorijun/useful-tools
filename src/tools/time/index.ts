import { format as formatDateFns, parse as parseDateFns } from "date-fns"
import * as z from "zod"
import {
	type AnyToolDefinition,
	defineTool,
	linesSchema,
	splitLines,
	ToolInputError,
} from "@/tools/types"

interface ZonedParts {
	year: number
	month: number
	day: number
	hour: number
	minute: number
	second: number
	ms: number
	offset: string
	offsetMs: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function getFormatter(tz: string): Intl.DateTimeFormat {
	let fmt = formatters.get(tz)
	if (!fmt) {
		try {
			fmt = new Intl.DateTimeFormat("en-US", {
				timeZone: tz,
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				second: "2-digit",
				fractionalSecondDigits: 3,
				hourCycle: "h23",
				timeZoneName: "longOffset",
			})
		} catch {
			throw new ToolInputError(`Invalid time zone: ${tz}`)
		}
		formatters.set(tz, fmt)
	}
	return fmt
}

function parseOffsetToMs(rawOffset: string): { offset: string; ms: number } {
	if (rawOffset === "GMT" || rawOffset === "UTC") {
		return { offset: "+00:00", ms: 0 }
	}
	const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(rawOffset)
	if (!match) {
		return { offset: "+00:00", ms: 0 }
	}
	const sign = match[1] === "-" ? -1 : 1
	const hours = Number(match[2])
	const minutes = Number(match[3])
	return {
		offset: `${match[1]}${match[2]}:${match[3]}`,
		ms: sign * (hours * 60 + minutes) * 60_000,
	}
}

function getZonedParts(date: Date, tz: string): ZonedParts {
	const fmt = getFormatter(tz)
	const map: Record<string, string> = {}
	for (const part of fmt.formatToParts(date)) {
		if (part.type !== "literal") {
			map[part.type] = part.value
		}
	}
	const hourNum = map.hour === "24" ? 0 : Number(map.hour)
	const { offset, ms: offsetMs } = parseOffsetToMs(map.timeZoneName ?? "GMT")
	return {
		year: Number(map.year),
		month: Number(map.month),
		day: Number(map.day),
		hour: hourNum,
		minute: Number(map.minute),
		second: Number(map.second),
		ms: Number(map.fractionalSecond ?? "0"),
		offset,
		offsetMs,
	}
}

function pad2(n: number): string {
	return String(n).padStart(2, "0")
}

function pad3(n: number): string {
	return String(n).padStart(3, "0")
}

function pad4(n: number): string {
	return String(n).padStart(4, "0")
}

function isUtcZone(tz: string): boolean {
	const upper = tz.toUpperCase()
	return upper === "UTC" || upper === "ETC/UTC" || upper === "Z"
}

function formatInTimeZone(date: Date, fmt: string, tz: string): string {
	getFormatter(tz)
	if (fmt === "unix") {
		return String(Math.floor(date.getTime() / 1000))
	}
	if (fmt === "unix_ms") {
		return String(date.getTime())
	}

	const parts = getZonedParts(date, tz)
	if (fmt === "iso") {
		const suffix = isUtcZone(tz) ? "Z" : parts.offset
		return `${pad4(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}.${pad3(parts.ms)}${suffix}`
	}

	const wallDate = new Date(
		parts.year,
		parts.month - 1,
		parts.day,
		parts.hour,
		parts.minute,
		parts.second,
		parts.ms,
	)
	try {
		return formatDateFns(wallDate, fmt)
	} catch {
		throw new ToolInputError(`Invalid output format pattern: ${fmt}`)
	}
}

const NAIVE_DATETIME_RE =
	/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/

function resolveWallClockInTz(
	year: number,
	monthIndex: number,
	day: number,
	hour: number,
	minute: number,
	second: number,
	ms: number,
	tz: string,
): Date {
	const utcGuess = Date.UTC(year, monthIndex, day, hour, minute, second, ms)
	const offset1 = getZonedParts(new Date(utcGuess), tz).offsetMs
	const t1 = utcGuess - offset1
	const offset2 = getZonedParts(new Date(t1), tz).offsetMs
	return new Date(utcGuess - offset2)
}

function parseInputDate(raw: string, fromFmt: string, tz: string): Date {
	const trimmed = raw.trim()
	getFormatter(tz)

	if (fromFmt === "unix") {
		const num = Number(trimmed)
		if (trimmed.length === 0 || !Number.isFinite(num)) {
			throw new ToolInputError(`Invalid Unix timestamp (seconds): ${raw}`)
		}
		return new Date(num * 1000)
	}

	if (fromFmt === "unix_ms") {
		const num = Number(trimmed)
		if (trimmed.length === 0 || !Number.isFinite(num)) {
			throw new ToolInputError(`Invalid Unix timestamp (milliseconds): ${raw}`)
		}
		return new Date(num)
	}

	if (fromFmt === "auto") {
		if (/^-?\d+$/.test(trimmed)) {
			const num = Number(trimmed)
			if (!Number.isFinite(num)) {
				throw new ToolInputError(`Invalid timestamp: ${raw}`)
			}
			return Math.abs(num) >= 1e11 ? new Date(num) : new Date(num * 1000)
		}

		const naiveMatch = NAIVE_DATETIME_RE.exec(trimmed)
		if (naiveMatch) {
			const year = Number(naiveMatch[1])
			const month = Number(naiveMatch[2])
			const day = Number(naiveMatch[3])
			const hour = Number(naiveMatch[4])
			const minute = Number(naiveMatch[5])
			const second = Number(naiveMatch[6] ?? "0")
			const ms = Number((naiveMatch[7] ?? "0").padEnd(3, "0"))
			const candidate = resolveWallClockInTz(
				year,
				month - 1,
				day,
				hour,
				minute,
				second,
				ms,
				tz,
			)
			const check = getZonedParts(candidate, tz)
			if (
				check.year !== year ||
				check.month !== month ||
				check.day !== day ||
				check.hour !== hour ||
				check.minute !== minute ||
				check.second !== second
			) {
				throw new ToolInputError(`Invalid date/time: ${raw}`)
			}
			return candidate
		}

		const parsed = new Date(trimmed)
		if (Number.isNaN(parsed.getTime())) {
			throw new ToolInputError(`Unable to parse date/time: ${raw}`)
		}
		return parsed
	}

	const nowParts = getZonedParts(new Date(), tz)
	const refWall = new Date(
		nowParts.year,
		nowParts.month - 1,
		nowParts.day,
		0,
		0,
		0,
		0,
	)
	let parsedLocal: Date
	try {
		parsedLocal = parseDateFns(trimmed, fromFmt, refWall)
	} catch {
		throw new ToolInputError(`Invalid input format pattern: ${fromFmt}`)
	}
	if (Number.isNaN(parsedLocal.getTime())) {
		throw new ToolInputError(
			`Value "${raw}" does not match format "${fromFmt}"`,
		)
	}
	return resolveWallClockInTz(
		parsedLocal.getFullYear(),
		parsedLocal.getMonth(),
		parsedLocal.getDate(),
		parsedLocal.getHours(),
		parsedLocal.getMinutes(),
		parsedLocal.getSeconds(),
		parsedLocal.getMilliseconds(),
		tz,
	)
}

export const timeTools: AnyToolDefinition[] = [
	defineTool({
		id: "time/now",
		group: "time",
		title: "当前时间",
		summary: "Get the current time in a given format and time zone",
		outputType: "text",
		inputSchema: z.object({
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
	}),

	defineTool({
		id: "time/convert",
		group: "time",
		title: "时间格式转换",
		summary: "Convert one or more timestamps/date strings between formats",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: linesSchema.describe(
				"One or more timestamps/date strings (newline-separated or array)",
			),
			from: z
				.string()
				.default("auto")
				.describe(
					"Input format: auto, unix, unix_ms, or date-fns pattern (e.g. yyyy-MM-dd HH:mm:ss)",
				)
				.meta({
					examples: [
						"auto",
						"unix",
						"unix_ms",
						"yyyy-MM-dd HH:mm:ss",
						"yyyy/MM/dd HH:mm:ss",
					],
				}),
			to: z
				.string()
				.default("iso")
				.describe("Output format: iso, unix, unix_ms, or date-fns pattern")
				.meta({
					examples: [
						"iso",
						"unix",
						"unix_ms",
						"yyyy-MM-dd HH:mm:ss",
						"yyyy/MM/dd HH:mm:ss",
					],
				}),
			tz: z
				.string()
				.default("UTC")
				.describe("IANA time zone for parsing naive inputs and formatting")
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
		examples: [
			{
				description: "Convert Unix timestamp to Asia/Shanghai datetime",
				params: {
					input: "1700000000",
					from: "unix",
					to: "yyyy-MM-dd HH:mm:ss",
					tz: "Asia/Shanghai",
				},
				output: "2023-11-15 06:13:20",
			},
		],
		execute: ({ input, from, to, tz }) => {
			const lines = splitLines(input, { trim: true, skipEmpty: true })
			if (lines.length === 0) {
				throw new ToolInputError("Input must contain at least one timestamp")
			}
			return lines
				.map(line => formatInTimeZone(parseInputDate(line, from, tz), to, tz))
				.join("\n")
		},
	}),

	defineTool({
		id: "time/diff",
		group: "time",
		title: "时间差计算",
		summary: "Calculate the elapsed duration between two timestamps",
		outputType: "json",
		inputSchema: z.object({
			from: z
				.string()
				.describe("Start timestamp or date string (auto-parsed in UTC)"),
			to: z
				.string()
				.describe("End timestamp or date string (auto-parsed in UTC)"),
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

			return {
				ms,
				seconds: ms / 1000,
				minutes: ms / 60_000,
				hours: ms / 3_600_000,
				days: ms / 86_400_000,
				breakdown: {
					sign: ms < 0 ? -1 : ms > 0 ? 1 : 0,
					days,
					hours,
					minutes,
					seconds,
					ms: remMs,
				},
			}
		},
	}),
]
