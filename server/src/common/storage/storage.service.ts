import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/** File storage on AWS S3. AWS_S3_BUCKET is required; the app refuses to start without it. */
@Injectable()
export class StorageService {
    private readonly logger = new Logger(StorageService.name);
    private readonly bucket: string;
    private readonly s3: S3Client;

    constructor(private configService: ConfigService) {
        const bucket = this.configService.get<string>('AWS_S3_BUCKET');
        if (!bucket) {
            throw new Error('AWS_S3_BUCKET is not set. Configure it in server/.env to enable file storage.');
        }
        this.bucket = bucket;
        // Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY or an IAM role.
        this.s3 = new S3Client({ region: this.configService.get<string>('AWS_REGION') || 'us-east-1' });
        this.logger.log(`Using S3 bucket "${bucket}" for file storage`);
    }

    async upload(key: string, body: Buffer, contentType: string): Promise<void> {
        await this.s3.send(
            new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
        );
    }

    async delete(key: string): Promise<void> {
        await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    }

    /** Short-lived signed URL to read a private object. */
    async getSignedDownloadUrl(key: string, fileName: string, contentType: string): Promise<string> {
        return getSignedUrl(
            this.s3,
            new GetObjectCommand({
                Bucket: this.bucket,
                Key: key,
                ResponseContentType: contentType,
                ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
            }),
            { expiresIn: 300 },
        );
    }
}
