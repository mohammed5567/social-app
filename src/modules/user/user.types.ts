import type { HydratedDocument, ObjectId, Types } from "mongoose"
import { userModel } from "../../DB/models/user.model"

export enum GenderEnum {
    male,
    female
}

export enum ProviderEnum {
    system,
    google
}

export enum RoleEnum {
    user,
    admin
}


export interface IUser {
    firstName: string
    lastName: string
    email: string
    password?: string
    phone?: string | undefined
    fullname: string
    age?: number | undefined,
    profileImage?: string
    gender: GenderEnum,
    provider: ProviderEnum
    role: RoleEnum
    bio?: String | undefined,
    userName?: string
    confirmedAt: Date
    blockedAt: Date,
    deletedAt: Date,
    // friendRequests:
}


export type HUser = HydratedDocument<IUser>


export enum FriendRequestEnum {
    pending,
    accepted,
    rejected
}

export interface IFriendRequest {
    to: Types.ObjectId
    from: Types.ObjectId
    status: FriendRequestEnum
}

export type HFriendRequest = HydratedDocument<IFriendRequest>