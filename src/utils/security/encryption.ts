import crypto from 'node:crypto';
import { AppError } from '../errorHandling/error.class';
// import { errorRes } from '../error.handle';



const secretKey = Buffer.from("dhamfbadjklnklmdfnuafkbnfualssaa")
export const encryption = (data: string) => {
    const iv = crypto.randomBytes(16)
    const cipher = crypto.createCipheriv("aes-256-cbc", secretKey, iv)
    let cipherText = cipher.update(data, "utf8", "hex")
    cipherText += cipher.final("hex")

    return `${iv.toString("hex")}:${cipherText}`
}

export const decryption = (encryptedValue: string) => {
    const [iv, cipherText] = encryptedValue.split(":") as [string, string]
    if (!iv || !cipherText) {
    
        throw new AppError("in-valid encrypted value", 500)
    }
    const binaryIv = Buffer.from(iv, "hex")
    const decipher = crypto.createDecipheriv("aes-256-cbc", secretKey, binaryIv)
    let plaintext = decipher.update(cipherText, "hex", "utf8")
    plaintext += decipher.final("utf8")
    return plaintext

}