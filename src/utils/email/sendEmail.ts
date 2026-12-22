import nodemailer from "nodemailer"
import { USER_EMAIL, USER_PASS } from "../../config/config";





export const sendEmail = async ({ to, subject, html }: { to: string, subject: string, html: string }) => {
    const transporter = nodemailer.createTransport({
        auth: {
            user: USER_EMAIL,
            pass: USER_PASS
        },
        service: "gmail",
    })



    const info = await transporter.sendMail({
        from: "Social App <social@gmail.com>",
        to,
        subject,
        html
    })


    console.log(info.accepted);

}