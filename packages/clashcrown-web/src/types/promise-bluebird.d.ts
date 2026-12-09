/**
 * Type definition for Bluebird as mongoose promise
 */
import * as Bluebird from 'bluebird';

declare module 'mongoose' {
  type Promise<T> = Bluebird<T>;
}
