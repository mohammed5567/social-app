import { connect } from "mongoose"
import { DB_URI } from "../config/config"
import chalk from "chalk";





export const DBConnection = ()=>{
    return connect(DB_URI).then(()=>{
        console.log(chalk.green("Mongo connected successfully"));
    }).catch((err)=>{
        console.log(chalk.red("Mongo connection failed => ",err));
        
    })
}