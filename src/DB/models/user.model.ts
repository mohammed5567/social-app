import { model, Schema, type HydratedDocument } from "mongoose";
import { GenderEnum, ProviderEnum, RoleEnum, type IUser } from "../../modules/user/user.types";
import { decryption, encryption } from "../../utils/security/encryption";
import { createHash } from "../../utils/security/hash";





const userSchema = new Schema<IUser>({
    firstName: {
        type: String,
        required: true,
        min: 2,
        max: 5
    },
    lastName: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: function (this: IUser) {
            return this.provider == ProviderEnum.system
        }
    },
    phone: {
        type: String,
        set(value?: string) {
            return value ? encryption(value) : value
        },
        get(value?: string) {
            return value ? decryption(value) : value
        }
    },
    age: Number,
    profileImage: {
        type: String
    },
    gender: {
        type: Number,
        enum: GenderEnum
    },
    provider: {
        type: Number,
        enum: ProviderEnum,
        default: ProviderEnum.system
    },
    role: {
        type: Number,
        enum: RoleEnum,
        default: RoleEnum.user
    },
    bio: String,
    userName: {
        type: String,
        required: function (this: IUser) {
            return this.provider == ProviderEnum.system
        },

    },
    confirmedAt: {
        type: Date
    },
    blockedAt: Date,
    // otp: otpSchema
    deletedAt: {
        type: Date
    }

}, {
    timestamps: true,
    strict: true,
    strictQuery: true,
    optimisticConcurrency: true,
    toJSON: {
        virtuals: true,
        getters: true,
        transform(doc, ret) {
            delete (ret as IUser & { id?: string }).id
            delete ret.password
            return ret
        }
    },
    toObject: {
        virtuals: true,
        getters: true,
        transform(doc, ret) {
            delete (ret as IUser & { id?: string }).id
            return ret


        }
    },
    virtuals: {
        fullname: {
            get(this: IUser): string {
                return this.firstName + " " + this.lastName
            },
            set(this: HydratedDocument<IUser>, value: string) {
                console.log({ value });

                const [firstName, lastName] = value.split(" ")
                if (!firstName || !lastName) {
                    throw new Error("in-valid fullname");
                }
                this.set("firstName", firstName)
                this.set("lastName", lastName)
            }
        }
    }
})

userSchema.pre(["save", "updateOne", "deleteOne"], { document: true, query: false }, async function () {

    if (this.isNew || this.isModified("password")) {
        if (this.password) {
            this.password = await createHash(this.password)
        }
    }
})
userSchema.pre(["findOne", "find", "findOneAndUpdate", "findOneAndDelete"], function () {
    let query = this.getQuery()
    query = {
        ...query,
        deletedAt: {
            $exists: false
        }
    }
    this.setQuery(
        query
    )

})
userSchema.pre("aggregate", function () {
    console.log(this);
})



export const userModel = model<IUser>("User", userSchema)
