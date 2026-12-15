import { Module, Global } from '@nestjs/common';
import { ParseObjectIdPipe } from './pipes/parse-objectid.pipe';
import { MailerModule } from './mailer/mailer.module';
import { StorageModule } from './storage/storage.module';

@Global()
@Module({
  imports: [MailerModule, StorageModule],
  providers: [ParseObjectIdPipe],
  exports: [ParseObjectIdPipe, MailerModule, StorageModule],
})
export class CommonModule { }
