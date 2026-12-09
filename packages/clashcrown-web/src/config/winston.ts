import * as mkdirp from 'mkdirp';
import * as path from 'path';
import { Logger, LoggerInstance, transports } from 'winston';
import { config } from './config';

// tslint:disable-next-line
transports.DailyRotateFile = require('winston-daily-rotate-file');

/**
 * Winston Timestamp Format
 */
const tsFormat: () => string = (): string => (new Date()).toLocaleTimeString();

/**
 * Setup Winston instance with daily rotating files
 */
export function createLogger(loggerName?: string): LoggerInstance {
  const fileLoglevel: string = config.logger.fileLoglevel;
  const logFolderName: string = loggerName ? `${loggerName}-logs` : 'logs';
  const logDir: string = path.join(config.appRoot, logFolderName);
  const targetFile: string = path.join(logDir, `${fileLoglevel}.log`);
  mkdirp.sync(logDir);

  return new Logger({
    transports: [
      // Console Logger Settings
      new transports.Console({
        timestamp: tsFormat,
        colorize: true,
        silent: false,
        prettyPrint: true,
        level: 'debug'
      }),

      // File Logger Settings
      new transports.DailyRotateFile({
        filename: targetFile,
        datePattern: 'yyyy-MM-dd.',
        prepend: true,
        timestamp: tsFormat,
        silent: false,
        level: fileLoglevel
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
}
const defaultLogger: LoggerInstance = createLogger();
export const logger: LoggerInstance = defaultLogger;
