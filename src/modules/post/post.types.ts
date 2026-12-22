import type { HydratedDocument, Types } from "mongoose"



export enum PostAvailabilityEnum {
    public,
    friends,
    onlyMe
}


export enum ReactionEnum {
    like,
    love,
    haha,
    wow,
    sad,
    angry
}


export interface IReaction {
    userId: Types.ObjectId
    type: ReactionEnum
}


export interface IPost {
    content?: string
    attachments: string[]
    createdBy: Types.ObjectId
    tags: Types.ObjectId[]
    reactions: IReaction[]
    availability: PostAvailabilityEnum
    allowComments: boolean
    updatedBy?: Types.ObjectId
    deletedAt?: Date
    deletedBy?: Types.ObjectId
    createdAt: Date
    updatedAt: Date
}


export type HPost = HydratedDocument<IPost>
