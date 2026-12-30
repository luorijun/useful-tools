import * as z from "zod"
import { define } from "@/app"
import { linesSchema, splitLines } from "@/tools/_shared"

export default define({
	id: "text/set",
	group: "text",
	title: "集合运算",
	summary: "Compute union, intersection, and set differences on two item lists",
	notes: [
		"Pass multiline strings or JSON string arrays for parameters a and b.",
	],
	input: z.object({
		a: linesSchema.describe(
			"First list (newline-separated string or array of strings)",
		),
		b: linesSchema.describe(
			"Second list (newline-separated string or array of strings)",
		),
		op: z
			.enum(["all", "union", "intersection", "diff", "onlyA", "onlyB"])
			.default("all")
			.describe("Set operation to return"),
		trim: z
			.boolean()
			.default(true)
			.describe("Trim whitespace around each item"),
		skipEmpty: z
			.boolean()
			.default(true)
			.describe("Ignore empty items after trimming"),
	}),
	output: z.union([
		z.object({
			union: z.array(z.string()).describe("All unique items across a and b"),
			intersection: z
				.array(z.string())
				.describe("Items present in both a and b"),
			diff: z.array(z.string()).describe("Symmetric difference"),
			onlyA: z.array(z.string()).describe("Items only in a"),
			onlyB: z.array(z.string()).describe("Items only in b"),
			counts: z
				.object({
					a: z.number().int(),
					b: z.number().int(),
					union: z.number().int(),
					intersection: z.number().int(),
					diff: z.number().int(),
					onlyA: z.number().int(),
					onlyB: z.number().int(),
				})
				.describe("Item counts for each set"),
		}),
		z.object({
			op: z
				.enum(["union", "intersection", "diff", "onlyA", "onlyB"])
				.describe("Selected operation"),
			items: z.array(z.string()).describe("Resulting items"),
			count: z.number().int().describe("Number of resulting items"),
		}),
	]),
	examples: [
		{
			description: "Compute all set operations for two lists",
			params: { a: "a\nb\nc", b: "b\nc\nd", op: "all" },
			output: {
				union: ["a", "b", "c", "d"],
				intersection: ["b", "c"],
				diff: ["a", "d"],
				onlyA: ["a"],
				onlyB: ["d"],
				counts: {
					a: 3,
					b: 3,
					union: 4,
					intersection: 2,
					diff: 2,
					onlyA: 1,
					onlyB: 1,
				},
			},
		},
	],
	execute: ({ a, b, op, trim, skipEmpty }) => {
		const setA = new Set(splitLines(a, { trim, skipEmpty }))
		const setB = new Set(splitLines(b, { trim, skipEmpty }))
		const union = [...new Set([...setA, ...setB])]
		const intersection: string[] = []
		const onlyA: string[] = []
		const onlyB: string[] = []

		for (const item of union) {
			if (!setB.has(item)) {
				onlyA.push(item)
			} else if (!setA.has(item)) {
				onlyB.push(item)
			} else {
				intersection.push(item)
			}
		}
		const diff = [...onlyA, ...onlyB]

		if (op === "all") {
			return {
				union,
				intersection,
				diff,
				onlyA,
				onlyB,
				counts: {
					a: setA.size,
					b: setB.size,
					union: union.length,
					intersection: intersection.length,
					diff: diff.length,
					onlyA: onlyA.length,
					onlyB: onlyB.length,
				},
			}
		}

		const selected: Record<Exclude<typeof op, "all">, string[]> = {
			union,
			intersection,
			diff,
			onlyA,
			onlyB,
		}
		const items = selected[op]
		return { op, items, count: items.length }
	},
})
