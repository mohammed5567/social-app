import { Types, type QueryFilter } from "mongoose"
import { CommentRepo } from "../../DB/repo/comment.repo"
import { FriendRequestRepo } from "../../DB/repo/friendRequset.repo"
import { PostRepo } from "../../DB/repo/post.repo"
import { UserRepo } from "../../DB/repo/user.repo"
import s3Services from "../../utils/aws/s3.services"
import { BadRequestException, NotFoundException } from "../../utils/errorHandling/error.class"
import { toggleReactionPipeline } from "../../utils/reactions/reactions.utils"
import { FriendRequestEnum, type HUser } from "../user/user.types"
import { PostAvailabilityEnum, ReactionEnum, type IPost, type IReaction } from "./post.types"
import { MAX_POST_ATTACHMENTS, type createPostData, type listPostsData, type reactPostData, type updatePostData } from "./post.validation"


const AUTHOR_FIELDS = "firstName lastName userName profileImage"



class PostService {
    private postRepo = new PostRepo()
    private userRepo = new UserRepo()
    private commentRepo = new CommentRepo()
    private friendRequestRepo = new FriendRequestRepo()

    private readonly populate = [
        { path: "createdBy", select: AUTHOR_FIELDS },
        { path: "tags", select: AUTHOR_FIELDS }
    ]


    // ---------------------------------- helpers ----------------------------------

    private async getFriendIds(userId: Types.ObjectId) {
        const requests = await this.friendRequestRepo.find({
            $or: [
                { from: userId },
                { to: userId }
            ],
            status: FriendRequestEnum.accepted
        })
        return requests.map((req) => req.from.equals(userId) ? req.to : req.from)
    }


    // posts the user is allowed to see
    private async visibilityFilter(user: HUser): Promise<QueryFilter<IPost>> {
        const friendIds = await this.getFriendIds(user._id)
        return {
            $or: [
                { availability: PostAvailabilityEnum.public },
                { createdBy: user._id },
                { availability: PostAvailabilityEnum.friends, createdBy: { $in: friendIds } },
                { availability: { $ne: PostAvailabilityEnum.onlyMe }, tags: user._id }
            ]
        }
    }


    async validateTags(user: HUser, tags: string[]) {
        const ids = [...new Set(tags)].filter((id) => !user._id.equals(id))
        if (ids.length) {
            const users = await this.userRepo.find({ _id: { $in: ids } })
            if (users.length != ids.length) {
                throw new NotFoundException("some tagged users not found")
            }
        }
        return ids.map((id) => new Types.ObjectId(id))
    }


    private async uploadAttachments(user: HUser, files: Express.Multer.File[]) {
        if (!files.length) {
            return []
        }
        return await s3Services.uploadFiles({
            path: `${user._id}/posts`,
            files
        })
    }


    // post must exist, not be deleted and be visible to this user
    async findVisiblePost(user: HUser, postId: string) {
        const post = await this.postRepo.findOne({ _id: postId, ...await this.visibilityFilter(user) })
        if (!post) {
            throw new NotFoundException("post not found")
        }
        return post
    }


    private async findOwnPost(user: HUser, postId: string) {
        const post = await this.postRepo.findOne({ _id: postId, createdBy: user._id })
        if (!post) {
            throw new NotFoundException("post not found")
        }
        return post
    }


    // ---------------------------------- posts ----------------------------------

    async createPost(user: HUser, data: createPostData, files: Express.Multer.File[] = []) {
        if (!data.content && !files.length) {
            throw new BadRequestException("post must have content or attachments")
        }

        const tags = data.tags ? await this.validateTags(user, data.tags) : []
        const attachments = await this.uploadAttachments(user, files)

        const postData: Partial<IPost> = {
            createdBy: user._id,
            attachments,
            tags
        }
        if (data.content !== undefined) postData.content = data.content
        if (data.availability !== undefined) postData.availability = data.availability
        if (data.allowComments !== undefined) postData.allowComments = data.allowComments

        const post = await this.postRepo.create(postData)
        return { data: { post } }
    }


    async listPosts(user: HUser, { page, limit, userId }: listPostsData) {
        const filter: QueryFilter<IPost> = await this.visibilityFilter(user)
        if (userId) {
            filter.createdBy = new Types.ObjectId(userId)
        }

        const [posts, total] = await Promise.all([
            this.postRepo.find(filter, {
                skip: (page - 1) * limit,
                limit,
                sort: { createdAt: -1 },
                populate: this.populate
            }),
            this.postRepo.countDocuments(filter)
        ])

        return {
            data: {
                posts,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            }
        }
    }


    async getPost(user: HUser, postId: string) {
        const post = await this.postRepo.findOne(
            { _id: postId, ...await this.visibilityFilter(user) },
            { populate: this.populate }
        )
        if (!post) {
            throw new NotFoundException("post not found")
        }
        return { data: { post } }
    }


