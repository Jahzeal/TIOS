import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  NotFoundException,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { config } from '../config';

export type SequenceChannel = 'EMAIL' | 'SMS' | 'CALL' | 'WHATSAPP';

export interface SequenceStep {
  step: number;
  channel: SequenceChannel;
  delayHours: number;
  subject?: string;
  template: string;
}

export const DEFAULT_10_STEP_CADENCE: SequenceStep[] = [
  {
    step: 1,
    channel: 'EMAIL',
    delayHours: 0,
    subject: 'Quick question about {{company}}',
    template:
      'Hi {{name}}, noticed {{company}} and wanted to share how our AI sales automation books qualified meetings 24/7. Open to a quick 10-min chat?',
  },
  {
    step: 2,
    channel: 'CALL',
    delayHours: 4,
    template: 'Introductory AI discovery call for {{company}}',
  },
  {
    step: 3,
    channel: 'SMS',
    delayHours: 24,
    template:
      'Hi {{name}}, just sent you an email & tried calling regarding {{company}}. Worth a quick 5-min look this week?',
  },
  {
    step: 4,
    channel: 'EMAIL',
    delayHours: 48,
    subject: 'Following up — {{company}}',
    template:
      'Hi {{name}}, circling back in case my last note got buried. Happy to send over a 2-minute walkthrough tailored for {{company}}.',
  },
  {
    step: 5,
    channel: 'WHATSAPP',
    delayHours: 24,
    template:
      'Hi {{name}}! Reaching out quickly from our team — would love to show you how we automate follow-ups for {{company}}.',
  },
  {
    step: 6,
    channel: 'CALL',
    delayHours: 48,
    template: 'Second follow-up AI call for {{company}}',
  },
  {
    step: 7,
    channel: 'SMS',
    delayHours: 48,
    template:
      'Quick check-in {{name}} — should I send our calendar link so you can pick a time that works for {{company}}?',
  },
  {
    step: 8,
    channel: 'EMAIL',
    delayHours: 72,
    subject: 'Idea for {{company}}',
    template:
      'Hi {{name}}, teams like {{company}} usually see the biggest lift by automating multi-channel follow-ups. Want me to set up a free trial?',
  },
  {
    step: 9,
    channel: 'CALL',
    delayHours: 72,
    template: 'Final voice check-in for {{company}}',
  },
  {
    step: 10,
    channel: 'EMAIL',
    delayHours: 96,
    subject: 'Closing the loop — {{company}}',
    template:
      'Hi {{name}}, I will not keep bugging you! If automating leads & follow-ups for {{company}} becomes a priority later, just reply anytime.',
  },
];

