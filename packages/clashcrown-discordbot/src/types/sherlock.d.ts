declare module 'sherlockjs' {
  export function parse(str: String): IParsedEvent;

  export interface IParsedEvent {
    eventTitle: string;
    startDate?: Date;
    endDate: Date;
    isAllDay: boolean;
  }
}
