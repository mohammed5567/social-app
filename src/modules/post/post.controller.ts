import { Router } from "express";
import { auth } from "../../middlewares/auth.middleware";
import { validation } from "../../middlewares/validation.middleware";
import { StorageTypeEnum, uploadFile } from "../../utils/multer/uploadFile";
import { successRes } from "../../utils/success.res";
import type { HUser } from "../user/user.types";
import commentRouter, { routes as commentRoutes } from "../comment/comment.controller";
import { postServices } from "./post.services";
import {
    createPostSchema,
    listPostsSchema,
    MAX_POST_ATTACHMENTS,
    postIdSchema,
    reactPostSchema,
    updatePostSchema
} from "./post.validation";
const router = Router()



export const routes = {
    base: "/posts",
    posts: "/",                 // POST | GET
    post: "/:postId",           // GET | PATCH | DELETE
    react: "/:postId/react",    // PATCH
}


const uploadAttachments = uploadFile({ storageType: StorageTypeEnum.MEMORY }).array("attachments", MAX_POST_ATTACHMENTS)



router.route(routes.posts)
    .post(
        auth,
        uploadAttachments,
        validation(createPostSchema),
        successRes(async (req, res) => {
            const { data } = await postServices.createPost(req.user as HUser, req.body, req.files as Express.Multer.File[])
            return {
                data,
                status: 201,
                msg: "post created"
            }
        })
    )
    .get(
        auth,
        validation(listPostsSchema),
        successRes(async (req, res) => {
            // req.query is read-only in express 5, so parse again to get defaults and coerced values
            const query = listPostsSchema.query.parse(req.query)
            const { data } = await postServices.listPosts(req.user as HUser, query)
            return {
                data
            }
        })
    )


router.route(routes.post)
    .get(
        auth,
        validation(postIdSchema),
        successRes(async (req, res) => {
            const { data } = await postServices.getPost(req.user as HUser, req.params.postId as string)
            return {
                data
            }
        })
    )
    .patch(
        auth,
        uploadAttachments,
        validation(updatePostSchema),
        successRes(async (req, res) => {
            const { data } = await postServices.updatePost(
                req.user as HUser,
                req.params.postId as string,
                req.body,
                req.files as Express.Multer.File[]
            )
            return {
                data,
                msg: "post updated"
            }
        })
    )
    .delete(
        auth,
        validation(postIdSchema),
        successRes(async (req, res) => {
            const { data } = await postServices.deletePost(req.user as HUser, req.params.postId as string)
            return {
                data,
                msg: "post deleted"
            }
        })
    )


router.patch(routes.react, auth, validation(reactPostSchema), successRes(async (req, res) => {
    // switch between the two implementations (same request / response):
    //  - react()             : read the post, decide in JS, then update (simple to read)
    //  - reactWithPipeline() : one atomic update with an aggregation pipeline (safe for concurrent requests)
    const { data } = await postServices.react(req.user as HUser, req.params.postId as string, req.body)
    // const { data } = await postServices.reactWithPipeline(req.user as HUser, req.params.postId as string, req.body)
    return {
        data
    }
}))


// /posts/:postId/comments
router.use(commentRoutes.base, commentRouter)

export default router
