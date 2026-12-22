import chalk from 'chalk';
import { createClient } from 'redis';




export const redisClient = createClient({
    database: 0,
    RESP: 2,
    url: "redis://127.0.0.1:6379"
})

redisClient
    .on("connect", () => {
        console.log(chalk.green("redis connected successfully"));
    })
    .on("error", (err) => {
        console.log(chalk.red("redis connection failed => ", err));

    }).connect()

