import * as path from 'path';
import { Logger, LoggerInstance, transports } from 'winston';
import { LogLevel } from '../common/types';
import { config } from './config';

// tslint:disable-next-line
require('winston-daily-rotate-file');
// tslint:disable-next-line
// require('winston-logstash');

/**
 * Winston Timestamp Format
 */
const tsFormat: () => string = (): string => (new Date()).toLocaleTimeString();

/**
 * Setup Winston instance with daily rotating files
 */
const fileLoglevel: LogLevel = config.logger.fileLoglevel;
const logDir: string = path.join(config.appRoot, 'logs', `${fileLoglevel}.log`);
// tslint:disable-next-line:export-name
export const logger: LoggerInstance = new Logger({
  transports: [
    // Console Logger Settings
    new transports.Console({
      timestamp: tsFormat,
      colorize: true,
      silent: false,
      prettyPrint: true,
      level: 'debug'
    }),

    /*new transports.Logstash({
      port:
    }),*/

    new transports.File({
      filename: logDir,
      name: 'test',
      timestamp: tsFormat,
      silent: false,
      level: 'debug'
    }),

    // File Logger Settings
    new transports.DailyRotateFile({
      filename: logDir,
      datePattern: 'yyyy-MM-dd.',
      prepend: true,
      timestamp: tsFormat,
      silent: false,
      level: 'debug'
    })
  ],
  exitOnError: false,
  colors: {
    trace: 'white',
    debug: 'green',
    info: 'blue',
    warn: 'yellow',
    crit: 'red',
    fatal: 'red'
  }
});
