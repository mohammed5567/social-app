import { GetObjectCommand, ObjectCannedACL, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { nanoid } from "nanoid"
import { ACCESS_KEY_ID, APPLICATION_NAME, BUCKET_NAME, REGION, SECRET_ACCESS_KEY } from "../../config/config"
import { BadRequestException } from "../errorHandling/error.class"
import { Upload } from "@aws-sdk/lib-storage"
import { createReadStream, rm, rmdir } from 'fs';
import { resolve } from 'path';
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

class S3Config {
    private S3Client: S3Client


    constructor() {
        this.S3Client = new S3Client({
            region: REGION,
            credentials: {
                accessKeyId: ACCESS_KEY_ID,
                secretAccessKey: SECRET_ACCESS_KEY
            }
        })
    }
    private key(path: string, name: string) {
        return `${APPLICATION_NAME}/${nanoid(10)}-${path}/${name}`
    }

    async uploadFile(
        {
            Bucket = BUCKET_NAME,
            path = "public",
            file,
            ACL = ObjectCannedACL.private
        }: {
            Bucket?: string,
            path?: string,
            file: Express.Multer.File,
            ACL?: ObjectCannedACL
        }
    ) {
        const command = new PutObjectCommand({
            Bucket,
            Key: this.key(path, file.originalname),
            ACL,
            Body: file.buffer,
            ContentType: file.mimetype
        })
        await this.S3Client.send(command)
        if (!command.input.Key) {
            throw new BadRequestException("file interrupted")
        }
        return command.input.Key
    }


    async uploadFiles(
        {
            Bucket = BUCKET_NAME,
            path = "public",
            files,
            ACL = ObjectCannedACL.private
        }: {
            Bucket?: string,
            path?: string,
            files: Express.Multer.File[],
            ACL?: ObjectCannedACL
        }
    ) {

        const keys: string[] = []

        for (const file of files) {
            const key = await this.uploadFile({
                Bucket,
                path,
                ACL,
                file
            })
            keys.push(key)
        }
        return keys

    }


    async getFile(
        {
            Bucket = BUCKET_NAME,
            Key,
        }: {
            Bucket?: string,
            Key: string,
        }
    ) {
        const command = new GetObjectCommand({
            Bucket,
            Key,
        })
        return await this.S3Client.send(command)

    }


    async uploadLargeFile(
        {
            Bucket = BUCKET_NAME,
            path = "public",
            file,
            ACL = ObjectCannedACL.private,
            partSize = 5
        }: {
            Bucket?: string,
            path?: string,
            file: Express.Multer.File,
            ACL?: ObjectCannedACL,
            partSize?: number
        }
    ) {

        const upload = new Upload({
            client: this.S3Client,
            params: {
                Bucket,
                Key: this.key(path, file.originalname),
                Body: createReadStream(file.path),
                ContentType: file.mimetype,
                ACL
            },
            partSize: partSize * 1024 * 1024
        })

        upload.on("httpUploadProgress", (progress) => {
            console.log("large file upload progress is => ", progress);
        })
        const result = await upload.done()
        if (!result.Key) {
            throw new BadRequestException("file interrupted")
        }

        const rmPath = resolve(file.path)
        rm(rmPath, (err) => { })


        return result.Key



    }

    async createPresignedURL({
        Bucket = BUCKET_NAME,
        path = "public",
        filename,
        ContentType,
        expiresIn = 30
    }: {
        Bucket?: string,
        path?: string,
        filename: string,
        ContentType: string
        expiresIn?: number

    }) {
        const key = this.key(path, filename)
        const command = new PutObjectCommand({
            Bucket: BUCKET_NAME,
            Key: key,
            ContentType
        })

        const url = await getSignedUrl(this.S3Client, command, {
            expiresIn
        })
        return {
            url,
            key: command.input.Key
        }
    }




}


export default new S3Config