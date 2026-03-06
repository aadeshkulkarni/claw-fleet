import { Router } from 'express';
import { draftEmail } from '../tools/draft-email';
import { calendarFreeBusy } from '../tools/calendar-freebusy';
import { logger } from '../logger';
import type { ToolRequest, ToolResponse } from '@clawfleet/shared';

export const toolsRouter = Router();

toolsRouter.post('/draft_email', async (req, res) => {
  const toolReq = req.body as ToolRequest;
  const start = Date.now();
  try {
    const result = await draftEmail(toolReq.tool_input as any);
    const response: ToolResponse = {
      request_id: toolReq.request_id,
      ok: true,
      result: result as unknown as Record<string, unknown>,
      error: null,
    };
    logger.info(`draft_email completed in ${Date.now() - start}ms`);
    res.json(response);
  } catch (err: any) {
    logger.error('draft_email failed', err);
    const response: ToolResponse = {
      request_id: toolReq.request_id,
      ok: false,
      result: null,
      error: err.message,
    };
    res.status(500).json(response);
  }
});

toolsRouter.post('/calendar_freebusy', async (req, res) => {
  const toolReq = req.body as ToolRequest;
  const start = Date.now();
  try {
    const result = await calendarFreeBusy(toolReq.tool_input as any);
    const response: ToolResponse = {
      request_id: toolReq.request_id,
      ok: true,
      result: result as any,
      error: null,
    };
    logger.info(`calendar_freebusy completed in ${Date.now() - start}ms`);
    res.json(response);
  } catch (err: any) {
    logger.error('calendar_freebusy failed', err);
    const response: ToolResponse = {
      request_id: toolReq.request_id,
      ok: false,
      result: null,
      error: err.message,
    };
    res.status(500).json(response);
  }
});
