import { randomBytes, randomUUID } from "node:crypto"
import * as z from "zod"
import { define } from "@/app"

function generateUuidV7(): string {
	const bytes = randomBytes(16)
	const now = Date.now()
	bytes[0] = Math.floor(now / 0x10000000000) & 0xff
	bytes[1] = Math.floor(now / 0x100000000) & 0xff
	bytes[2] = (now >>> 24) & 0xff
	bytes[3] = (now >>> 16) & 0xff
	bytes[4] = (now >>> 8) & 0xff
	bytes[5] = now & 0xff
	bytes[6] = (bytes[6] & 0x0f) | 0x70
	bytes[8] = (bytes[8] & 0x3f) | 0x80
	const hex = bytes.toString("hex")
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export default define({
	id: "id/uuid",
	group: "id",
	title: "UUID 生成",
	summary: "Generate one or more UUID v4 or v7 identifiers",
	input: z.object({
		version: z
			.enum(["v4", "v7"])
			.default("v4")
			.describe("UUID version (v4 random or v7 time-ordered)"),
		count: z
			.number()
			.int()
			.min(1)
			.max(100)
			.default(1)
			.describe("Number of UUIDs to generate (1-100)"),
	}),
	output: z.string().describe("Newline-separated UUID strings"),
	examples: [
		{
			description: "Generate one UUID v4",
			params: { version: "v4", count: 1 },
		},
		{
			description: "Generate 3 time-ordered UUID v7 values",
			params: { version: "v7", count: 3 },
		},
	],
	execute: ({ version, count }) => {
		const items: string[] = []
		for (let i = 0; i < count; i++) {
			items.push(version === "v7" ? generateUuidV7() : randomUUID())
		}
		return items.join("\n")
	},
})
