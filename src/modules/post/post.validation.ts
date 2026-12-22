import z from 'zod';
import { isObjectId } from '../../utils/validation/validation.utils';
import { PostAvailabilityEnum, ReactionEnum } from './post.types';


export const MAX_POST_ATTACHMENTS = 5


// multipart sends a single value as a string and repeated values as an array
const toArray = (value: unknown) => value === undefined || Array.isArray(value) ? value : [value]


export const postFields = {
    content: z.string().trim().min(1).max(5000),
    // multipart sends numbers as strings
    availability: z.coerce.number().pipe(z.enum(PostAvailabilityEnum)),
    allowComments: z.union([z.boolean(), z.stringbool()]),
    tags: z.preprocess(toArray, z.array(isObjectId()).max(20)),
    removeAttachments: z.preprocess(toArray, z.array(z.string().min(1)).max(MAX_POST_ATTACHMENTS)),
    reaction: z.enum(ReactionEnum),
    id: isObjectId()
}



export const createPostSchema = {
    body: z.strictObject({
        content: postFields.content.optional(),
        availability: postFields.availability.optional(),
        allowComments: postFields.allowComments.optional(),
        tags: postFields.tags.optional()
    })
}
export type createPostData = z.infer<typeof createPostSchema.body>



export const updatePostSchema = {
    params: z.strictObject({
        postId: postFields.id
    }),
    body: z.strictObject({
        content: postFields.content.optional(),
        availability: postFields.availability.optional(),
        allowComments: postFields.allowComments.optional(),
        tags: postFields.tags.optional(),
        removeAttachments: postFields.removeAttachments.optional()
    })
}
export type updatePostData = z.infer<typeof updatePostSchema.body>



export const postIdSchema = {
    params: z.strictObject({
        postId: postFields.id
    })
}



export const listPostsSchema = {
    query: z.strictObject({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(10),
        userId: postFields.id.optional()
    })
}
export type listPostsData = z.infer<typeof listPostsSchema.query>



export const reactPostSchema = {
    params: z.strictObject({
        postId: postFields.id
    }),
    body: z.strictObject({
        reaction: postFields.reaction
    })
}
export type reactPostData = z.infer<typeof reactPostSchema.body>
