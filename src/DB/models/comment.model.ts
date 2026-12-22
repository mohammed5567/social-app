import { model, Schema } from "mongoose";
import type { IComment } from "../../modules/comment/comment.types";
import { reactionSchema } from "./post.model";


const commentSchema = new Schema<IComment>({
    content: {
        type: String,
        trim: true,
        minLength: 1,
        maxLength: 2000,
        // a comment must have text or an attachment
        required: function (this: IComment) {
            return !this.attachment
        }
    },
    attachment: String,
    postId: {
        type: Schema.Types.ObjectId,
        ref: "Post",
        required: true
    },
    commentId: {
        type: Schema.Types.ObjectId,
        ref: "Comment"
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    tags: [{
        type: Schema.Types.ObjectId,
        ref: "User"
    }],
    reactions: {
        type: [reactionSchema],
        default: []
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    },
    deletedAt: Date,
    deletedBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    }
}, {
    timestamps: true,
    strict: true,
    strictQuery: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
})


commentSchema.index({ postId: 1, commentId: 1, createdAt: -1 })


commentSchema.virtual("replies", {
    ref: "Comment",
    localField: "_id",
    foreignField: "commentId",
})


commentSchema.virtual("repliesCount", {
    ref: "Comment",
    localField: "_id",
    foreignField: "commentId",
    count: true
})


// hide soft-deleted comments unless the query asks for them explicitly
commentSchema.pre(["findOne", "find", "findOneAndUpdate", "updateOne", "updateMany", "countDocuments"], function () {
    const query = this.getQuery()
    if (query.deletedAt === undefined) {
        this.setQuery({ ...query, deletedAt: { $exists: false } })
    }
})


export const commentModel = model<IComment>("Comment", commentSchema)
