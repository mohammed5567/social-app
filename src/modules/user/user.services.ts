import { nanoid } from "nanoid"
import { Types } from "mongoose"
import { userModel } from "../../DB/models/user.model"
import { redisClient } from "../../DB/redis.connection"
import { UserRepo } from "../../DB/repo/user.repo"
import { random } from "../../utils/email/createOtp"
import { emailTemplate } from "../../utils/email/emailTemplate"
import { sendEmail } from "../../utils/email/sendEmail"
import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    TooManyRequestsException
} from "../../utils/errorHandling/error.class"
import {
    attemptsBlockCountKey,
    attemptsBlockKey,
    attemptsKey,
    confirmEmailKey,
    forgetPasswordKey,
    resendOtpKey,
    userSessionJwtIdKey,
    userSessionJwtIdPrefixKey
} from "../../utils/redis.services"
import { compareHash, createHash } from "../../utils/security/hash"
import { FriendRequestEnum, ProviderEnum, type HUser } from "./user.types"
import type {
    confirmEmailData,
    forgetPasswordData,
    loginData,
    logoutData,
    resendOtpData,
    resetPasswordData,
    signupData,
    updatePasswordData,
    updateProfileData
} from "./user.validation"
import { ACCESS_TOKEN_SECRET, REFRESH_TOKEN_SECRET } from "../../config/config"
import jwt from 'jsonwebtoken';
import s3Services from "../../utils/aws/s3.services"
import { FriendRequestRepo } from "../../DB/repo/friendRequset.repo"


const OTP_TTL = 5 * 60
const RESEND_COOLDOWN = 60
const MAX_OTP_REQUESTS = 5
const OTP_REQUESTS_WINDOW = 10 * 60
const BLOCK_TTL = 5 * 60
const SESSION_TTL = 7 * 24 * 60 * 60



class UserService {
    private userRepo = new UserRepo()
    private friendRequestRepo = new FriendRequestRepo()

    constructor() { }


    // ---------------------------------- helpers ----------------------------------

    private async sendOtp(user: HUser, { key, subject }: { key: string, subject: string }) {
        const blockTtl = await redisClient.ttl(attemptsBlockKey(user._id))
        if (blockTtl > 0) {
            throw new TooManyRequestsException(`too many requests, try again after ${blockTtl}s`)
        }

        const cooldown = await redisClient.ttl(resendOtpKey(user._id))
        if (cooldown > 0) {
            throw new TooManyRequestsException(`wait ${cooldown}s before requesting a new code`)
        }

        const attempts = await redisClient.incr(attemptsKey(user._id))
        if (attempts == 1) {
            await redisClient.expire(attemptsKey(user._id), OTP_REQUESTS_WINDOW)
        }
        if (attempts > MAX_OTP_REQUESTS) {
            // every new block lasts longer than the previous one
            const blockCount = await redisClient.incr(attemptsBlockCountKey(user._id))
            const ttl = BLOCK_TTL * blockCount
            await redisClient.set(attemptsBlockKey(user._id), 1, { expiration: { type: "EX", value: ttl } })
            await redisClient.del(attemptsKey(user._id))
            throw new TooManyRequestsException(`too many requests, try again after ${ttl}s`)
        }

        const otp = random(6)
        await redisClient.set(key, await createHash(otp), { expiration: { type: "EX", value: OTP_TTL } })
        await redisClient.set(resendOtpKey(user._id), 1, { expiration: { type: "EX", value: RESEND_COOLDOWN } })

        sendEmail({
            to: user.email,
            subject,
            html: emailTemplate({ otp, subject })
        }).catch((err) => console.log("send email failed => ", err))
    }


    private async verifyOtp(key: string, otp: string) {
        const hashedOtp = await redisClient.get(key)
        if (!hashedOtp) {
            throw new BadRequestException("otp expired or not found")
        }
        if (!await compareHash(otp, hashedOtp)) {
            throw new BadRequestException("in-valid otp")
        }
        await redisClient.del(key)
    }


    private async clearOtpAttempts(userId: Types.ObjectId) {
        await redisClient.del([
            attemptsKey(userId),
            attemptsBlockKey(userId),
            attemptsBlockCountKey(userId),
            resendOtpKey(userId)
        ])
    }


