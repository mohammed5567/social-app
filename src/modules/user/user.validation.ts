import z from 'zod';
import { isValidObjectId } from 'mongoose';
import { GenderEnum } from './user.types';
import { isObjectId } from '../../utils/validation/validation.utils';


export const generalFields = {
    fullname: z.string().trim().regex(/^\S{2,20}\s\S{2,20}$/, "fullname must be 2 words"),
    email: z.email(),
    phone: z.string().min(10).max(15),
    password: z.string().regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{8,}$/,
        "password must be 8+ chars with upper, lower, number and special char"
    ),
    age: z.number().int().min(13).max(120),
    gender: z.enum(GenderEnum),
    userName: z.string().trim().min(3).max(30),
    bio: z.string().max(300),
    otp: z.string().regex(/^\d{6}$/, "otp must be 6 digits"),
    id: isObjectId()
}


export const signupSchema = {
    body: z.strictObject({
        fullname: generalFields.fullname,
        email: generalFields.email,
        phone: generalFields.phone.optional(),
        password: generalFields.password,
        age: generalFields.age.optional(),
        gender: generalFields.gender,
        userName: generalFields.userName,
        bio: generalFields.bio.optional(),
        confirmPassword: z.string()
    })
        .refine((arg) => arg.password == arg.confirmPassword, {
            error: "password mismatch",
            path: ["confirmPassword"]
        })
}
export type signupData = z.infer<typeof signupSchema.body>



export const loginSchema = {
    body: z.strictObject({
        password: z.string(),
        identifier: z.string()
    })
}
export type loginData = z.infer<typeof loginSchema.body>



export const confirmEmailSchema = {
    body: z.strictObject({
        email: generalFields.email,
        otp: generalFields.otp
    })
}
export type confirmEmailData = z.infer<typeof confirmEmailSchema.body>



export const resendOtpSchema = {
    body: z.strictObject({
        email: generalFields.email
    })
}
export type resendOtpData = z.infer<typeof resendOtpSchema.body>



export const forgetPasswordSchema = resendOtpSchema
export type forgetPasswordData = resendOtpData



export const resetPasswordSchema = {
    body: z.strictObject({
        email: generalFields.email,
        otp: generalFields.otp,
        password: generalFields.password,
        confirmPassword: z.string()
    })
        .refine((arg) => arg.password == arg.confirmPassword, {
            error: "password mismatch",
            path: ["confirmPassword"]
        })
}
export type resetPasswordData = z.infer<typeof resetPasswordSchema.body>



export const updatePasswordSchema = {
    body: z.strictObject({
        oldPassword: z.string(),
        password: generalFields.password,
        confirmPassword: z.string()
    })
        .refine((arg) => arg.password == arg.confirmPassword, {
            error: "password mismatch",
            path: ["confirmPassword"]
        })
        .refine((arg) => arg.password != arg.oldPassword, {
            error: "new password must be different from old password",
            path: ["password"]
        })
}
export type updatePasswordData = z.infer<typeof updatePasswordSchema.body>



export const updateProfileSchema = {
    body: z.strictObject({
        fullname: generalFields.fullname.optional(),
        phone: generalFields.phone.optional(),
        age: generalFields.age.optional(),
        gender: generalFields.gender.optional(),
        userName: generalFields.userName.optional(),
        bio: generalFields.bio.optional()
    })
        .refine((arg) => Object.keys(arg).length > 0, {
            error: "at least one field is required"
        })
}
export type updateProfileData = z.infer<typeof updateProfileSchema.body>



export const logoutSchema = {
    body: z.strictObject({
        flag: z.enum(["current", "all"]).default("current")
    })
}
export type logoutData = z.infer<typeof logoutSchema.body>



export const shareProfileSchema = {
    params: z.strictObject({
        userId: generalFields.id
    })
}



export const sendFriendRequestSchema = {
    body: z.strictObject({
        to: isObjectId()
    })
}
export type sendFriendRequestData = z.infer<typeof sendFriendRequestSchema.body>

