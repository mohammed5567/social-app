import { model, Schema } from "mongoose";
import { PostAvailabilityEnum, ReactionEnum, type IPost, type IReaction } from "../../modules/post/post.types";


export const reactionSchema = new Schema<IReaction>({
    userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    type: {
        type: Number,
        enum: ReactionEnum,
        required: true
    }
}, { _id: false })



const postSchema = new Schema<IPost>({
    content: {
        type: String,
        trim: true,
        minLength: 1,
        maxLength: 5000,
        // a post must have text or at least one attachment
        required: function (this: IPost) {
            return !this.attachments?.length
        }
    },
    attachments: {
        type: [String],
        default: []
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
    availability: {
        type: Number,
        enum: PostAvailabilityEnum,
        default: PostAvailabilityEnum.public
    },
    allowComments: {
        type: Boolean,
        default: true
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




postSchema.virtual("comments", {
    ref: "Comment",
    localField: "_id",
    foreignField: "postId",
    justOne: false
})


// hide soft-deleted posts unless the query asks for them explicitly
postSchema.pre(["findOne", "find", "findOneAndUpdate", "updateOne", "updateMany", "countDocuments"], function () {
    const query = this.getQuery()
    if (query.deletedAt === undefined) {
        this.setQuery({ ...query, deletedAt: { $exists: false } })
    }
})


export const postModel = model<IPost>("Post", postSchema)
