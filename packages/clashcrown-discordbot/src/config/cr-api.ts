/**
 * Initialize CR API
 */
import { CRApi } from 'wrap-royale';
import { config } from './config';

export const crApi: CRApi = new CRApi(config.api.baseUrl, config.api.token);
