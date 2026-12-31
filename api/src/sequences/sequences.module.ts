import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EmailModule } from '../email/email.module';
import { SequencesService } from './sequences.service';
import { SequencesController } from './sequences.controller';

@Module({
  imports: [PrismaModule, EmailModule],
  controllers: [SequencesController],
  providers: [SequencesService],
  exports: [SequencesService],
})
export class SequencesModule {}
