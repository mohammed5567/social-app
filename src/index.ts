import chalk from 'chalk';
import express, { type NextFunction, type Request, type Response } from 'express';
import morgan from 'morgan';
import { PORT } from './config/config';
import { DBConnection } from './DB/mongo.connection';
import userRouter, { routes as userRoutes } from './modules/user/user.controller';
import postRouter, { routes as postRoutes } from './modules/post/post.controller';
import s3Services from './utils/aws/s3.services';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream';
const createWritePipe = promisify(pipeline)

import type { IError } from './utils/errorHandling/error.types';
import { StorageTypeEnum, uploadFile } from './utils/multer/uploadFile';
import { Server } from 'socket.io';
const app = express()
app.use(express.json())
// redisClient
DBConnection()
app.use(morgan("dev"))

app.get("/", (req, res, next) => {
    res.status(200).json({
        msg: "hello to social media app"
    })
})


app.get("/large",
    uploadFile({ storageType: StorageTypeEnum.HARD, dest: "xyz" }).single("large"),
    async (req, res, next) => {
        const file = req.file as Express.Multer.File
        const data = await s3Services.uploadLargeFile({
            file
        })
        return res.json({ data })

    }
)







// POST   /login



app.get("/uploads/*key", async (req, res) => {
    const path = req.params.key.join("/")
    console.log({ path });

    const { Body } = await s3Services.getFile({ Key: path })
    // res.json({ msg: "Done" ,Body})
    return createWritePipe(Body as NodeJS.ReadableStream, res)

})



app.use(userRoutes.base, userRouter)
app.use(postRoutes.base, postRouter)
// app.use("/uploads", express.static("./uploads"))



    app.use((err: IError, req: Request, res: Response, next: NextFunction) => {
        res.status(err.statusCode || 500).json({
            msg: err.message,
            status: err.statusCode,
            details: err.details
        })
    })
app.listen(PORT, () => {
    console.log(chalk.green("server running on port ", PORT));
})



// let obj = {
//     name: "ahmed",
//     age: 25,
//     calc() {
//         const y = this
//         const x =  () =>{
//             this.
//         }
//     }
// }

// class User {
//     name = "JOO"
// }


// class Std extends User {
//     constructor(private readonly user: User) { }
// }

// const std = new Std(new User())


const httpServer = app.listen(PORT, () =>{
  console.log("running")  
})

const io = new Server(httpServer,{
    cors : {
        origin: "*"
    } 
})


io.on("connection", (socket)=>{
    console.log({id: socket.id})
    console.log("new connection")
})