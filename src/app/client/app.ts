interface ApiIssue {
	field: string
	message: string
}

interface ApiErrorBody {
	error?: string
	issues?: ApiIssue[]
	hint?: string
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const encoder = new TextEncoder()

for (const input of document.querySelectorAll<HTMLInputElement>(
	"[data-filter-input]",
)) {
	const target = input.dataset.filterInput
	if (!target) continue
	const items = [
		...document.querySelectorAll<HTMLElement>(`[data-filter-item="${target}"]`),
	]
	const groups = [
		...document.querySelectorAll<HTMLElement>(
			`[data-filter-group="${target}"]`,
		),
	]
	const empty = document.querySelector<HTMLElement>(
		`[data-filter-empty="${target}"]`,
	)

	input.addEventListener("input", () => {
		const needle = input.value.trim().toLowerCase()
		let visible = 0
		for (const item of items) {
			const match = !needle || (item.dataset.q ?? "").includes(needle)
			item.hidden = !match
			if (match) visible++
		}
		for (const group of groups) {
			const anyShown = group.querySelector(
				`[data-filter-item="${target}"]:not([hidden])`,
			)
			group.hidden = !anyShown
		}
		if (empty) empty.hidden = visible > 0
	})
}

const navToggle = document.querySelector<HTMLButtonElement>("[data-nav-toggle]")
const navDrawer = document.querySelector<HTMLElement>("[data-nav-drawer]")
if (navToggle && navDrawer) {
	navToggle.addEventListener("click", () => {
		const open = navDrawer.classList.toggle("flex")
		navDrawer.classList.toggle("hidden", !open)
		navToggle.setAttribute("aria-expanded", open ? "true" : "false")
	})
}

const form = document.querySelector<HTMLFormElement>("[data-tool-form]")
if (form) {
	const { toolId = "", outputType = "text", origin = "" } = form.dataset
	const controls = [
		...form.querySelectorAll<FormControl>("input, select, textarea"),
	].filter(el => el.name.length > 0)
	const submitBtn = form.querySelector<HTMLButtonElement>("[data-submit-btn]")
	const copyResultBtn = form.querySelector<HTMLButtonElement>(
		'[data-copy-target="result"]',
	)
	const errorBox = document.querySelector<HTMLElement>("[data-error-box]")
	const errorMsg = document.querySelector<HTMLElement>("[data-error-message]")
	const errorIssues = document.querySelector<HTMLElement>("[data-error-issues]")
	const errorHint = document.querySelector<HTMLElement>("[data-error-hint]")
	const outputBox = document.querySelector<HTMLElement>("[data-output-box]")
	const getLink = document.querySelector<HTMLAnchorElement>("[data-get-link]")
	const curlCode = document.querySelector<HTMLElement>("[data-curl-code]")

	let lastOutput: string | null = null
	let copyTimer: ReturnType<typeof setTimeout> | undefined
	let activeCopyBtn: HTMLButtonElement | null = null

	const buildPayload = (): Record<string, unknown> => {
		const payload: Record<string, unknown> = {}
		for (const el of controls) {
			if (el instanceof HTMLInputElement && el.type === "checkbox") {
				payload[el.name] = el.checked
			} else if (el instanceof HTMLInputElement && el.type === "number") {
				if (el.value.trim() !== "") payload[el.name] = Number(el.value)
			} else {
				payload[el.name] = el.value
			}
		}
		return payload
	}

	const syncPreview = () => {
		const payload = buildPayload()
		for (const el of controls) {
			if (!(el instanceof HTMLTextAreaElement)) continue
			const stats = form.querySelector<HTMLElement>(
				`[data-stats-for="${el.name}"]`,
			)
			if (!stats) continue
			const lines = el.value.length === 0 ? 0 : el.value.split(/\r?\n/).length
			const bytes = encoder.encode(el.value).byteLength
			stats.textContent = `${lines} 行 · ${bytes} B`
		}
		if (getLink) {
			const search = new URLSearchParams()
			for (const [k, v] of Object.entries(payload)) {
				if (v !== undefined) search.append(k, String(v))
			}
			const qs = search.toString()
			const href = qs ? `/${toolId}?${qs}` : `/${toolId}`
			getLink.href = href
			getLink.textContent = href
		}
		if (curlCode) {
			const body = JSON.stringify(payload).replaceAll("'", "'\\''")
			curlCode.textContent = `curl -sS -X POST "${origin}/${toolId}" -H "Content-Type: application/json" -d '${body}'`
		}
	}

	const renderOutput = (value: string | null) => {
		lastOutput = value
		if (copyResultBtn) copyResultBtn.disabled = !value
		if (!outputBox) return
		outputBox.replaceChildren()
		if (value === null) {
			const span = document.createElement("span")
			span.className = "text-muted-foreground"
			span.textContent = "运行后结果将显示在这里"
			outputBox.append(span)
		} else if (value === "") {
			const span = document.createElement("span")
			span.className = "text-muted-foreground"
			span.textContent = "(空输出)"
			outputBox.append(span)
		} else {
			outputBox.textContent = value
		}
	}

	const showError = (message: string, issues?: ApiIssue[], hint?: string) => {
		if (!errorBox || !errorMsg || !errorIssues || !errorHint) return
		errorMsg.textContent = message
		errorIssues.replaceChildren()
		if (Array.isArray(issues) && issues.length > 0) {
			for (const issue of issues) {
				const li = document.createElement("li")
				const code = document.createElement("code")
				code.textContent = issue.field
				li.append(code, `: ${issue.message}`)
				errorIssues.append(li)
			}
			errorIssues.hidden = false
		} else {
			errorIssues.hidden = true
		}
		if (hint) {
			errorHint.textContent = hint
			errorHint.hidden = false
		} else {
			errorHint.textContent = ""
			errorHint.hidden = true
		}
		errorBox.hidden = false
	}

	const hideError = () => {
		if (errorBox) errorBox.hidden = true
	}

	const resetControls = () => {
		for (const el of controls) {
			if (el instanceof HTMLInputElement && el.type === "checkbox") {
				el.checked = el.defaultChecked
			} else if (el instanceof HTMLSelectElement) {
				for (const opt of el.options) opt.selected = opt.defaultSelected
			} else {
				el.value = el.defaultValue
			}
		}
	}

	form.addEventListener("input", syncPreview)
	form.addEventListener("change", syncPreview)
	form.addEventListener("reset", () => {
		queueMicrotask(() => {
			renderOutput(null)
			hideError()
			syncPreview()
		})
	})

	for (const btn of form.querySelectorAll<HTMLButtonElement>(
		"[data-example]",
	)) {
		btn.addEventListener("click", () => {
			const params = JSON.parse(btn.dataset.example ?? "{}") as Record<
				string,
				unknown
			>
			resetControls()
			for (const [key, val] of Object.entries(params)) {
				const el = form.elements.namedItem(key)
				if (el instanceof HTMLInputElement && el.type === "checkbox") {
					el.checked = Boolean(val)
				} else if (
					el instanceof HTMLInputElement ||
					el instanceof HTMLSelectElement ||
					el instanceof HTMLTextAreaElement
				) {
					el.value = Array.isArray(val)
						? val.join("\n")
						: val !== undefined
							? String(val)
							: ""
				}
			}
			hideError()
			syncPreview()
		})
	}

	for (const btn of form.querySelectorAll<HTMLButtonElement>(
		"[data-preset-for]",
	)) {
		btn.addEventListener("click", () => {
			const targetName = btn.dataset.presetFor
			if (!targetName) return
			const el = form.elements.namedItem(targetName)
			if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
				el.value = btn.dataset.presetValue ?? ""
				syncPreview()
			}
		})
	}

