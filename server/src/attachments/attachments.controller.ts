import { Controller, Post, Get, Delete, Patch, Body, Param, UseInterceptors, UploadedFile, Req, UseGuards, Res, NotFoundException, BadRequestException, HttpCode, HttpStatus } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';
import { AttachmentsService } from './attachments.service';
import { AuthGuard } from '../boards/guards/auth.guard';
import { StorageService } from '../common/storage/storage.service';
import * as path from 'path';
import { randomUUID } from 'crypto';

@ApiTags('attachments')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class AttachmentsController {
    constructor(
        private readonly attachmentsService: AttachmentsService,
        private readonly storageService: StorageService,
    ) { }

    @ApiOperation({ summary: 'Add an attachment to a card' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                file: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    @ApiResponse({ status: 201, description: 'File uploaded' })
    @Post('cards/:cardId/attachments')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: memoryStorage(),
            limits: {
                fileSize: 10 * 1024 * 1024, // 10MB
            },
            fileFilter: (req, file, cb) => {
                const allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf', 'application/zip', 'text/plain'];
                if (allowedMimeTypes.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new BadRequestException('Invalid file type'), false);
                }
            },
        }),
    )
    async uploadAttachment(
        @Param('cardId') cardId: string,
        @UploadedFile() file: any,
        @Req() req: Request,
    ) {
        if (!file) throw new BadRequestException('File is required');
        const userId = (req as any).user.userId;

        // Stored under a random key; the original name is kept only in the database.
        const key = `attachments/${randomUUID()}${path.extname(file.originalname)}`;
        await this.storageService.upload(key, file.buffer, file.mimetype);

        const metadata = {
            filename: path.basename(key),
            originalname: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
            path: key,
        };

        return this.attachmentsService.createAttachment(cardId, userId, metadata);
    }

    @ApiOperation({ summary: 'List all attachments for a card' })
    @ApiResponse({ status: 200, description: 'Returned attachments' })
    @ApiResponse({ status: 400, description: 'Bad request' })
    @Get('cards/:cardId/attachments')
    getAttachments(@Param('cardId') cardId: string, @Req() req: Request) {
        const userId = (req as any).user.userId;
        return this.attachmentsService.findByCardId(cardId, userId);
    }

    @ApiOperation({ summary: 'Download/View an attachment' })
    @ApiResponse({ status: 200, description: 'File stream' })
    @ApiResponse({ status: 400, description: 'Bad request' })
    @Get('attachments/:attachmentId')
    async downloadAttachment(
        @Param('attachmentId') attachmentId: string,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        const userId = (req as any).user.userId;
        const attachment = await this.attachmentsService.findById(attachmentId, userId);

        // Private bucket: redirect to a short-lived signed URL after the membership check above.
        const url = await this.storageService.getSignedDownloadUrl(
            attachment.path,
            attachment.originalName,
            attachment.mimeType,
        );
        return res.redirect(url);
    }

    @ApiOperation({ summary: 'Update attachment metadata (rename)' })
    @ApiResponse({ status: 200, description: 'Attachment updated' })
    @ApiResponse({ status: 400, description: 'Bad request' })
    @HttpCode(HttpStatus.OK)
    @Patch('attachments/:attachmentId')
    async updateAttachment(
        @Param('attachmentId') attachmentId: string,
        @Req() req: Request,
        @Body() body: { originalname: string }
    ) {
        const userId = (req as any).user.userId;
        return this.attachmentsService.updateAttachment(attachmentId, userId, body.originalname);
    }

    @ApiOperation({ summary: 'Delete an attachment' })
    @ApiResponse({ status: 204, description: 'Attachment deleted' })
    @ApiResponse({ status: 400, description: 'Bad request' })
    @Delete('attachments/:attachmentId')
    @HttpCode(HttpStatus.NO_CONTENT)
    async deleteAttachment(@Param('attachmentId') attachmentId: string, @Req() req: Request) {
        const userId = (req as any).user.userId;
        await this.attachmentsService.deleteAttachment(attachmentId, userId);
    }
}
