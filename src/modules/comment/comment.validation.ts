import z from 'zod';
import { isObjectId } from '../../utils/validation/validation.utils';
import { ReactionEnum } from '../post/post.types';


// multipart sends a single value as a string and repeated values as an array
const toArray = (value: unknown) => value === undefined || Array.isArray(value) ? value : [value]


export const commentFields = {
    content: z.string().trim().min(1).max(2000),
    tags: z.preprocess(toArray, z.array(isObjectId()).max(20)),
    removeAttachment: z.union([z.boolean(), z.stringbool()]),
    reaction: z.enum(ReactionEnum),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    id: isObjectId()
}


const postParams = z.strictObject({
    postId: commentFields.id
})

const commentParams = z.strictObject({
    postId: commentFields.id,
    commentId: commentFields.id
})

const paginationQuery = z.strictObject({
    page: commentFields.page,
    limit: commentFields.limit
})
export type paginationData = z.infer<typeof paginationQuery>



export const createCommentSchema = {
    params: postParams,
    body: z.strictObject({
        content: commentFields.content.optional(),
        tags: commentFields.tags.optional()
    })
}
export type createCommentData = z.infer<typeof createCommentSchema.body>



export const replyCommentSchema = {
    params: commentParams,
    body: createCommentSchema.body
}



export const listCommentsSchema = {
    params: postParams,
    query: paginationQuery
}



export const listRepliesSchema = {
    params: commentParams,
    query: paginationQuery
}



export const commentIdSchema = {
    params: commentParams
}



export const updateCommentSchema = {
    params: commentParams,
    body: z.strictObject({
        content: commentFields.content.optional(),
        tags: commentFields.tags.optional(),
        removeAttachment: commentFields.removeAttachment.optional()
    })
}
export type updateCommentData = z.infer<typeof updateCommentSchema.body>



export const reactCommentSchema = {
    params: commentParams,
    body: z.strictObject({
        reaction: commentFields.reaction
    })
}
export type reactCommentData = z.infer<typeof reactCommentSchema.body>
