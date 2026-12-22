import type { IComment } from "../../modules/comment/comment.types";
import { commentModel } from "../models/comment.model";
import { BaseRepo } from "./base.repo";



export class CommentRepo extends BaseRepo<IComment> {
    constructor() {
        super(commentModel)
    }
}
