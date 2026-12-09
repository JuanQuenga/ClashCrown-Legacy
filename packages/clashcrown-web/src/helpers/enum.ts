/**
 * Helper functions for Enums
 */
export module EnumHelper {
  export function toArray(enumObject: object): string[] {
    // tslint:disable-next-line:no-any
    const all: any[] = [];
    for (const key of Object.keys(enumObject)) {
      all.push(enumObject[key]);
    }

    return all;
  }
}
