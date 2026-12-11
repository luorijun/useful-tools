export interface ApiIssue {
	field: string
	message: string
}

export interface ApiErrorResponse {
	error: string
	issues?: ApiIssue[]
	hint?: string
	docs: string
	page?: string
}
