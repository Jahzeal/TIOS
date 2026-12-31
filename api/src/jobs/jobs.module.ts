import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { FirecrawlModule } from '../firecrawl/firecrawl.module';
import { EmailModule } from '../email/email.module';
import { HunterModule } from '../hunter/hunter.module';
import { ApolloModule } from '../apollo/apollo.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SequencesModule } from '../sequences/sequences.module';

@Module({
  imports: [
    PrismaModule,
    FirecrawlModule,
    EmailModule,
    HunterModule,
    ApolloModule,
    AuthModule,
    SequencesModule,
  ],
  controllers: [JobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