    async updatePost(user: HUser, postId: string, data: updatePostData, files: Express.Multer.File[] = []) {
        if (!Object.keys(data).length && !files.length) {
            throw new BadRequestException("nothing to update")
        }

        const post = await this.findOwnPost(user, postId)

        if (data.removeAttachments) {
            const missing = data.removeAttachments.filter((key) => !post.attachments.includes(key))
            if (missing.length) {
                throw new BadRequestException("some attachments not found on this post", { missing })
            }
            const toRemove = new Set(data.removeAttachments)
            post.attachments = post.attachments.filter((key) => !toRemove.has(key))
        }

        if (post.attachments.length + files.length > MAX_POST_ATTACHMENTS) {
            throw new BadRequestException(`a post can have at most ${MAX_POST_ATTACHMENTS} attachments`)
        }
        if (!data.content && !post.content && !post.attachments.length && !files.length) {
            throw new BadRequestException("post must have content or attachments")
        }

        if (data.content !== undefined) post.content = data.content
        if (data.availability !== undefined) post.availability = data.availability
        if (data.allowComments !== undefined) post.allowComments = data.allowComments
        if (data.tags) post.tags = await this.validateTags(user, data.tags)

        post.attachments.push(...await this.uploadAttachments(user, files))
        post.updatedBy = user._id
        await post.save()

        return { data: { post } }
    }


    async deletePost(user: HUser, postId: string) {
        const post = await this.findOwnPost(user, postId)

        const deletedAt = new Date()
        post.deletedAt = deletedAt
        post.deletedBy = user._id
        await post.save()

        await this.commentRepo.updateMany(
            { postId: post._id },
            { $set: { deletedAt, deletedBy: user._id } }
        )
        return { data: {} }
    }


    // same reaction again removes it, a different one replaces it
    async react(user: HUser, postId: string, { reaction }: reactPostData) {
        const post = await this.postRepo.findOne({ _id: postId, ...await this.visibilityFilter(user) })
        if (!post) {
            throw new NotFoundException("post not found")
        }

        const current = post.reactions.find((r) => r.userId.equals(user._id))

        let updated
        if (current?.type === reaction) {
            updated = await this.postRepo.findOneAndUpdate(
                { _id: post._id },
                { $pull: { reactions: { userId: user._id } } }
            )
        } else if (current) {
            updated = await this.postRepo.findOneAndUpdate(
                { _id: post._id, "reactions.userId": user._id },
                { $set: { "reactions.$.type": reaction } }
            )
        } else {
            updated = await this.postRepo.findOneAndUpdate(
                { _id: post._id, "reactions.userId": { $ne: user._id } },
                { $push: { reactions: { userId: user._id, type: reaction } } }
            )
        }

        const reactions = updated?.reactions ?? []
        return {
            data: {
                reaction: current?.type === reaction ? null : reaction,
                reactionsCount: reactions.length,
                summary: this.reactionsSummary(reactions)
            }
        }
    }


    /*
     * Same behaviour as react(), but done in ONE atomic update using an aggregation pipeline:
     *  - no reaction yet            -> add it
     *  - different reaction already -> replace it
     *  - same reaction again        -> remove it
     *
     * Why: react() reads the post, decides in JS, then writes. Two requests from the same
     * user at the same time (double tap) can both read the old state, so one of them
     * matches nothing and responds with wrong data. Here MongoDB makes the decision
     * while it writes the document, so there is no gap between read and write.
     * The visibility check is also part of the same query -> one DB round trip.
     *
     * Notes:
     *  - mongoose does NOT cast pipeline updates, values are sent as-is
     *    (user._id is already an ObjectId, reaction is validated by zod)
     *  - mongoose 9 rejects pipeline updates unless `updatePipeline: true` is passed
     */
    async reactWithPipeline(user: HUser, postId: string, { reaction }: reactPostData) {
        const post = await this.postRepo.findOneAndUpdate(
            // the post must exist, not be deleted (model hook) and be visible to this user
            { _id: postId, ...await this.visibilityFilter(user) },
            // add / remove / replace the reaction, see utils/reactions
            toggleReactionPipeline(user._id, reaction),
            { returnDocument: "after", updatePipeline: true }
        )
        if (!post) {
            throw new NotFoundException("post not found")
        }

        // the returned document is the state after the update, so read my reaction from it
        const mine = post.reactions.find((r) => r.userId.equals(user._id))
        return {
            data: {
                reaction: mine?.type ?? null,
                reactionsCount: post.reactions.length,
                summary: this.reactionsSummary(post.reactions)
            }
        }
    }


    // count per reaction name, e.g. { like: 3, love: 1 }
    private reactionsSummary(reactions: IReaction[]) {
        const summary: Partial<Record<keyof typeof ReactionEnum, number>> = {}
        for (const { type } of reactions) {
            const name = ReactionEnum[type] as keyof typeof ReactionEnum
            summary[name] = (summary[name] ?? 0) + 1
        }
        return summary
    }
}

export const postServices = new PostService()
