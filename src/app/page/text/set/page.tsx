"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/Button"
import { InputText } from "@/components/form/InputText"
import { Page } from "@/components/page/Page"

interface SetAllResponse {
	union: string[]
	intersection: string[]
	diff: string[]
	onlyA: string[]
	onlyB: string[]
}

export default function TextSetPage() {
	const [textA, setTextA] = useState("")
	const listA = useMemo(
		() =>
			textA
				.split(/\r?\n/)
				.map(v => v.trim())
				.filter(Boolean),
		[textA],
	)

	const [textB, setTextB] = useState("")
	const listB = useMemo(
		() =>
			textB
				.split(/\r?\n/)
				.map(v => v.trim())
				.filter(Boolean),
		[textB],
	)

	const [result, setResult] = useState<SetAllResponse>({
		union: [],
		intersection: [],
		diff: [],
		onlyA: [],
		onlyB: [],
	})
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState("")

	const calculate = async () => {
		setError("")
		setLoading(true)
		try {
			const response = await fetch("/api/text/set", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ a: textA, b: textB, op: "all" }),
			})
			if (!response.ok) {
				const body = (await response.json()) as { error?: string }
				setError(body.error ?? "计算失败")
				return
			}
			setResult((await response.json()) as SetAllResponse)
		} catch (err) {
			setError(err instanceof Error ? err.message : "计算失败")
		} finally {
			setLoading(false)
		}
	}

	return (
		<Page title="集合运算" classNames={{ main: "overflow-auto" }}>
			<div className="flex flex-col py-6 gap-6">
				<div className="flex items-center justify-between gap-4 border p-3 bg-muted/20 text-sm">
					<span className="text-muted-foreground">
						按行计算两段文本的并集、交集、对称差集与独有项
					</span>
					<a
						href="/api/text/set?help"
						target="_blank"
						rel="noreferrer"
						className="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors shrink-0"
					>
						API 文档
					</a>
				</div>

				{/* 输入 */}
				<div className="flex gap-4">
					<InputText
						name="textA"
						label={`文本一（${listA.length} 行）`}
						multiline={10}
						value={textA}
						onChange={v => setTextA(v ?? "")}
					/>
					<InputText
						name="textB"
						label={`文本二（${listB.length} 行）`}
						multiline={10}
						value={textB}
						onChange={v => setTextB(v ?? "")}
					/>
				</div>

				{/* 操作 */}
				<div className="flex flex-col gap-3">
					<Button type="primary" wait={loading} onClick={calculate}>
						计算
					</Button>
					{error && (
						<div className="text-red-600 text-sm bg-red-50 border border-red-200 p-3">
							{error}
						</div>
					)}
				</div>

				{/* 结果 */}
				<div className="flex gap-4">
					<InputText
						name="union"
						label={`并集（${result.union.length} 行）`}
						multiline={10}
						value={result.union.join("\n")}
						readonly
					/>
					<InputText
						name="intersection"
						label={`交集（${result.intersection.length} 行）`}
						multiline={10}
						value={result.intersection.join("\n")}
						readonly
					/>
					<InputText
						name="difference"
						label={`对称差集（${result.diff.length} 行）`}
						multiline={10}
						value={result.diff.join("\n")}
						readonly
					/>
				</div>
				<div className="flex gap-4">
					<InputText
						name="onlyA"
						label={`仅文本一有（${result.onlyA.length} 行）`}
						multiline={10}
						value={result.onlyA.join("\n")}
						readonly
					/>
					<InputText
						name="onlyB"
						label={`仅文本二有（${result.onlyB.length} 行）`}
						multiline={10}
						value={result.onlyB.join("\n")}
						readonly
					/>
				</div>
			</div>
		</Page>
	)
}