    private async generateTokens(user: HUser, jwtid: string = nanoid()) {
        const payload = { _id: user._id, email: user.email }

        const accessToken = jwt.sign(payload, ACCESS_TOKEN_SECRET, {
            expiresIn: "30M",
            jwtid
        })
        const refreshToken = jwt.sign(payload, REFRESH_TOKEN_SECRET, {
            expiresIn: "7d",
            jwtid
        })

        await redisClient.set(userSessionJwtIdKey(user._id, jwtid), jwtid, {
            expiration: { type: "EX", value: SESSION_TTL }
        })
        return { accessToken, refreshToken }
    }


    private async revokeSessions(userId: Types.ObjectId, exceptJti?: string) {
        const keys = await redisClient.keys(`${userSessionJwtIdPrefixKey(userId)}:*`)
        const keep = exceptJti ? userSessionJwtIdKey(userId, exceptJti) : undefined
        const toDelete = keys.filter((key) => key != keep)
        if (toDelete.length) {
            await redisClient.del(toDelete)
        }
    }


    private async findSystemUserByEmail(email: string) {
        const user = await this.userRepo.findByEmail(email)
        if (!user) {
            throw new NotFoundException("user not found")
        }
        if (user.provider != ProviderEnum.system) {
            throw new BadRequestException("use your provider")
        }
        return user
    }


    // ---------------------------------- auth ----------------------------------

    async signupService(data: signupData) {
        const isExist = await this.userRepo.findOne({
            $or: [
                { email: data.email },
                { userName: data.userName }
            ]
        })
        if (isExist) {
            throw new ConflictException(isExist.email == data.email ? "email already exist" : "username already exist")
        }

        // password is hashed by the pre save hook
        const user = await userModel.create({
            fullname: data.fullname,
            email: data.email,
            password: data.password,
            gender: data.gender,
            phone: data.phone,
            bio: data.bio,
            age: data.age,
            userName: data.userName,
        })

        await this.sendOtp(user, { key: confirmEmailKey(user._id), subject: "confirm email" })
        return {
            data: {
                user
            }
        }
    }


    async confirmEmailService({ email, otp }: confirmEmailData) {
        const user = await this.findSystemUserByEmail(email)
        if (user.confirmedAt) {
            throw new BadRequestException("email already confirmed")
        }

        await this.verifyOtp(confirmEmailKey(user._id), otp)
        user.confirmedAt = new Date()
        await user.save()
        await this.clearOtpAttempts(user._id)

        return { data: {} }
    }


    async resendConfirmEmailService({ email }: resendOtpData) {
        const user = await this.findSystemUserByEmail(email)
        if (user.confirmedAt) {
            throw new BadRequestException("email already confirmed")
        }

        await this.sendOtp(user, { key: confirmEmailKey(user._id), subject: "confirm email" })
        return { data: {} }
    }


    async loginService({ identifier, password }: loginData) {
        const user = await this.userRepo.findOne({
            $or: [
                { email: identifier },
                { userName: identifier },
            ]
        })

        if (!user) {
            throw new BadRequestException("invalid credentials")
        }
        if (user.provider > ProviderEnum.system || !user.password) {
            throw new BadRequestException("use your provider")
        }
        const isPasswordMatch = await compareHash(password, user.password)
        if (!isPasswordMatch) {
            throw new BadRequestException("invalid credentials")
        }
        if (!user.confirmedAt) {
            throw new ForbiddenException("confirm your email first")
        }
        if (user.blockedAt) {
            throw new ForbiddenException("your account is blocked")
        }

        return {
            data: await this.generateTokens(user)
        }
    }


    async refreshTokenService(user: HUser, jti: string) {
        // keep the same session (jti) and issue a fresh pair
        return {
            data: await this.generateTokens(user, jti)
        }
    }


    async logoutService(user: HUser, jti: string, { flag }: logoutData) {
        if (flag == "all") {
            await this.revokeSessions(user._id)
        } else {
            await redisClient.del(userSessionJwtIdKey(user._id, jti))
        }
        return { data: {} }
    }


