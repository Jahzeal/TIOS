import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { SequencesService, SequenceStep } from './sequences.service';

@Controller('api/sequences')
@UseGuards(AuthGuard)
export class SequencesController {
  constructor(private readonly sequencesService: SequencesService) {}

  @Get()
  async getDefaultSequence(@Req() req: any) {
    return this.sequencesService.getOrCreateDefaultSequence(req.user.userId);
  }

  @Put(':id')
  async updateSequence(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      isActive?: boolean;
      steps?: SequenceStep[];
      autoSearchEnabled?: boolean;
      autoSearchQuery?: string;
      autoSearchLocation?: string;
      autoSearchKeywords?: string;
    },
  ) {
    return this.sequencesService.updateSequence(req.user.userId, id, body);
  }

  @Post('enroll')
  async enrollLeads(
    @Req() req: any,
    @Body() body: { leadIds: string[]; sequenceId?: string },
  ) {
    return this.sequencesService.enrollLeads(
      req.user.userId,
      Array.isArray(body.leadIds) ? body.leadIds : [],
      body.sequenceId,
    );
  }

  @Post('enrollments/:id/stop')
  async stopEnrollment(@Req() req: any, @Param('id') id: string) {
    return this.sequencesService.stopEnrollment(req.user.userId, id);
  }
}
