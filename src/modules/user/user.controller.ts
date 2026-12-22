import { Router } from "express";
import { successRes } from "../../utils/success.res";
import { userServices } from "./user.services";
import { auth, refreshAuth } from "../../middlewares/auth.middleware";
import { validation } from "../../middlewares/validation.middleware";
import { HUser } from "./user.types";
import { StorageTypeEnum, uploadFile } from "../../utils/multer/uploadFile";
import { BadRequestException } from "../../utils/errorHandling/error.class";
import {
    confirmEmailSchema,
    forgetPasswordSchema,
    loginSchema,
    logoutSchema,
    resendOtpSchema,
    resetPasswordSchema,
    sendFriendRequestSchema,
    shareProfileSchema,
    signupSchema,
    updatePasswordSchema,
    updateProfileSchema,

} from "./user.validation";
import { Types } from "mongoose";
const router = Router()



export const routes = {
    base: "/users",
    signup: "/signup",                          // POST
    confirmEmail: "/confirm-email",             // POST
    resendConfirmEmail: "/resend-confirm-email",// POST
    login: "/login",                            // POST
    refreshToken: "/refresh-token",             // POST  (Bearer refresh token)
    logout: "/logout",                          // POST
    forgetPassword: "/forget-password",         // POST
    resetPassword: "/reset-password",           // PATCH
    profile: "/me",                             // GET | PATCH | DELETE
    updatePassword: "/me/password",             // PATCH
    profileImage: "/profile-image",             // PATCH
    shareProfile: "/profile/:userId",           // GET,
    presigned: "/presigned",
    sendFriendRequest: "/friend-request",        // POST
    listFriendRequest: "/friend-request",        // GET
    friendReqRes: "/friend-request",              // PATCH
}




router.get("/", (req, res) => {

    res.json({ msg: "user module" })
})

// ---------------------------------- auth ----------------------------------

router.post(routes.signup, validation(signupSchema), successRes(async (req, res) => {
    const { data } = await userServices.signupService(req.body)
    return {
        data,
        status: 201,
        msg: "user created, check your email to confirm your account"
    }
}))


router.post(routes.confirmEmail, validation(confirmEmailSchema), successRes(async (req, res) => {
    const { data } = await userServices.confirmEmailService(req.body)
    return {
        data,
        msg: "email confirmed"
    }
}))


router.post(routes.resendConfirmEmail, validation(resendOtpSchema), successRes(async (req, res) => {
    const { data } = await userServices.resendConfirmEmailService(req.body)
    return {
        data,
        msg: "otp sent"
    }
}))


router.post(routes.login, validation(loginSchema), successRes(async (req, res) => {
    const { identifier, password } = req.body
    const { data } = await userServices.loginService({ identifier, password })
    return {
        data
    }
})
)


router.post(routes.refreshToken, refreshAuth, successRes(async (req, res) => {
    const { data } = await userServices.refreshTokenService(req.user as HUser, req.jti as string)
    return {
        data
    }
}))


router.post(routes.logout, auth, validation(logoutSchema), successRes(async (req, res) => {
    const { data } = await userServices.logoutService(req.user as HUser, req.jti as string, req.body)
    return {
        data,
        msg: "logged out"
    }
}))


router.post(routes.forgetPassword, validation(forgetPasswordSchema), successRes(async (req, res) => {
    const { data } = await userServices.forgetPasswordService(req.body)
    return {
        data,
        msg: "otp sent"
    }
}))


router.patch(routes.resetPassword, validation(resetPasswordSchema), successRes(async (req, res) => {
    const { data } = await userServices.resetPasswordService(req.body)
    return {
        data,
        msg: "password reset, login again"
    }
}))

// ---------------------------------- profile ----------------------------------

//fullname, email, password, gender, phone, bio, age, userName
router.get(routes.profile, auth, successRes(async (req, res) => {

    const { user } = req

    return {
        data: user as Object
    }
}))


router.patch(routes.profile, auth, validation(updateProfileSchema), successRes(async (req, res) => {
    const { data } = await userServices.updateProfileService(req.user as HUser, req.body)
    return {
        data
    }
}))


router.delete(routes.profile, auth, successRes(async (req, res) => {
    const { data } = await userServices.deleteAccountService(req.user as HUser)
    return {
        data,
        msg: "account deleted"
    }
}))


router.patch(routes.updatePassword, auth, validation(updatePasswordSchema), successRes(async (req, res) => {
    const { data } = await userServices.updatePasswordService(req.user as HUser, req.jti as string, req.body)
    return {
        data,
        msg: "password updated, other devices logged out"
    }
}))


router.patch(
    routes.profileImage,
    auth,
    uploadFile({ storageType: StorageTypeEnum.MEMORY }).single("image"),
    successRes(
        async (req, res) => {
            if (!req.file) {
                throw new BadRequestException("image is required")
            }
            const { data } = await userServices.updateProfileImageService(req.user as HUser, req.file)
            return {
                data
            }
        }
    )
)


router.get(routes.shareProfile, validation(shareProfileSchema), successRes(async (req, res) => {
    const { data } = await userServices.shareProfileService(req.params.userId as string)
    return {
        data
    }
}))


router.post(routes.presigned, auth, successRes(
    async (req, res) => {
        const { data } = await userServices.presignerCreate(req.body.filename, req.body.contentType, req.user?._id as Types.ObjectId)
        return {
            data
        }
    }
))


router.route(routes.sendFriendRequest)
    .post(
        auth,
        validation(sendFriendRequestSchema),
        successRes(async (req, res) => {

            const { data } = await userServices.sendFriendReq(req.user?._id as Types.ObjectId, req.body.to)

            return {
                data
            }
        })
    )
    .get(auth, successRes(
        async (req, res) => {

            const { data } = await userServices.listFriendRequests(req.user?._id as Types.ObjectId)

            return {
                data
            }
        }
    ))
    .patch(auth, successRes(
        async (req, res) => {
            const userId = req.user?._id as Types.ObjectId
            console.log({userId});
            
            const { friendReq, status } = req.body
            const { data } = await userServices.friendRequestResponse(userId, friendReq, status)
            return {
                data
            }
        }
    ))

export default router
