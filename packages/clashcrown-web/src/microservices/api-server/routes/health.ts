/**
 * Health check
 */
import { Next, Request, RequestHandler, Response } from 'restify';

// tslint:disable-next-line:variable-name
export const health: RequestHandler = async (_req: Request, res: Response, next: Next): Promise<void> => {
  res.json(200, { status: 'online' });

  return next();
};
