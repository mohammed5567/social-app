import type { QueryFilter, Types } from "mongoose"
import { CommentRepo } from "../../DB/repo/comment.repo"
import s3Services from "../../utils/aws/s3.services"
import { BadRequestException, ForbiddenException, NotFoundException } from "../../utils/errorHandling/error.class"
import { reactionsSummary, toggleReactionPipeline } from "../../utils/reactions/reactions.utils"
import type { HPost } from "../post/post.types"
import { postServices } from "../post/post.services"
import type { HUser } from "../user/user.types"
import type { IComment } from "./comment.types"
import type { createCommentData, paginationData, reactCommentData, updateCommentData } from "./comment.validation"


const AUTHOR_FIELDS = "firstName lastName userName profileImage"



class CommentService {
    private commentRepo = new CommentRepo()

    private readonly populate = [
        { path: "createdBy", select: AUTHOR_FIELDS },
        { path: "tags", select: AUTHOR_FIELDS },
        { path: "repliesCount" }
    ]


    // ---------------------------------- helpers ----------------------------------

    private async uploadAttachment(user: HUser, file?: Express.Multer.File) {
        if (!file) {
            return undefined
        }
        return await s3Services.uploadFile({
            path: `${user._id}/comments`,
            file
        })
    }


    private async findComment(post: HPost, commentId: string) {
        const comment = await this.commentRepo.findOne({ _id: commentId, postId: post._id })
        if (!comment) {
            throw new NotFoundException("comment not found")
        }
        return comment
    }


    private async list(filter: QueryFilter<IComment>, { page, limit }: paginationData, sort: 1 | -1) {
        const [comments, total] = await Promise.all([
            this.commentRepo.find(filter, {
                skip: (page - 1) * limit,
                limit,
                sort: { createdAt: sort },
                populate: this.populate
            }),
            this.commentRepo.countDocuments(filter)
        ])

        return {
            comments,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        }
    }


    // shared by comment and reply
    private async create(
        user: HUser,
        post: HPost,
        data: createCommentData,
        file?: Express.Multer.File,
        parentId?: Types.ObjectId
    ) {
        if (!post.allowComments) {
            throw new ForbiddenException("comments are turned off for this post")
        }
        if (!data.content && !file) {
            throw new BadRequestException("comment must have content or attachment")
        }

        const tags = data.tags ? await postServices.validateTags(user, data.tags) : []
        const attachment = await this.uploadAttachment(user, file)

        const commentData: Partial<IComment> = {
            postId: post._id,
            createdBy: user._id,
            tags
        }
        if (parentId) commentData.commentId = parentId
        if (data.content !== undefined) commentData.content = data.content
        if (attachment) commentData.attachment = attachment

        const comment = await this.commentRepo.create(commentData)
        return { data: { comment } }
    }


    // ---------------------------------- comments ----------------------------------

    async createComment(user: HUser, postId: string, data: createCommentData, file?: Express.Multer.File) {
        const post = await postServices.findVisiblePost(user, postId)
        return await this.create(user, post, data, file)
    }


    async replyComment(user: HUser, postId: string, commentId: string, data: createCommentData, file?: Express.Multer.File) {
        const post = await postServices.findVisiblePost(user, postId)
        const parent = await this.findComment(post, commentId)
        // replies are one level deep: replying to a reply attaches to its top-level comment
        return await this.create(user, post, data, file, parent.commentId ?? parent._id)
    }


    async listComments(user: HUser, postId: string, pagination: paginationData) {
        const post = await postServices.findVisiblePost(user, postId)
        // top-level comments only, newest first
        const data = await this.list({ postId: post._id, commentId: { $exists: false } }, pagination, -1)
        return { data }
    }


    async listReplies(user: HUser, postId: string, commentId: string, pagination: paginationData) {
        const post = await postServices.findVisiblePost(user, postId)
        const comment = await this.findComment(post, commentId)
        // replies read top to bottom, oldest first
        const data = await this.list({ postId: post._id, commentId: comment._id }, pagination, 1)
        return { data }
    }


    async getComment(user: HUser, postId: string, commentId: string) {
        const post = await postServices.findVisiblePost(user, postId)
        const comment = await this.commentRepo.findOne(
            { _id: commentId, postId: post._id },
            { populate: this.populate }
        )
        if (!comment) {
            throw new NotFoundException("comment not found")
        }
        return { data: { comment } }
    }


    async updateComment(user: HUser, postId: string, commentId: string, data: updateCommentData, file?: Express.Multer.File) {
        if (!Object.keys(data).length && !file) {
            throw new BadRequestException("nothing to update")
        }

        const post = await postServices.findVisiblePost(user, postId)
        const comment = await this.findComment(post, commentId)
        if (!comment.createdBy.equals(user._id)) {
            throw new ForbiddenException("you can only edit your own comments")
        }

        const removeAttachment = data.removeAttachment && !file
        if (!data.content && !comment.content && (removeAttachment || (!comment.attachment && !file))) {
            throw new BadRequestException("comment must have content or attachment")
        }

        if (data.content !== undefined) comment.content = data.content
        if (data.tags) comment.tags = await postServices.validateTags(user, data.tags)
        if (file) {
            // a new file replaces the old attachment
            comment.attachment = await this.uploadAttachment(user, file) as string
        } else if (removeAttachment) {
            comment.set("attachment", undefined)
        }

        comment.updatedBy = user._id
        await comment.save()
        return { data: { comment } }
    }


    // comment owner or post owner can delete, replies are deleted with it
    async deleteComment(user: HUser, postId: string, commentId: string) {
        const post = await postServices.findVisiblePost(user, postId)
        const comment = await this.findComment(post, commentId)
        if (!comment.createdBy.equals(user._id) && !post.createdBy.equals(user._id)) {
            throw new ForbiddenException("you can not delete this comment")
        }

        const deletedAt = new Date()
        comment.deletedAt = deletedAt
        comment.deletedBy = user._id
        await comment.save()

        await this.commentRepo.updateMany(
            { commentId: comment._id },
            { $set: { deletedAt, deletedBy: user._id } }
        )
        return { data: {} }
    }


    // same reaction again removes it, a different one replaces it (one atomic update)
    async react(user: HUser, postId: string, commentId: string, { reaction }: reactCommentData) {
        const post = await postServices.findVisiblePost(user, postId)
        const comment = await this.commentRepo.findOneAndUpdate(
            { _id: commentId, postId: post._id },
            toggleReactionPipeline(user._id, reaction),
            { returnDocument: "after", updatePipeline: true }
        )
        if (!comment) {
            throw new NotFoundException("comment not found")
        }

        const mine = comment.reactions.find((r) => r.userId.equals(user._id))
        return {
            data: {
                reaction: mine?.type ?? null,
                reactionsCount: comment.reactions.length,
                summary: reactionsSummary(comment.reactions)
            }
        }
    }
}

export const commentServices = new CommentService()
