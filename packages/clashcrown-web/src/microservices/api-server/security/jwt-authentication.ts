/**
 * Authentication middleware with JWTs
 */
import * as jwt from 'jsonwebtoken';
import { IApiUser, Next, Request, RequestHandler, Response } from 'restify';
import * as errors from 'restify-errors';
import { logger } from '../../../config/winston';

const apiSecret: string = process.env.CC_API_JWT_SECRET;
const authEnabled: Boolean = Boolean(process.env.CC_API_AUTH_ENABLED);

// tslint:disable-next-line:variable-name
export const isAuthenticated: RequestHandler = async (req: Request, _res: Response, next: Next): Promise<void> => {
  if (!authEnabled) { return next(); }

  // Validate and parse token from headers
  const authHeader: string = req.header('Authorization', null);
  const parsedToken: string = parseBearerToken(authHeader);
  if (parsedToken == null) { return next(new errors.ForbiddenError('Missing or malformed authorization header.')); }

  // Verify token
  try {
    const data: IApiUser = <IApiUser>jwt.verify(parsedToken, apiSecret);
    req.user = data;
  } catch (err) {
    logger.warn('Someone tried to fake a JWT with the following data: ', jwt.decode(parsedToken));

    return next(new errors.ForbiddenError('Invalid authorization token.'));
  }

  return next();
};

function parseBearerToken(authHeader: string): string {
  if (authHeader == null) { return null; }
  const parts: string[] = authHeader.split(' ');
  if (parts.length !== 2) { return null; }

  const [schema, token] = parts;
  if (schema !== 'Bearer') { return null; }

  return token;
}
