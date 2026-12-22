import type { IPost } from "../../modules/post/post.types";
import { postModel } from "../models/post.model";
import { BaseRepo } from "./base.repo";



export class PostRepo extends BaseRepo<IPost> {
    constructor() {
        super(postModel)
    }
}
