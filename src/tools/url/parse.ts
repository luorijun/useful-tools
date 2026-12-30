import * as z from "zod"
import { define, ToolInputError } from "@/app"

export default define({
	id: "url/parse",
	group: "dev",
	title: "URL 解析",
	summary: "Parse a URL into components and structured query parameters",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Absolute URL string to parse"),
	}),
	output: z.object({
		href: z.string().describe("Normalized full URL"),
		origin: z.string().describe("Origin (scheme, host, port)"),
		protocol: z.string().describe("Protocol scheme with trailing ':'"),
		username: z.string().describe("Username component"),
		password: z.string().describe("Password component"),
		host: z.string().describe("Hostname and port"),
		hostname: z.string().describe("Hostname without port"),
		port: z.string().describe("Port string or empty"),
		pathname: z.string().describe("URL path"),
		search: z.string().describe("Raw query string including '?'"),
		query: z
			.record(z.string(), z.union([z.string(), z.array(z.string())]))
			.describe("Parsed query parameters"),
		hash: z.string().describe("Fragment identifier including '#'"),
	}),
	examples: [
		{
			description: "Parse a URL with repeated query parameters",
			params: {
				input: "https://example.com:8443/v1/items?tag=a&tag=b#top",
			},
		},
	],
	execute: ({ input }) => {
		let parsed: URL
		try {
			parsed = new URL(input)
		} catch {
			throw new ToolInputError("Invalid URL")
		}

		const grouped = new Map<string, string[]>()
		for (const [key, value] of parsed.searchParams.entries()) {
			const list = grouped.get(key)
			if (list) list.push(value)
			else grouped.set(key, [value])
		}
		const queryEntries: Array<[string, string | string[]]> = []
		for (const [key, values] of grouped.entries()) {
			queryEntries.push([key, values.length === 1 ? values[0] : values])
		}

		return {
			href: parsed.href,
			origin: parsed.origin,
			protocol: parsed.protocol,
			username: parsed.username,
			password: parsed.password,
			host: parsed.host,
			hostname: parsed.hostname,
			port: parsed.port,
			pathname: parsed.pathname,
			search: parsed.search,
			query: Object.fromEntries(queryEntries),
			hash: parsed.hash,
		}
	},
})