    async forgetPasswordService({ email }: forgetPasswordData) {
        const user = await this.findSystemUserByEmail(email)
        if (!user.confirmedAt) {
            throw new ForbiddenException("confirm your email first")
        }

        await this.sendOtp(user, { key: forgetPasswordKey(user._id), subject: "reset password" })
        return { data: {} }
    }


    async resetPasswordService({ email, otp, password }: resetPasswordData) {
        const user = await this.findSystemUserByEmail(email)

        await this.verifyOtp(forgetPasswordKey(user._id), otp)
        user.password = password
        await user.save()
        await this.clearOtpAttempts(user._id)
        await this.revokeSessions(user._id)

        return { data: {} }
    }


    // ---------------------------------- profile ----------------------------------

    async updatePasswordService(user: HUser, jti: string, { oldPassword, password }: updatePasswordData) {
        if (!user.password || !await compareHash(oldPassword, user.password)) {
            throw new BadRequestException("old password is incorrect")
        }

        user.password = password
        await user.save()
        // log out every other device, keep the current one
        await this.revokeSessions(user._id, jti)

        return { data: {} }
    }


    async updateProfileService(user: HUser, data: updateProfileData) {
        if (data.userName && data.userName != user.userName) {
            const isExist = await this.userRepo.findOne({ userName: data.userName })
            if (isExist) {
                throw new ConflictException("username already exist")
            }
        }

        user.set(data)
        await user.save()
        return { data: { user } }
    }


    async updateProfileImageService(user: HUser, file: Express.Multer.File) {
        const path = await s3Services.uploadFile({
            path: `${user._id}/profile-image`,
            file
        })
        user.profileImage = path
        await user.save()
        return { data: { profileImage: user.profileImage } }
    }


    async shareProfileService(userId: string) {
        const user = await userModel
            .findById(userId)
            .select("firstName lastName userName profileImage bio gender")
        if (!user) {
            throw new NotFoundException("user not found")
        }
        return { data: { user } }
    }


    async deleteAccountService(user: HUser) {
        user.deletedAt = new Date()
        await user.save()
        await this.revokeSessions(user._id)
        return { data: {} }
    }


    async presignerCreate(filename: string, contentType: string, userId: string | Types.ObjectId) {
        const { key, url } = await s3Services.createPresignedURL({
            filename,
            ContentType: contentType,
            path: `presigned/${userId}/profileImage`
        })
        return {
            data: {
                key,
                url
            }
        }
    }


    async sendFriendReq(from: Types.ObjectId, to: Types.ObjectId) {
        const user = await this.userRepo.findOne({
            _id: to
        })
        if (!user) {
            throw new NotFoundException("user not found")
        }
        const friendRequest = await this.friendRequestRepo.create({
            from,
            to
        })
        return {
            data: {
                friendRequest
            }
        }
    }



    async listFriendRequests(userId: Types.ObjectId) {
        const friendRequests = await this.friendRequestRepo.find({
            $or: [
                { to: userId },
                { from: userId }
            ],
            status: FriendRequestEnum.pending
        }, {
            populate: [
                {
                    path: "from",
                    match: {
                        _id: {
                            $ne: userId
                        }
                    }
                },
                {
                    path: "to",
                    match: {
                        _id: {
                            $ne: userId
                        }
                    }
                }
            ]
        })
        // const friends = friendRequests.map(req => {

        //     return req.to || req.from
        // })
        return {
            data: {
                friendRequests,
                // friends
            }
        }
    }


    async friendRequestResponse(userId: Types.ObjectId, friendReq: Types.ObjectId, status: FriendRequestEnum.accepted | FriendRequestEnum.rejected) {
        console.log({
            _id: friendReq,
            to: userId
        });

        const friendRequest = await this.friendRequestRepo.findOne({
            _id: friendReq,
            to: userId
        })
        console.log({friendRequest});
        
        if (!friendRequest) {
            throw new NotFoundException()
        }
        if (friendRequest.status != FriendRequestEnum.pending) {
            throw new BadRequestException("friend request not pending")
        }
        friendRequest.status = status
        await friendRequest.save()
        return {
            data: {
                friendRequest
            }
        }

    }
}

export const userServices = new UserService()