@Injectable()
export class SequencesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SequencesService.name);
  private runnerTimer: NodeJS.Timeout | null = null;
  private autoSearchTimer: NodeJS.Timeout | null = null;
  private isRunningSteps = false;
  private isRunningAutoSearch = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EmailService) private readonly emailService: EmailService,
  ) {}

  onModuleInit() {
    this.runnerTimer = setInterval(() => {
      this.processDueEnrollments().catch((err) =>
        this.logger.error('Sequence runner error:', err),
      );
    }, 60000);

    this.autoSearchTimer = setInterval(() => {
      this.processDailyAutoSearch().catch((err) =>
        this.logger.error('Daily auto-search error:', err),
      );
    }, 15 * 60 * 1000);

    setTimeout(() => {
      this.processDueEnrollments().catch(() => {});
    }, 10000);

    this.logger.log('10-Step Omnichannel Sequence Runner initialized.');
  }

  onModuleDestroy() {
    if (this.runnerTimer) clearInterval(this.runnerTimer);
    if (this.autoSearchTimer) clearInterval(this.autoSearchTimer);
  }

  async getOrCreateDefaultSequence(userId: string) {
    let sequence = await this.prisma.salesSequence.findFirst({
      where: { userId, isDefault: true },
      include: {
        enrollments: {
          orderBy: { updatedAt: 'desc' },
          take: 100,
          include: {
            lead: {
              select: {
                id: true,
                name: true,
                companyName: true,
                email: true,
                phone: true,
                status: true,
                emailStatus: true,
              },
            },
          },
        },
      },
    });

    if (!sequence) {
      sequence = await this.prisma.salesSequence.create({
        data: {
          userId,
          name: '10-Step Omnichannel Autopilot',
          isActive: true,
          isDefault: true,
          steps: DEFAULT_10_STEP_CADENCE as any,
        },
        include: {
          enrollments: {
            include: {
              lead: {
                select: {
                  id: true,
                  name: true,
                  companyName: true,
                  email: true,
                  phone: true,
                  status: true,
                  emailStatus: true,
                },
              },
            },
          },
        },
      });
    }

    return sequence;
  }

  async updateSequence(
    userId: string,
    id: string,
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
    const existing = await this.prisma.salesSequence.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Sequence not found');
    }

    const sanitizedSteps = Array.isArray(body.steps)
      ? body.steps.slice(0, 10).map((s, idx) => ({
          step: idx + 1,
          channel: (['EMAIL', 'SMS', 'CALL', 'WHATSAPP'].includes(s.channel)
            ? s.channel
            : 'EMAIL') as SequenceChannel,
          delayHours: Math.max(0, Number(s.delayHours) || 0),
          subject: s.subject || '',
          template: s.template || '',
        }))
      : undefined;

    return this.prisma.salesSequence.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(sanitizedSteps !== undefined ? { steps: sanitizedSteps as any } : {}),
        ...(body.autoSearchEnabled !== undefined
          ? { autoSearchEnabled: body.autoSearchEnabled }
          : {}),
        ...(body.autoSearchQuery !== undefined
          ? { autoSearchQuery: body.autoSearchQuery }
          : {}),
        ...(body.autoSearchLocation !== undefined
          ? { autoSearchLocation: body.autoSearchLocation }
          : {}),
        ...(body.autoSearchKeywords !== undefined
          ? { autoSearchKeywords: body.autoSearchKeywords }
          : {}),
      },
    });
  }

  async enrollLeads(userId: string, leadIds: string[], sequenceId?: string) {
    const sequence = sequenceId
      ? await this.prisma.salesSequence.findFirst({ where: { id: sequenceId, userId } })
      : await this.getOrCreateDefaultSequence(userId);

    if (!sequence) {
      throw new NotFoundException('Sequence not found');
    }

    const steps = (Array.isArray(sequence.steps) ? sequence.steps : []) as unknown as SequenceStep[];
    const firstDelayHours = steps[0]?.delayHours ?? 0;
    const nextRunAt = new Date(Date.now() + firstDelayHours * 3600 * 1000);

    let enrolledCount = 0;
    for (const leadId of leadIds) {
      try {
        await this.prisma.sequenceEnrollment.upsert({
          where: {
            sequenceId_leadId: {
              sequenceId: sequence.id,
              leadId,
            },
          },
          update: {
            status: 'ACTIVE',
            stopReason: null,
          },
          create: {
            sequenceId: sequence.id,
            leadId,
            currentStep: 0,
            status: 'ACTIVE',
            nextRunAt,
          },
        });
        enrolledCount++;
      } catch (err) {
        this.logger.warn(`Could not enroll lead ${leadId}: ${(err as Error).message}`);
      }
    }

    return { sequenceId: sequence.id, enrolledCount };
  }

  async stopEnrollment(userId: string, enrollmentId: string, reason = 'MANUAL_STOP') {
    const enrollment = await this.prisma.sequenceEnrollment.findFirst({
      where: { id: enrollmentId, sequence: { userId } },
    });
    if (!enrollment) {
      throw new NotFoundException('Enrollment not found');
    }

    return this.prisma.sequenceEnrollment.update({
      where: { id: enrollmentId },
      data: {
        status: 'STOPPED',
        stopReason: reason,
      },
    });
  }

  /**
   * Auto-enroll newly discovered/imported leads if user's default sequence is active
   */
  async autoEnrollIfActive(userId: string, leadIds: string[]) {
    if (!leadIds.length) return;
    const sequence = await this.prisma.salesSequence.findFirst({
      where: { userId, isDefault: true, isActive: true },
    });
    if (!sequence) return;
    await this.enrollLeads(userId, leadIds, sequence.id);
  }

  /**
   * Background runner: processes due ACTIVE sequence enrollments
   */
  async processDueEnrollments() {
    if (this.isRunningSteps) return;
    this.isRunningSteps = true;

    try {
      const now = new Date();
      const due = await this.prisma.sequenceEnrollment.findMany({
        where: {
          status: 'ACTIVE',
          nextRunAt: { lte: now },
          sequence: { isActive: true },
        },
        take: 25,
        include: {
          sequence: true,
          lead: {
            include: {
              receivedEmails: { select: { id: true } },
              meetings: { select: { id: true } },
              appointments: { select: { id: true } },
            },
          },
        },
      });

      for (const enrollment of due) {
        await this.executeNextStep(enrollment);
      }
    } finally {
      this.isRunningSteps = false;
    }
  }

  private async executeNextStep(enrollment: any) {
    const { lead, sequence } = enrollment;
    if (!lead) return;

    // 1. Auto-Stop Guard: stop immediately on reply, meeting, or payment
    const conversionReason = await this.detectConversion(lead);
    if (conversionReason) {
      await this.prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          status: 'CONVERTED',
          stopReason: conversionReason,
        },
      });
      return;
    }

    const steps = (Array.isArray(sequence.steps) ? sequence.steps : []) as unknown as SequenceStep[];
    const nextStepIndex = enrollment.currentStep; // 0-indexed next step
    const stepConfig = steps[nextStepIndex];

    if (!stepConfig || nextStepIndex >= 10) {
      await this.prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          status: 'COMPLETED',
          stopReason: 'MAX_STEPS_REACHED',
        },
      });
      return;
    }

    const messageText = this.interpolateTemplate(stepConfig.template, lead);
    await this.dispatchChannelStep(stepConfig.channel, lead, stepConfig, messageText);

    const newStepNumber = nextStepIndex + 1;
    const followingStep = steps[newStepNumber];

    if (!followingStep || newStepNumber >= 10) {
      await this.prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          currentStep: newStepNumber,
          lastActionAt: new Date(),
          lastChannel: stepConfig.channel,
          status: 'COMPLETED',
          stopReason: 'MAX_STEPS_REACHED',
        },
      });
    } else {
      const nextDelayMs = Math.max(0, Number(followingStep.delayHours) || 24) * 3600 * 1000;
      await this.prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: {
          currentStep: newStepNumber,
          lastActionAt: new Date(),
          lastChannel: stepConfig.channel,
          nextRunAt: new Date(Date.now() + nextDelayMs),
        },
      });
    }
  }

  private async detectConversion(lead: any): Promise<string | null> {
    if (lead.emailStatus === 'REPLIED' || (lead.receivedEmails && lead.receivedEmails.length > 0)) {
      return 'REPLIED';
    }
    if (
      lead.emailStatus === 'MEETING_BOOKED' ||
      lead.status === 'BOOKED' ||
      (lead.meetings && lead.meetings.length > 0) ||
      (lead.appointments && lead.appointments.length > 0)
    ) {
      return 'MEETING_BOOKED';
    }
    if (lead.phone) {
      const paidPayment = await this.prisma.payment.findFirst({
        where: {
          OR: [{ leadId: lead.id }, { phone: lead.phone }],
          status: 'PAID',
        },
      });
      if (paidPayment) return 'PAID';
    }
    return null;
  }

  private interpolateTemplate(template: string, lead: any): string {
    const name = lead.name || 'there';
    const company = lead.companyName || 'your team';
    return (template || '')
      .replace(/\{\{\s*name\s*\}\}/gi, name)
      .replace(/\{\{\s*company\s*\}\}/gi, company);
  }

  private async dispatchChannelStep(
    channel: SequenceChannel,
    lead: any,
    stepConfig: SequenceStep,
    messageText: string,
  ) {
    if (channel === 'EMAIL') {
      if (lead.email) {
        await this.emailService.processEmailPipeline(lead.id).catch((err) =>
          this.logger.warn(`Sequence EMAIL failed for ${lead.id}: ${err.message}`),
        );
      }
      return;
    }

    if (channel === 'SMS') {
      if (!lead.phone) return;
      const accountSid = config.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID;
      const authToken = config.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN;
      const fromPhone = config.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER;

      if (accountSid && authToken && fromPhone) {
        try {
          const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
          const params = new URLSearchParams();
          params.append('From', fromPhone);
          params.append('To', lead.phone);
          params.append('Body', messageText);

          await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
          });
        } catch (err: any) {
          this.logger.warn(`Sequence SMS failed for ${lead.phone}: ${err.message}`);
        }
      } else {
        this.logger.log(`[Sequence SMS Mock] To ${lead.phone}: ${messageText}`);
      }
      return;
    }

    if (channel === 'CALL') {
      if (!lead.phone) return;
      await this.prisma.job.create({
        data: {
          queueName: 'OUTBOUND_CALLBACK',
          status: 'PENDING',
          availableAt: new Date(),
          payload: {
            phone: lead.phone,
            leadId: lead.id,
            inquiredService: stepConfig.template || 'Sales Follow-Up',
            intentType: 'SALES_FOLLOWUP',
            step: stepConfig.step,
          },
        },
      });
      return;
    }

    if (channel === 'WHATSAPP') {
      // Phase 3 will wire live WhatsApp Business / Twilio WhatsApp dispatch
      this.logger.log(
        `[Sequence WHATSAPP Queued/Mock] Lead ${lead.id} (${lead.phone || 'no phone'}): ${messageText}`,
      );
    }
  }

  /**
   * Daily Autonomous Scheduler: runs saved Auto-Search campaigns every 24h
   */
  async processDailyAutoSearch() {
    if (this.isRunningAutoSearch) return;
    this.isRunningAutoSearch = true;

    try {
      const cutoff = new Date(Date.now() - 24 * 3600 * 1000);
      const dueSequences = await this.prisma.salesSequence.findMany({
        where: {
          isActive: true,
          autoSearchEnabled: true,
          autoSearchQuery: { not: '' },
          autoSearchLocation: { not: '' },
          OR: [{ lastAutoRunAt: null }, { lastAutoRunAt: { lte: cutoff } }],
        },
      });

      for (const seq of dueSequences) {
        await this.prisma.job.create({
          data: {
            userId: seq.userId,
            type: 'SEARCH',
            query: seq.autoSearchQuery,
            location: seq.autoSearchLocation,
            keywords: seq.autoSearchKeywords || undefined,
            status: 'PENDING',
          },
        });
        await this.prisma.salesSequence.update({
          where: { id: seq.id },
          data: { lastAutoRunAt: new Date() },
        });
        this.logger.log(
          `[DailyAutoSearch] Enqueued SEARCH job for user ${seq.userId}: "${seq.autoSearchQuery}" in "${seq.autoSearchLocation}"`,
        );
      }
    } finally {
      this.isRunningAutoSearch = false;
    }
  }
}
