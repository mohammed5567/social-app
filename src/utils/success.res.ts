import { NextFunction, Request, Response } from "express"



// export const successRes = ({ res, data = {}, msg = "Done", status = 200 }: { res: Response, data?: Object, msg?: string, status?: number }) => {
// return res.status(status).json({
//     data,
//     msg,
//     status,
//     timestamp: new Date(Date.now())
// })
// }



// export const successRes = (
//     handler: (req: Request, res: Response, next?: NextFunction)
//         => Promise<{
//             data?: Object, status?: number, msg?: string
//         }>
// ) => {
//     return async (req: Request, res: Response, next: NextFunction) => {
//         const { data = {}, msg = "Done", status = 200 } = await handler(req, res, next)
//         return res.status(status).json({
//             data,
//             msg,
//             status,
//             timestamp: new Date(Date.now())
//         })
//     }
// }

interface handlerRet<T> {
    data?: Object,
    status?: number,
    msg?: string
}
export const successRes =
    <T>(
        handler: (req: Request, res: Response, next?: NextFunction)
            => Promise<handlerRet<T>> | handlerRet<T>
    ) => {

        return async (req: Request, res: Response, next: NextFunction) => {
            console.log(0);

            const { data = {}, msg = "Done", status = 200 } = await handler(req, res, next)
            res.status(status).json({
                data,
                status,
                msg,
                timestamp: new Date(Date.now())
            })

        }
    }