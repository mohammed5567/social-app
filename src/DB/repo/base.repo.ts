import type { Model, QueryFilter, QueryOptions, UpdateQuery, UpdateWithAggregationPipeline } from "mongoose"

export class BaseRepo<T> {

    constructor(protected readonly model: Model<T>) {

    }
    async find(filter: QueryFilter<T>, options?: QueryOptions<T>) {
        const res = await this.model.find(filter, "",options)
        return res
    }

    async findOne(filter: QueryFilter<T>, options?: QueryOptions<T>) {
        return await this.model.findOne(filter, null, options)
    }
    async create(data: Partial<T>) {
        return await this.model.create(data)
    }
    async findOneAndUpdate(filter: QueryFilter<T>, update: UpdateQuery<T> | UpdateWithAggregationPipeline, options: QueryOptions<T> = { returnDocument: "after" }) {
        return await this.model.findOneAndUpdate(filter, update, options)
    }
    async updateMany(filter: QueryFilter<T>, update: UpdateQuery<T>) {
        return await this.model.updateMany(filter, update)
    }
    async countDocuments(filter: QueryFilter<T>) {
        return await this.model.countDocuments(filter)
    }
}