	form.addEventListener("submit", async event => {
		event.preventDefault()
		if (submitBtn) submitBtn.disabled = true
		hideError()
		try {
			const res = await fetch(`/${toolId}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(buildPayload()),
			})
			if (!res.ok) {
				let body: ApiErrorBody = {}
				try {
					body = (await res.json()) as ApiErrorBody
				} catch {
					body = { error: res.statusText || "请求失败" }
				}
				showError(body.error ?? "请求失败", body.issues, body.hint)
				renderOutput(null)
				return
			}
			const text =
				outputType === "json"
					? JSON.stringify(await res.json(), null, 2)
					: await res.text()
			renderOutput(text)
		} catch (err) {
			showError(err instanceof Error ? err.message : "请求失败")
			renderOutput(null)
		} finally {
			if (submitBtn) submitBtn.disabled = false
		}
	})

	for (const btn of document.querySelectorAll<HTMLButtonElement>(
		"[data-copy-target]",
	)) {
		const defaultLabel = btn.textContent ?? ""
		btn.dataset.defaultLabel = defaultLabel
		btn.addEventListener("click", async () => {
			const text =
				btn.dataset.copyTarget === "result"
					? lastOutput
					: (curlCode?.textContent ?? "")
			if (!text) return
			try {
				await navigator.clipboard.writeText(text)
				clearTimeout(copyTimer)
				if (activeCopyBtn && activeCopyBtn !== btn) {
					activeCopyBtn.textContent = activeCopyBtn.dataset.defaultLabel ?? ""
				}
				activeCopyBtn = btn
				btn.textContent = btn.dataset.copiedLabel ?? defaultLabel
				copyTimer = setTimeout(() => {
					btn.textContent = defaultLabel
					activeCopyBtn = null
				}, 1500)
			} catch {
				// Ignore clipboard failures in restricted contexts
			}
		})
	}
}
