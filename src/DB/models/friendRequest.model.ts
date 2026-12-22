import { model, Schema, Types } from "mongoose";
import { FriendRequestEnum, IFriendRequest } from "../../modules/user/user.types";
import { number } from "zod";
import { BadRequestException } from "../../utils/errorHandling/error.class";





const schema = new Schema<IFriendRequest>({
    to: {
        type: Types.ObjectId,
        ref: "User",
        required: true
    },
    from: {
        type: Types.ObjectId,
        ref: "User",
        required: true
    },
    status: {
        type: Number,
        required: true,
        default: FriendRequestEnum.pending
    }
},
    {
        timestamps: true
    }
)



schema.pre("save", async function () {
    if (this.isNew) {
        const request = await friendRequestModel.find({
            $or: [
                { to: this.to, from: this.from },
                { to: this.from, from: this.to },
            ],
            status: { $in: [FriendRequestEnum.accepted, FriendRequestEnum.pending] }
        })
        if (request.length) {
            throw new BadRequestException("friend request already exist");
        }
    }
})

export const friendRequestModel = model<IFriendRequest>("FriendRequest", schema)

