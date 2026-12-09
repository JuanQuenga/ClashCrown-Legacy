/**
 * Error handler / middleware
 */
import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/winston';

// tslint:disable-next-line:variable-name
export function errorHandler(error: IExpressError, req: Request, res: Response, _next: NextFunction): void {
  if (error.code === 'EBADCSRFTOKEN') {
    logger.warn('CSRF attack!');
    error.statusCode = 403; // eslint-disable-line no-param-reassign
  }
  const statusCode: number = error.statusCode || 500;
  logger.warn(`Status: ${statusCode}, ${error.toString()}`);
  res.status(statusCode);
  if (error.statusCode === 404) {
    res.render('errors/404');
  } else if (error.statusCode === 403) {
    res.render('errors/403');
    logger.error(error.message, req.path);
  } else {
    res.render('errors/500');
    logger.error(error.message, req.path);
  }
}

interface IExpressError extends Error {
  code?: string;
  statusCode?: number;
}
