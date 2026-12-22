import { isValidObjectId } from "mongoose"
import z from "zod"


export const isObjectId = () => {
    return z.string().refine((value) => isValidObjectId(value), "in-valid id")
}