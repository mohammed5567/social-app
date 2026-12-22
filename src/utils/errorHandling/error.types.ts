export interface IError extends Error {
    statusCode: number
    details?: unknown
}