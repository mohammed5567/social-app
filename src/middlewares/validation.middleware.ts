import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { BadRequestException } from "../utils/errorHandling/error.class";


type RequestKey = "body" | "params" | "query"
export type ValidationSchema = Partial<Record<RequestKey, ZodType>>


export const validation = (schema: ValidationSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const errors: { key: RequestKey, path: PropertyKey[], message: string }[] = []

        for (const key of Object.keys(schema) as RequestKey[]) {
            const result = schema[key]!.safeParse(req[key] ?? {})
            if (!result.success) {
                for (const issue of result.error.issues) {
                    errors.push({ key, path: issue.path, message: issue.message })
                }
                continue
            }
            // req.query is a read-only getter in express 5
            if (key == "body") {
                req.body = result.data
            }
        }

        if (errors.length) {
            throw new BadRequestException("validation error", errors)
        }
        next()
    }
}
